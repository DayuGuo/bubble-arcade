const test = require('node:test');
const assert = require('node:assert/strict');
const { createGame } = require('../game.js');

const frame = 1 / 30;

test('a blast locks the exact position and facing of human and bot seats until elimination', () => {
  for (const seat of [0, 1, 2, 3]) {
    const game = createGame({mode: 'battle', seats:[0,1,2,3], seed:5, countdown:0, botSeats:seat === 3 ? [seat] : []});
    const p = game.players[seat];
    Object.assign(p, {x:3.42, y:2.65, dir:'left', moving:true});
    game.bombs.push({x:3, y:2, power:1, owner:null, timer:0});
    for (const direction of [{dy:-1}, {dy:1}, {dx:1}, {dx:-1}]) {
      game.update(0.5, {[seat]:{...direction, drop:true}});
      assert.ok(p.trapped > 0);
      assert.deepEqual([p.x, p.y, p.dir, p.moving], [3.42, 2.65, 'left', false]);
      assert.equal(game.bombs.length, 0);
    }
    game.update(3, {[seat]:{dy:1}});
    assert.equal(p.alive, false);
    assert.deepEqual([p.x, p.y, p.moving], [3.42, 2.65, false]);
  }
});

test('entering water stops the walking pose on the contact step and survives a checkpoint', () => {
  const game = createGame({mode: 'battle', seats:[0], seed:5});
  const [p] = game.players;
  Object.assign(p, {x:2.96, y:1.5});
  game.blasts.push({x:3, y:1, owner:null, ttl:0.4});
  game.update(frame, [{dx:1}]);
  assert.ok(p.x >= 3 && p.trapped > 0);
  assert.equal(p.moving, false);
  const hit = [p.x, p.y];
  const old = JSON.parse(JSON.stringify(game));
  old.players[0].moving = true;
  const restored = createGame({snapshot:old});
  assert.equal(restored.players[0].moving, false);
  for (const simulation of [game, restored]) {
    simulation.update(0.25, [{dy:1}]);
    assert.deepEqual([simulation.players[0].x, simulation.players[0].y], hit);
  }
});

test('getting trapped cancels a crate push and one needle restores control without placing a bubble', () => {
  const game = createGame({mode: 'battle', seats:[0], map:'harbor', seed:8});
  const [p] = game.players;
  Object.assign(p, {x:3.78, y:1.5, needles:1});
  game.update(0.32, [{dx:1}]);
  assert.ok(p.push?.held > 0.3);
  game.blasts.push({x:3, y:1, ttl:0.15, owner:null});
  game.update(0.5, [{dx:1}]);
  assert.ok(p.trapped > 0);
  assert.equal(p.push, null);
  assert.equal(game.tiles[1][4], 'X');
  game.update(frame, [{dx:-1, drop:true}]);
  assert.deepEqual([p.trapped, p.needles, p.action, game.bombs.length], [0, 0, 'rescue', 0]);
  assert.ok(p.x < 3.78 && p.moving);
});

test('a teammate can reach a stationary trapped player and release them', () => {
  const game = createGame({mode: 'teams', seats:[0,1], seed:3, countdown:0});
  const [victim, rescuer] = game.players;
  Object.assign(rescuer, {x:2.5, y:1.5});
  game.blasts.push({x:1, y:1, ttl:0.1, owner:null});
  game.update(0.15, [{dy:1}]);
  assert.ok(victim.trapped > 0);
  assert.deepEqual([victim.x, victim.y], [1.5,1.5]);
  game.update(0.15, {1:{dx:-1}});
  assert.equal(victim.trapped, 0);
  assert.equal(rescuer.rescues, 1);
  game.update(frame, [{dy:1}]);
  assert.ok(victim.y > 1.5 && victim.moving);
});
