const test = require('node:test');
const assert = require('node:assert/strict');
const {createGame} = require('../game');

const step = 1 / 30;
function enterBossFight(seats = [0]) {
  const game = createGame({mode:'adventure',map:'reef',seats,seed:83,countdown:0});
  const run = game.adventure;
  const finalCount = run.waveTarget;
  Object.assign(run,{waveKills:finalCount-1,spawned:finalCount-1,kills:finalCount-1,spawnIn:0});
  game.monsters.length = 0;
  game.update(step);
  const crab = game.monsters[0];
  assert.equal(crab.kind,'hermit');
  assert.equal(run.bossId,crab.id);
  assert.equal(run.spawned,finalCount);
  // A short open lane and a stone at its end let either player bait a charge.
  game.tiles[1][6] = '#';
  Object.assign(crab,{x:2.5,y:1.5,phaseTime:0});
  Object.assign(game.players[0],{x:4.5,y:1.5});
  if (seats.length>1) Object.assign(game.players[1],{x:3.5,y:2.5});
  return {game,crab};
}

test('the final spawn waits until its escorts are gone; the hermit gates victory in an old final-wave save', () => {
  const previous = JSON.parse(JSON.stringify(createGame({mode:'adventure',seed:2,countdown:0})));
  delete previous.adventure.route;
  delete previous.adventure.final;
  Object.assign(previous.adventure,{totalWaves:3,target:21});
  const game = createGame({snapshot:previous});
  Object.assign(game.adventure,{wave:3,waveTarget:9,waveKills:7,spawned:8,kills:19,spawnIn:0});
  game.monsters.splice(1);
  game.update(step);
  assert.equal(game.monsters.length,1);
  assert.notEqual(game.monsters[0].kind,'hermit');
  const m = game.monsters[0];
  game.blasts.push({x:Math.floor(m.x),y:Math.floor(m.y),owner:0,ttl:.4});
  game.update(2);
  assert.equal(game.monsters[0].kind,'hermit');
  assert.equal(game.result,null);
  game.players[0].shield=30;
  game.update(18);
  assert.deepEqual(game.monsters.map(m=>m.kind),['hermit'],'three-wave checkpoints keep their original duel');
  const snapshot = JSON.parse(JSON.stringify(game));
  snapshot.monsters = [];
  delete snapshot.adventure.bossId;
  Object.assign(snapshot.adventure,{spawned:9,waveKills:9,kills:21,spawnIn:0});
  const restored = createGame({snapshot});
  restored.update(step);
  assert.equal(restored.result,null);
  assert.equal(restored.adventure.target,22);
  assert.equal(restored.monsters[0].kind,'hermit');
});

test('the charge follows its preview while the player sidesteps; one actual bubble damages the exposed belly only once', () => {
  const {game,crab} = enterBossFight();
  game.update(step,{0:{drop:true}});
  assert.equal(crab.phase,'warn');
  assert.equal(crab.dir,'right');
  assert.deepEqual(crab.trail,[{x:3,y:1},{x:4,y:1},{x:5,y:1}]);
  game.blasts.push({x:2,y:1,owner:0,ttl:.45});
  const start = [crab.x,crab.y];
  game.update(.6,{0:{dy:1}});
  assert.equal(crab.phase,'warn');
  assert.deepEqual([crab.x,crab.y],start);
  assert.equal(crab.hp,3);
  game.update(.4,{0:{dx:1}});
  game.update(.65);
  assert.equal(crab.phase,'stunned');
  assert.deepEqual([crab.x,crab.y],[5.5,1.5]);
  assert.equal(game.players[0].hp,3);
  game.update(.90);
  assert.ok(game.blasts.some(b=>b.x===5 && b.y===1));
  assert.equal(crab.hp,2);
  assert.equal(game.players[0].hp,3);
  game.update(.25);
  assert.equal(crab.hp,2);
  assert.equal(game.adventure.waveKills,game.adventure.waveTarget-1);
});

function summonedFight() {
  const final = createGame({mode:'adventure',map:'leviathan',seed:7,countdown:0});
  const [dragon] = final.monsters;
  Object.assign(dragon,{hp:6,phase:'recover',phaseTime:10});
  final.update(step);
  return final;
}

test('one step beyond a marked lane dodges either hermit while marked cells require actual contact',()=>{
  for (const game of [enterBossFight().game,summonedFight()]) {
    const crab=game.monsters.find(m=>m.kind==='hermit'), [p]=game.players;
    const axis=crab.summoned?'y':'x', cross=crab.summoned?'x':'y';
    Object.assign(crab,{x:1.5,y:1.5,phase:'stalk',phaseTime:0});
    Object.assign(p,{x:1.5,y:1.5,[axis]:4.5,immune:0});
    game.update(step);
    assert.equal(crab.phase,'warn');
    assert.ok(crab.trail.every(t=>t[cross]===1));
    const inside=createGame({snapshot:game});
    inside.players[0][cross]=1.99;
    inside.update(1.3);
    assert.equal(inside.players[0].hp,3,'the charge has not reached the player yet');
    inside.update(.45);
    assert.equal(inside.players[0].hp,2,'the edge of the marked lane is dangerous');
    game.update(.15,{0:{['d'+cross]:1}});
    assert.ok(p[cross]>2 && p[cross]<2.1);
    game.update(1.65);
    assert.equal(p.hp,3,'the adjacent tile is safe');
  }
});

test('both reef and summoned hermits mark a shared starting tile and charge into an open lane at a corner',()=>{
  for (const game of [enterBossFight().game,summonedFight()]) {
    const crab=game.monsters.find(m=>m.kind==='hermit'), [p]=game.players;
    Object.assign(crab,{x:1.66,y:1.5,dir:'left',phase:'stalk',phaseTime:0});
    Object.assign(p,{x:1.35,y:1.5,immune:0});
    game.update(step);
    assert.equal(crab.phase,'warn');
    assert.equal(crab.dir,'down');
    assert.deepEqual(crab.trail.slice(0,2),[{x:1,y:1},{x:1,y:2}]);
    const stationary=createGame({snapshot:game});
    stationary.update(1.3);
    assert.equal(stationary.players[0].hp,2);
    game.update(.6,{0:{dx:1}});
    game.update(.9);
    assert.equal(p.hp,3);
    assert.ok(crab.y>2.5);
  }
});

test('an open-ended charge can hit players but cannot expose the belly; a wall removed during warning cannot stun it', () => {
  for (const breaksWall of [false,true]) {
    const {game,crab} = enterBossFight();
    if (!breaksWall) game.tiles[1][6]='.';
    game.update(step);
    assert.equal(crab.phase,'warn');
    game.tiles[1][6]='.';
    game.blasts.push({x:Math.floor(crab.x),y:1,owner:1,ttl:1});
    game.update(2.25);
    assert.equal(game.players[0].hp,2);
    assert.equal(crab.phase,'stalk');
    assert.equal(crab.hp,3);
  }
});

test('solo or shared-keyboard players clear the reef by timing three real bubbles to the wall impacts', () => {
  for (const seats of [[0],[0,1]]) {
    const {game,crab} = enterBossFight(seats);
    for (let hit=0;hit<3;hit++) {
      // Place the same encounter geometry before each cycle, exercising all
      // warning, movement, collision, fuse and damage steps for each bubble.
      const attacker = game.players[hit % seats.length];
      for (const p of game.players) Object.assign(p,{x:1.5,y:3.5});
      Object.assign(attacker,{x:4.5,y:1.5});
      Object.assign(crab,{x:2.5,y:1.5,phase:'stalk',phaseTime:0});
      game.update(step,{[attacker.id]:{drop:true}});
      game.update(.6,{[attacker.id]:{dy:1}});
      game.update(.4,{[attacker.id]:{dx:1}});
      game.update(2);
      assert.equal(crab.hp,2-hit);
      if (hit<2) assert.equal(game.result,null);
      assert.ok(game.players.every(p=>p.hp===3));
    }
    assert.equal(game.result,null);
    for (let i=0; i<30 && game.adventure.clear; i++) game.update(step);
    assert.equal(game.adventure.draft.wave,1);
    assert.equal(game.monsters.length,0);
    assert.equal(game.adventure.kills,game.adventure.waveTarget);
    assert.equal(game.players[0].kos,1);
  }
});

test('one player can beat the full fight without repositioning the crab or resetting its phase', () => {
  const {game,crab} = enterBossFight();
  // A small courtyard provides three walls to lure the same boss into.
  for (let y=0; y<=6; y++) for (let x=0; x<=6; x++) {
    game.tiles[y][x] = x && y && x<6 && y<6 ? '.' : '#';
  }
  const p = game.players[0];
  function walk(dx,dy,tiles) {
    game.update(tiles/p.speed,{0:{dx,dy}});
  }
  function waitFor(condition) {
    for (let i=0; i<300 && !condition(); i++) game.update(step);
    assert.ok(condition());
  }
  for (const [facing,motions] of [
    ['right',[[0,1,2],[1,0,1],[0,1,1]]],
    ['down',[[-1,0,2],[0,1,1],[-1,0,1]]],
    ['left',[[0,-1,2],[1,0,1]]],
  ]) {
    waitFor(()=>crab.phase==='warn');
    assert.equal(crab.dir,facing);
    const hp = crab.hp;
    game.update(step,{0:{drop:true}});
    for (const [dx,dy,count] of motions) walk(dx,dy,count);
    waitFor(()=>crab.hp<hp);
    assert.equal(p.hp,3);
  }
  waitFor(()=>game.adventure.draft);
  assert.equal(game.adventure.draft.wave,1);
});
