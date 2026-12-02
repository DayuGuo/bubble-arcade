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
  assert.equal(boss.hp,6);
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

test('one player can defeat all six dragon hearts with normal movement and bubbles', () => {
  const practice = createGame({mode:'adventure',map:'leviathan',countdown:0,seed:23});
  for (const [game,corners,period,offset] of [
    [enterFinal().game,[[8.5,5.5],[12.5,5.5],[12.5,9.5],[8.5,9.5]],75,24],
    [practice,[[8.5,9.5],[13.5,9.5],[13.5,7.5],[8.5,7.5]],56,33],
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
    assert.deepEqual([...hpSeen],[6,5,4,3,2,1,0]);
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
