const test = require('node:test');
const assert = require('node:assert/strict');
const { createGame, itemTypes, mapIds, outcomeFor } = require('../game.js');

const create = (map = 'sakura') => createGame({ mode: 'four', map, seed: 7, countdown: 0 });
const atPlayer = (p, type) => ({ x: Math.floor(p.x), y: Math.floor(p.y), type });

test('four independent human seats spawn on playable corners on every map', () => {
  for (const map of mapIds) {
    const game = create(map);
    const expectedSquares = [[1, 1], [1, game.height - 2], [game.width - 2, 1], [game.width - 2, game.height - 2]];
    assert.deepEqual(game.players.map(p => [Math.floor(p.x), Math.floor(p.y)]), expectedSquares, map);
    for (const [id, p] of game.players.entries()) {
      assert.equal(p.bot, false);
      assert.equal(p.team, id);
      assert.equal(game.tiles[Math.floor(p.y)][Math.floor(p.x)], '.');
    }
    const positions = game.players.map(p => p.x);
    game.update(0.05, { 2: { dx: -1, drop: true }, 3: { dx: -1, drop: true } });
    assert.deepEqual(game.bombs.map(b => b.owner), [2, 3], map);
    assert.deepEqual(game.players.slice(0, 2).map(p => p.x), positions.slice(0, 2));
    assert.ok(game.players[2].x < positions[2] && game.players[3].x < positions[3], map);
  }
});

test('simultaneous pickups survive a checkpoint and a contested item is counted once', () => {
  const game = create();
  const types = ['capacity', 'speed', 'needle', 'shield'];
  game.items = game.players.map((p, i) => atPlayer(p, types[i]));
  game.update(0.05);
  const restored = createGame({ snapshot: game });
  assert.deepEqual(restored.items, []);
  for (const p of restored.players) {
    assert.equal(p.items, 1);
    assert.deepEqual(p.pickups, Object.fromEntries(itemTypes.map(t => [t, Number(t === types[p.id])])));
  }
  assert.equal(restored.players[2].needles, 1);
  assert.ok(restored.players[3].shield > 0);
  const [first, second] = restored.players;
  second.x = first.x;
  second.y = first.y;
  restored.items = [atPlayer(first, 'power')];
  restored.update(0.05);
  assert.equal(restored.items.length, 0);
  assert.equal(first.pickups.power + second.pickups.power, 1);
  assert.equal(restored.players.reduce((n, p) => n + p.items, 0), 5);
});

test('four-player match continues after the host is eliminated and declares the last survivor', () => {
  const game = create();
  game.players[0].alive = false;
  game.players[1].alive = false;
  game.update(0.05);
  assert.equal(game.result, null);
  game.players[2].alive = false;
  game.update(0.05);
  assert.equal(game.result.winner, 3);
  assert.deepEqual(game.players.map(p => outcomeFor(game, p.id)), ['lose', 'lose', 'lose', 'win']);
});

test('survivors tie at timeout and simultaneous total elimination is a draw', () => {
  const game = create();
  game.players[0].alive = false;
  game.players[2].alive = false;
  game.timeLeft = 0.01;
  game.update(0.05);
  assert.deepEqual(game.players.map(p => outcomeFor(game, p.id)), ['lose', 'draw', 'lose', 'draw']);
  const wiped = create();
  wiped.players.forEach(p => { p.alive = false; });
  wiped.update(0.05);
  assert.deepEqual(wiped.players.map(p => outcomeFor(wiped, p.id)), Array(4).fill('draw'));
});
