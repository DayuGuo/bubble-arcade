const test = require('node:test');
const assert = require('node:assert/strict');
const {createGame,mapIds} = require('../game.js');
const {bosses,habitats} = require('../adventure.js');
const {snapshot} = require('./checkpoint.cjs');
const tick = 1/30;
const maps = mapIds.filter(id=>id!=='reef');
const xy = ({x,y})=>[Math.floor(x),Math.floor(y)];

function encounter(map, seats=[0]) {
  const game = createGame({mode:'adventure',map,seats,seed:43,countdown:0});
  const run = game.adventure;
  // Leave the last minion alive at the deadline for the first boss spawn.
  game.monsters.splice(1);
  Object.assign(run,{spawned:run.waveTarget-1,waveKills:run.waveTarget-2,kills:run.waveTarget-2,spawnIn:0});
  game.update(tick);
  assert.deepEqual(game.monsters.map(m=>m.kind),[map]);
  const [minion]=game.monsters;
  minion.armored=false;
  game.blasts.push({x:Math.floor(minion.x),y:Math.floor(minion.y),owner:0,ttl:.15});
  game.update(2);
  assert.equal(game.monsters.length,1);
  const [boss]=game.monsters;
  assert.equal(boss.kind,map+'Boss');
  assert.equal(boss.hp,3);
  assert.equal(boss.id,run.bossId);
  assert.equal(run.spawned,run.waveTarget);
  // A shared open courtyard allows each attack's unoccluded footprint to be checked.
  for (const row of game.tiles.slice(1,-1)) row.fill('.',1,-1);
  game.items.length=0;
  return {game,boss};
}

function until(game,condition,inputs) {
  for(let i=0;i<360 && !condition() && !game.result;i++) game.update(tick,inputs?.());
  assert.ok(condition());
}

function steer(p,[x,y]) {
  const dx=x+.5-p.x, dy=y+.5-p.y;
  if (Math.abs(dx)>.1) return {dx:Math.sign(dx)};
  if (Math.abs(dy)>.1) return {dy:Math.sign(dy)};
  return {};
}

test('eight guardians each warn and resolve their own footprint; partners and checkpoints preserve the lock',()=>{
  const results=new Set();
  for (const map of maps) {
    const {game,boss} = encounter(map,[0,1]);
    const [p,q]=game.players;
    Object.assign(boss,{x:8.5,y:7.5,target:null,phaseTime:0});
    Object.assign(p,{x:10.5,y:7.5});
    Object.assign(q,{x:6.5,y:6.5});
    game.update(tick);
    assert.equal(boss.phase,'warn',map);
    const cells=structuredClone(boss.attackTiles);
    results.add(cells.map(({x,y})=>x+','+y).sort().join('|'));
    if (map==='snow') assert.deepEqual(cells,[{x:10,y:7},{x:6,y:6}]);
    if (map==='sakura') assert.deepEqual(boss.landing,{x:10,y:7});
    assert.ok(cells.length>0 && cells.every(t=>game.tiles[t.y][t.x]==='.'));
    // Everyone can leave the mark. A partner who steps onto it later is hit.
    Object.assign(p,{x:4.5,y:4.5});
    Object.assign(q,{x:cells[0].x+.5,y:cells[0].y+.5,immune:0});
    game.update(.45);
    assert.deepEqual(boss.attackTiles,cells);
    assert.equal(q.hp,3);
    const restored=createGame({snapshot:snapshot(game)});
    until(game,()=>boss.phase==='strike');
    until(restored,()=>restored.monsters[0].phase==='strike');
    assert.deepEqual(snapshot(game),snapshot(restored));
    assert.deepEqual([p.hp,q.hp],[3,2],map);
    if (map==='sakura') assert.deepEqual(xy(boss),[10,7]);
    if (map==='lava') {
      until(game,()=>boss.phase==='warn' && boss.secondPulse);
      assert.notDeepEqual(boss.attackTiles,cells,'second fire lane independently locks the new heading');
    }
  }
  assert.equal(results.size,8);
});

test('each guardian can be defeated with three timed player bubbles, including in local co-op',()=>{
  for (const seats of [[0],[0,1]]) for (const map of maps) {
    const {game,boss} = encounter(map,seats);
    for(let turn=0;turn<3;turn++) {
      // Stage an approach in the open lane. All warning, attack, opening,
      // movement, bubble fuse and water damage transitions run normally.
      Object.assign(boss,{x:8.5,y:7.5,target:null});
      const attacker=game.players[turn%seats.length];
      for(const p of game.players) Object.assign(p,{x:14.5,y:11.5});
      Object.assign(attacker,{x:11.5,y:7.5});
      if (boss.phase==='recover') until(game,()=>boss.phase==='stalk');
      until(game,()=>boss.phase==='warn');
      // Dodge to a safe tile close to the place where the boss will rest.
      until(game,()=>boss.phase==='recover',()=>{
        const [x,y]=boss.landing ? [boss.landing.x,boss.landing.y] : xy(boss);
        const options=[[x+1,y],[x,y+1],[x+1,y+1],[x-1,y],[x,y-1],[x-1,y-1]];
        const safe=options.find(([tx,ty])=>!boss.attackTiles.some(t=>t.x===tx && t.y===ty));
        return {[attacker.id]:steer(attacker,safe)};
      });
      const [x,y]=xy(boss);
      const [px,py]=xy(attacker);
      const dropAt=[px===x ? x : px>x ? x+1 : x-1, px===x && py!==y ? (py>y ? y+1 : y-1) : y];
      until(game,()=>xy(attacker).every((v,i)=>v===dropAt[i]),()=>({[attacker.id]:steer(attacker,dropAt)}));
      game.update(tick,{[attacker.id]:{drop:true}});
      assert.ok(game.bombs.some(b=>b.owner===attacker.id),map);
      const escape=[dropAt[0]+1,dropAt[1]+1];
      until(game,()=>boss.hp===2-turn,()=>({[attacker.id]:steer(attacker,escape)}));
      assert.ok(attacker.alive,map);
    }
    assert.equal(game.monsters.length,0);
    until(game,()=>game.adventure.draft);
    assert.equal(game.adventure.draft.wave,1);
    assert.ok(game.players.every(p=>p.alive),map);
  }
});

test('stone blocks a fire lane and overlapping co-op splashes cost at most one heart per opening',()=>{
  const {game,boss}=encounter('lava',[0,1]);
  Object.assign(boss,{x:8.5,y:7.5,target:null,phaseTime:0});
  Object.assign(game.players[0],{x:10.5,y:7.5,shield:20});
  Object.assign(game.players[1],{x:10.5,y:9.5,shield:20});
  game.tiles[7][11]='#';
  game.update(tick);
  assert.deepEqual(boss.attackTiles,[{x:9,y:7},{x:10,y:7}]);
  const hit=owner=>game.blasts.push({x:8,y:7,owner,ttl:.2,edges:0});
  hit(1);
  game.update(.35);
  assert.equal(boss.hp,3);
  until(game,()=>boss.phase==='recover');
  assert.equal(game.players[0].hp,3);
  hit(0);
  game.update(.3);
  assert.equal(boss.hp,2);
  const resumed=createGame({snapshot:snapshot(game)});
  hit(1);
  resumed.blasts.push({x:8,y:7,owner:1,ttl:.2,edges:0});
  resumed.update(.3);
  game.update(.3);
  assert.equal(boss.hp,2);
  assert.deepEqual(snapshot(resumed),snapshot(game));
});

test('fan and fire turn into an open lane when they catch a player in a corner',()=>{
  for (const map of ['orchard','lava']) {
    const {game,boss}=encounter(map);
    const [p]=game.players;
    Object.assign(boss,{x:1.84,y:1.5,dir:'left',target:null,phaseTime:0});
    Object.assign(p,{x:1.5,y:1.5});
    game.update(tick);
    assert.equal(boss.phase,'warn');
    assert.ok(boss.attackTiles.length);
    assert.ok(boss.attackTiles.every(t=>game.tiles[t.y][t.x]==='.'));
    until(game,()=>boss.phase==='recover');
    assert.ok(p.alive);

    // A wall between two distinct tiles still makes the boss go around.
    Object.assign(boss,{x:3.5,y:7.5,dir:'left',phase:'stalk',phaseTime:0,target:null});
    for (const y of [6,7,8]) game.tiles[y][2]='#';
    Object.assign(p,{x:1.5,y:7.5});
    game.update(tick);
    assert.equal(boss.phase,'stalk');
  }
});

test('an in-flight nine-map save adds only outstanding boss slots and never reopens an earned draft',()=>{
  function oldSave(map,wave) {
    const saved=snapshot(createGame({mode:'adventure',map,seed:13,countdown:0}));
    delete saved.adventure.mapBosses;
    Object.assign(saved.adventure,{wave,route:mapIds,target:39,waveTarget:habitats[map].count});
    return saved;
  }
  const old=oldSave('snow',6);
  Object.assign(old.adventure,{waveKills:3,spawned:4,spawnIn:0,kills:24});
  old.monsters.splice(1);
  const game=createGame({snapshot:old});
  assert.equal(game.adventure.waveTarget,5);
  assert.equal(game.adventure.target,43); // Snow, ruins, orchard and lava remain.
  game.update(tick);
  assert.deepEqual(game.monsters.map(m=>m.kind),['snow']);
  const [m]=game.monsters;
  game.blasts.push({x:Math.floor(m.x),y:Math.floor(m.y),owner:0,ttl:.2});
  game.update(2);
  assert.deepEqual(game.monsters.map(m=>m.kind),['snowBoss']);
  assert.deepEqual(snapshot(createGame({snapshot:snapshot(game)})),snapshot(game));

  const earned=oldSave('sakura',1);
  earned.monsters=[];
  Object.assign(earned.adventure,{draft:{wave:1,pending:[0]},waveKills:3,spawned:3,kills:3});
  const draft=createGame({snapshot:earned});
  assert.equal(draft.adventure.waveTarget,3);
  assert.equal(draft.adventure.target,46);
  assert.ok(draft.choosePower(0,'echo'));
  assert.equal(draft.map,'harbor');
  assert.equal(draft.adventure.waveTarget,5);
  assert.deepEqual(Object.keys(bosses),maps.map(map=>map+'Boss'));
});
