const test = require('node:test');
const assert = require('node:assert/strict');
const {createGame} = require('../game.js');
const {snapshot} = require('./checkpoint.cjs');
const tick = 1/30;

function encounter(map) {
  const game = createGame({mode:'adventure',map,seats:[0,1],countdown:0,seed:34});
  for (const row of game.tiles.slice(1,-1)) row.fill('.',1,-1);
  game.items.length = 0;
  game.monsters.splice(1);
  const [m] = game.monsters, [p,q] = game.players, run = game.adventure;
  Object.assign(m,{x:8.5,y:7.5,target:null});
  Object.assign(p,{x:9.5,y:7.5});
  Object.assign(q,{x:11.5,y:6.5});
  run.spawned = run.waveTarget;
  run.skillCooldown = 0;
  return {game,m,p,q,run};
}

function until(game, predicate) {
  for (let i=0;i<180 && !predicate();i++) game.update(tick);
  assert.ok(predicate());
}

test('pincers stop at obstructions, pause their caster and hit only their printed tiles',()=>{
  const {game,m,p,q,run} = encounter('harbor');
  game.tiles[7][7] = '+';
  game.bombs.push({owner:0,x:10,y:7,timer:5,power:1});
  game.update(tick);
  assert.deepEqual(run.skill.tiles,[{x:9,y:7}]);
  assert.equal(run.skill.kind,'pincer');
  assert.equal(run.skill.phase,'warn');
  game.tiles[7][7] = '.';
  p.y = 6.5;
  Object.assign(q,{x:9.5,y:7.5});
  game.update(.65);
  assert.deepEqual(run.skill.tiles,[{x:9,y:7}]);
  assert.deepEqual([m.x,m.y,q.hp],[8.5,7.5,3]);
  until(game,()=>run.skill?.phase==='strike');
  assert.deepEqual([p.hp,q.hp],[3,2]);
  until(game,()=>!run.skill);
  assert.ok(run.skillCooldown>2);
});

test('feathers lock one nearby tile, survive a checkpoint and stop when their caster is defeated',()=>{
  const {game,m,p,q,run} = encounter('snow');
  p.x = 12.5;
  game.update(tick);
  assert.equal(run.skill.kind,'feather');
  assert.deepEqual(run.skill.tiles,[{x:12,y:7}]);
  p.y = 8.5;
  Object.assign(q,{x:12.5,y:7.5,shield:2});
  const resumed = createGame({snapshot:snapshot(game)});
  game.update(1.05);
  resumed.update(1.05);
  assert.deepEqual(snapshot(game),snapshot(resumed));
  assert.equal(run.skill.phase,'strike');
  assert.deepEqual([p.hp,q.hp],[3,3]);
  q.shield = 0;
  game.update(tick);
  assert.equal(q.hp,2);
  until(game,()=>!run.skill);
  Object.assign(m,{x:8.5,y:7.5,target:null});
  Object.assign(p,{x:8.5,y:9.5});
  run.skillCooldown = 0;
  game.update(tick);
  assert.deepEqual(run.skill.tiles,[{x:12,y:7}],'the next cast marks the other nearby partner');
  game.blasts.push({x:8,y:7,owner:0,ttl:.4,edges:0});
  game.update(tick);
  assert.equal(run.skill,null);
  assert.equal(game.monsters.length,0);
});

test('mint slime slows only while standing in the active patch; a shield crosses at full speed',()=>{
  const {game,m,p,q,run} = encounter('garden');
  Object.assign(p,{x:8.5,y:10.5});
  game.update(tick);
  assert.equal(run.skill.kind,'slime');
  assert.deepEqual(run.skill.tiles,[{x:8,y:7}]);
  until(game,()=>run.skill.phase==='strike');
  game.blasts.push({x:Math.floor(m.x),y:Math.floor(m.y),owner:0,ttl:.09,edges:0});
  game.update(.12);
  assert.equal(game.monsters.length,0);
  assert.equal(run.skill.phase,'strike','already deposited slime remains on the floor');
  for (const player of [p,q]) Object.assign(player,{x:8.1,y:7.5});
  q.shield = 1;
  game.update(.1,[{dx:1},{dx:1}]);
  assert.ok(Math.abs(p.x-8.1-.1*p.speed*.6)<1e-9);
  assert.ok(Math.abs(q.x-8.1-.1*q.speed)<1e-9);
  assert.deepEqual([p.hp,q.hp],[3,3]);
  p.y = 8.5;
  const before = p.x;
  game.update(.1,[{dx:1}]);
  assert.ok(Math.abs(p.x-before-.1*p.speed)<1e-9);
  until(game,()=>!run.skill);
});
