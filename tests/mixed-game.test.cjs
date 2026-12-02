const test = require('node:test');
const assert = require('node:assert/strict');
const { createGame, itemTypes, mapIds, outcomeFor } = require('../game.js');
const { snapshot } = require('./checkpoint.cjs');

test('configured seats select AI independently of teams and preserve player one', () => {
  for (const [mode, seats, botSeats, expectedBots, teams] of [
    ['battle', [0,2], [1,3], [false,true,false,true], [0,1,2,3]],
    ['battle', [0], [0,1,2,3], [false,true,true,true], [0,1,2,3]],
    ['battle', [0], [1], [false,true], [0,1]],
    ['teams', [0], [1], [false,true,true,true], [0,0,1,1]],
    ['teams', [0,1], [], [false,false,true,true], [0,0,1,1]],
    ['battle', [0], [], [false], [0]],
  ]) {
    const { players } = createGame({ mode, seats, botSeats });
    assert.deepEqual(players.map(p => p.bot), expectedBots, mode);
    assert.deepEqual(players.map(p => p.team), teams, mode);
  }
});

test('mixed arena bots navigate, place bubbles and collect items across all nine maps', () => {
  for (const map of mapIds) {
    const drops = new Set(), moved = new Set();
    const game = createGame({ mode: 'battle', seats:[0,1,2,3], map, botSeats: [1, 3], seed: 17, countdown: 0,
      sound(event, id) { if (event === 'drop') drops.add(id); } });
    for (let i = 0; i < 2500 && !game.result; i++) {
      game.update(0.05);
      for (const p of game.players) if (p.moving) moved.add(p.id);
    }
    assert.deepEqual(moved, new Set([1, 3]), map);
    assert.deepEqual(drops, new Set([1, 3]), map);
    for (const p of game.players) {
      assert.equal(p.items > 0, p.bot, map);
      assert.equal(p.items, itemTypes.reduce((sum, type) => sum + p.pickups[type], 0));
    }
    assert.ok(game.result, map);
  }
});

test('a mixed checkpoint keeps bot decisions, inventories and winners in sync through the rest of a round', () => {
  const game = createGame({ mode: 'battle', seats:[0,1,2,3], botSeats: [1, 3], seed: 1, countdown: 0 });
  for (let t = 0; t < 100; t++) game.update(0.05);
  const restored = createGame({ snapshot: snapshot(game) });
  // A stray human input for a bot seat must not change its AI decisions.
  for (let t = 0; t < 2500 && !game.result; t++) {
    game.update(0.05);
    restored.update(0.05, { 1: { dx: 1, drop: true }, 3: { dy: -1, drop: true } });
  }
  assert.deepEqual(snapshot(restored), snapshot(game));
  const winner = game.result.winner;
  assert.ok(game.players[winner].bot);
  assert.deepEqual(game.players.map(p => outcomeFor(game, p.id)), game.players.map(p => p.id === winner ? 'win' : 'lose'));
});
