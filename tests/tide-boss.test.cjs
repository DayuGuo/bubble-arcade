const test = require('node:test');
const assert = require('node:assert/strict');
const {createGame,mapIds} = require('../game.js');
const {snapshot} = require('./checkpoint.cjs');

const tick = 1/30;

function enterFinal(seats=[0]) {
  const game = createGame({mode:'adventure',map:'lava',seats,countdown:0,seed:23});
  const run = game.adventure;
  Object.assign(run,{wave:9,waveKills:run.waveTarget});
  game.monsters.length=0;
  const oldTiles = game.tiles.map(row=>row.join(''));
  game.bombs.push({x:3,y:4,owner:0,power:2,timer:2});
  game.echoes.push({delay:2,owner:0,cells:[{x:1,y:1}]});
  for (const p of game.players) p.powers.push('echo','roll','lure');
  game.update(tick);
  assert.ok(run.final);
  assert.equal(run.waveTarget,1);
  assert.equal(game.result,null);
  assert.notDeepEqual(game.tiles.map(row=>row.join('')),oldTiles);
  assert.equal(game.bombs.length+game.echoes.length+game.blasts.length,0);
  const boss = game.monsters[0];
  assert.equal(boss.kind,'leviathan');
  assert.equal(boss.hp,9);
  return {game,boss};
}

function until(game,condition) {
  for (let i=0;i<180&&!condition();i++) game.update(tick);
  assert.ok(condition());
}

test('the targeted cross locks before striking, and only its marked floor hurts on impact', () => {
  const {game,boss} = enterFinal([0,1]), [bait,partner] = game.players;
  Object.assign(bait,{x:8.5,y:7.5,immune:0});
  Object.assign(partner,{x:13.5,y:8.5,immune:0});
  game.tiles[7][10]='#';
  boss.phaseTime=0;
  game.update(tick);
  assert.equal(boss.attack,'cross');
  const locked = structuredClone(boss.attackTiles);
  assert(locked.some(c=>c.x===8&&c.y===7));
  assert(!locked.some(c=>c.y===7&&c.x>=10),'stone stops the cross');
  bait.x=9.5; bait.y=8.5;
  partner.x=8.5; partner.y=7.5;
  game.update(.7);
  assert.deepEqual(boss.attackTiles,locked);
  assert.equal(partner.hp,3);
  until(game,()=>boss.phase==='strike');
  assert.equal(bait.hp,3);
  assert.equal(partner.hp,2);
  game.update(.2);
  assert.equal(partner.hp,2);
});

test('ring tide expands outwards; a wounded dragon marks both partners and warns again before the return wave', () => {
  const {game,boss} = enterFinal([0,1]);
  boss.cycle=1;
  boss.phaseTime=0;
  game.update(tick);
  const origin = boss.anchors[0];
  const radius = c=>Math.max(Math.abs(c.x-origin.x),Math.abs(c.y-origin.y));
  assert.equal(boss.attack,'ring');
  assert(boss.attackTiles.length && boss.attackTiles.every(c=>radius(c)===2));
  until(game,()=>boss.secondPulse);
  assert.equal(boss.phase,'warn');
  assert(boss.attackTiles.length && boss.attackTiles.every(c=>radius(c)===3));
  until(game,()=>boss.phase==='recover');
  assert.deepEqual(boss.attackTiles,[]);
  Object.assign(boss,{cycle:0,hp:2,phase:'stalk',phaseTime:0});
  game.update(tick);
  assert.equal(boss.attack,'undertow');
  assert.deepEqual(boss.anchors,game.players.map(p=>({x:Math.floor(p.x),y:Math.floor(p.y)})));
  assert(boss.phaseTime<1);
  const first = structuredClone(boss.attackTiles);
  const restored = createGame({snapshot:snapshot(game)});
  until(game,()=>boss.secondPulse);
  until(restored,()=>restored.monsters[0].secondPulse);
  assert.deepEqual(snapshot(game),snapshot(restored));
  assert.notDeepEqual(boss.attackTiles,first);
});

test('one player can defeat all nine dragon hearts with normal movement and bubbles', () => {
  const practice = createGame({mode:'adventure',map:'leviathan',countdown:0,seed:23});
  for (const [game,corners,period,offset] of [
    [enterFinal().game,[[8.5,5.5],[12.5,5.5],[12.5,9.5],[8.5,9.5]],72,30],
    [practice,[[8.5,8.5],[13.5,8.5],[13.5,4.5],[8.5,4.5]],75,57],
  ]) {
    const [boss] = game.monsters, [p] = game.players;
    const hpSeen=new Set([boss.hp]);
    let next=0;
    for(let frame=0;frame<1800&&!game.result;frame++){
      const [x,y]=corners[next], dx=x-p.x, dy=y-p.y;
      if(Math.abs(dx)+Math.abs(dy)<.3) next=(next+1)%corners.length;
      const horizontal=Math.abs(dx)>Math.abs(dy);
      game.update(tick,[{dx:horizontal?Math.sign(dx):0,dy:horizontal?0:Math.sign(dy),drop:frame%period===offset}]);
      hpSeen.add(boss.hp);
    }
    assert.deepEqual([...hpSeen],[9,8,7,6,5,4,3,2,1,0]);
    assert.equal(boss.summonsCalled,2);
    assert.deepEqual(game.result,{outcome:'win',winner:0});
    assert(p.alive);
  }
});

test('direct challenge enters the campaign arena with one dragon, three hearts and the three learned powers',()=>{
  for (const seats of [[0],[0,1]]) {
    const {game:campaign,boss} = enterFinal(seats);
    const options = {mode:'adventure',map:'leviathan',seed:23,seats,countdown:0};
    const direct = createGame(options);
    assert.ok(direct.adventure.direct && direct.adventure.final);
    assert.equal(direct.map,'reef');
    assert.equal(direct.adventure.target,1);
    assert.deepEqual(direct.tiles,campaign.tiles);
    assert.equal(direct.monsters.length,1);
    assert.deepEqual(direct.monsters[0],{...boss,id:0});
    assert.deepEqual(direct.players.map(p=>[p.x,p.y,p.hp,p.powers]),seats.map((_,i)=>[8.5+i*2,11.5,3,['lure','echo','roll']]));
    const initial = snapshot(direct);
    direct.update(2);
    const restored = createGame({snapshot:snapshot(direct)});
    direct.update(1);
    restored.update(1);
    assert.deepEqual(snapshot(restored),snapshot(direct));
    assert.deepEqual(snapshot(createGame(options)),initial);
  }
  assert.ok(!mapIds.includes('leviathan'));
  for (const mode of ['battle','teams']) assert.equal(createGame({mode,map:'leviathan'}).map,'sakura');
});

test('frost-pincer locks one impact, then separately warns its two blocked horizontal lanes from that same tile',()=>{
  const game = createGame({mode:'adventure',map:'leviathan',seats:[0,1],countdown:0,seed:4});
  const [dragon] = game.monsters, [p,q] = game.players;
  Object.assign(p,{x:8.5,y:7.5,immune:0});
  Object.assign(q,{x:7.5,y:7.5,immune:0});
  Object.assign(dragon,{hp:4,cycle:3,phaseTime:0});
  game.update(tick);
  assert.equal(dragon.attack,'frostPincer');
  assert.deepEqual(dragon.attackTiles,[{x:8,y:7}]);
  p.y=8.5;
  game.tiles[7][10]='#';
  until(game,()=>dragon.phase==='strike');
  assert.deepEqual([p.hp,q.hp],[3,3]);
  until(game,()=>dragon.secondPulse);
  assert.equal(dragon.phase,'warn');
  assert.deepEqual(dragon.attackTiles,[{x:7,y:7},{x:6,y:7},{x:9,y:7}]);
  assert.equal(q.hp,3);
  p.y=7.5;
  const restored = createGame({snapshot:snapshot(game)});
  game.update(1.3);
  restored.update(1.3);
  assert.deepEqual([p.hp,q.hp],[3,2],'original impact tile is safe in the horizontal strike');
  assert.deepEqual(snapshot(restored),snapshot(game));
});

test('individual boss moves alternate between living partners across full attack cycles',()=>{
  const game = createGame({mode:'adventure',map:'leviathan',seats:[0,1],countdown:0,seed:3});
  const [boss] = game.monsters;
  for (const p of game.players) p.shield=300;
  function targets(attack,count) {
    const xs=[];
    for (let frame=0; frame<4500 && xs.length<count; frame++) {
      const previous=boss.cycle;
      game.update(tick);
      if (boss.cycle!==previous && boss.attack===attack) xs.push(boss.anchors[0].x);
    }
    return xs;
  }
  assert.deepEqual(targets('cross',2),[8,10]);
  boss.hp=4;
  assert.deepEqual(targets('frostPincer',2),[8,10]);
  game.players[0].alive=false;
  assert.deepEqual(targets('frostPincer',1),[10]);
});

function splashMonster(game, monster) {
  game.blasts.push({x:Math.floor(monster.x),y:Math.floor(monster.y),owner:0,ttl:.1});
  game.update(tick);
}

test('the dragon calls two different one-hit guardians at six and three hearts, one at a time across a checkpoint',()=>{
  const game = createGame({mode:'adventure',map:'leviathan',seed:7,countdown:0});
  const [dragon] = game.monsters;
  game.players[0].shield=90;
  function hitDragon() {
    until(game,()=>dragon.hitCooldown===0);
    splashMonster(game,dragon);
  }
  for (let i=0; i<2; i++) hitDragon();
  assert.equal(game.monsters.length,1);
  hitDragon();
  const first = game.monsters[1];
  assert.equal(dragon.hp,6);
  assert.equal(dragon.summonsCalled,1);
  assert.ok(first.summoned);
  assert.equal(first.hp,1);
  assert.equal(first.maxHp,1);
  for (let i=0; i<3; i++) hitDragon();
  assert.equal(dragon.hp,3);
  assert.deepEqual(game.monsters,[dragon,first]);
  const restored = createGame({snapshot:snapshot(game)});
  for (const live of [game,restored]) {
    const [king,guardian] = live.monsters;
    splashMonster(live,guardian);
    const second = live.monsters[1];
    assert.ok(second && second.id !== guardian.id && second.kind !== guardian.kind);
    assert.equal(guardian.hp,0);
    assert.equal(king.summonsCalled,2);
    assert.equal(live.adventure.kills,0);
    assert.deepEqual([live.players[0].kos,live.stats.kos],[1,1]);
    assert.equal(live.adventure.waveKills,0);
    assert.equal(live.adventure.spawned,1);
    assert.equal(live.items.length,0);
  }
  assert.deepEqual(snapshot(restored),snapshot(game));
  for (let i=0; i<3; i++) hitDragon();
  assert.equal(game.monsters.length,0);
  assert.deepEqual(game.adventure.clear.monsters.map(m=>m.kind),['leviathan']);
  until(game,()=>game.result);
  assert.equal(game.adventure.kills,1);
  assert.deepEqual([game.players[0].kos,game.stats.kos],[2,2]);
  assert.equal(game.result.outcome,'win');
});

test('all nine map bosses can return and are vulnerable even during a locked attack',()=>{
  const kinds = new Set();
  for (const seed of [1,2,4,6,7,10,13,15,42]) {
    const game = createGame({mode:'adventure',map:'leviathan',seed,countdown:0});
    const [dragon] = game.monsters;
    dragon.hp=6;
    game.update(tick);
    const guardian = game.monsters[1];
    kinds.add(guardian.kind);
    assert.ok(Math.abs(guardian.x-game.players[0].x)+Math.abs(guardian.y-game.players[0].y)>=4);
    guardian.phase=guardian.kind==='hermit'?'charge':'strike';
    splashMonster(game,guardian);
    assert.deepEqual(game.monsters,[dragon]);
    assert.equal(guardian.hp,0);
    assert.equal(game.adventure.waveKills,0);
    assert.equal(game.adventure.clear,undefined);
  }
  assert.deepEqual(kinds,new Set([...mapIds.filter(map=>map!=='reef').map(map=>map+'Boss'),'hermit']));
});

test('a summoned crab finishes its visible charge before the dragon can mark another attack',()=>{
  const game = createGame({mode:'adventure',map:'leviathan',seed:7,countdown:0});
  const [dragon] = game.monsters, [p] = game.players;
  dragon.hp=6;
  game.update(tick);
  const crab = game.monsters[1];
  assert.equal(crab.kind,'hermit');
  Object.assign(crab,{x:7.5,y:7.5,phaseTime:0});
  Object.assign(p,{x:9.5,y:7.5,shield:90});
  Object.assign(dragon,{phase:'warn',phaseTime:.15,attack:'cross',attackTiles:[{x:1,y:1}]});
  until(game,()=>dragon.phase==='recover');
  assert.equal(crab.phase,'stalk');
  until(game,()=>crab.phase==='warn');
  Object.assign(dragon,{phase:'stalk',phaseTime:0});
  until(game,()=>crab.phase==='charge');
  assert.equal(dragon.phase,'stalk');
  for (let frame=0; frame<90 && crab.phase==='charge'; frame++) {
    assert.equal(dragon.phase,'stalk');
    game.update(tick);
  }
  assert.notEqual(crab.phase,'charge');
  assert.equal(dragon.phase,'warn');
});

test('the cross gains one tile of reach at six hearts while keeping an open diagonal escape',()=>{
  for (const [hp,cycle,range] of [[9,0,3],[6,1,4]]) {
    const {game,boss} = enterFinal();
    Object.assign(game.players[0],{x:8.5,y:7.5});
    Object.assign(boss,{hp,cycle,phaseTime:0});
    game.update(tick);
    assert.equal(boss.attack,'cross');
    assert.equal(boss.attackTiles.length,1+4*range);
    for (const {x,y} of boss.attackTiles) {
      assert.ok(x===8 || y===7);
      assert.ok(Math.abs(x-8)+Math.abs(y-7)<=range);
    }
  }
});

test('a critical ring contracts, and a phase change cannot reverse a ring already in flight',()=>{
  for (const [initialHp,firstRadius] of [[4,2],[3,3]]) {
    const {game,boss}=enterFinal();
    Object.assign(boss,{hp:initialHp,cycle:2,phaseTime:0,summonsCalled:2});
    game.update(tick);
    assert.equal(boss.attack,'ring');
    const {x,y}=boss.anchors[0];
    const radii=()=>[...new Set(boss.attackTiles.map(t=>Math.max(Math.abs(t.x-x),Math.abs(t.y-y))))];
    assert.deepEqual(radii(),[firstRadius]);
    boss.hp=2;
    until(game,()=>boss.secondPulse);
    assert.deepEqual(radii(),[5-firstRadius]);
  }
});

test('an in-flight six-heart checkpoint preserves its warning and remaining fight',()=>{
  const {game,boss}=enterFinal();
  Object.assign(boss,{hp:2,maxHp:6,cycle:1,phaseTime:0});
  delete boss.summonsCalled;
  game.update(tick);
  const saved=snapshot(game);
  delete saved.monsters[0].inwardRing;
  const restored=createGame({snapshot:saved}), [king]=restored.monsters;
  assert.equal(king.hp,2);
  assert.deepEqual(king.attackTiles,boss.attackTiles);
  until(restored,()=>king.secondPulse);
  assert.equal(restored.monsters.length,1);
  splashMonster(restored,king);
  until(restored,()=>king.hitCooldown===0);
  splashMonster(restored,king);
  until(restored,()=>restored.result);
  assert.equal(restored.result.outcome,'win');
});
