const test = require('node:test');
const assert = require('node:assert/strict');
const { createGame, outcomeFor, ROUND_TIME } = require('../game.js');

test('practice starts immediately with one human and stays playable past the match limit', () => {
  const game = createGame({ mode: 'battle', seats:[0], map: 'harbor', seed: 1 });
  const [player] = game.players;
  assert.equal(game.countdown, 0);
  assert.equal(game.players.length, 1);
  assert.equal(player.bot, false);
  game.update(0.1, [{ dx: 1 }]);
  assert.ok(player.x > 1.5);
  game.update(ROUND_TIME + 10);
  assert.equal(game.result, null);
  assert.equal(game.timeLeft, null);
  assert.ok(game.stats.elapsed > ROUND_TIME);
  const restored = createGame({ snapshot: game });
  assert.equal(restored.map, 'harbor');
  assert.equal(restored.mode, 'battle');
  assert.equal(restored.players.length, 1);
  assert.equal(restored.stats.elapsed, game.stats.elapsed);
});

test('practice uses the normal pickup, water and self-rescue rules and ends on defeat', () => {
  const game = createGame({ mode: 'battle', seats:[0], seed: 1 });
  const [player] = game.players;
  game.update(2 / player.speed, [{ dx: 1 }]);
  game.update(1 / player.speed, [{ dy: 1 }]);
  assert.equal(player.pickups.capacity, 1);
  assert.equal(player.capacity, 2);
  game.items.push({ x: 3, y: 2, type: 'needle' });
  game.update(0.02, [{ drop: true }]);
  assert.equal(game.bombs.length, 1);
  game.update(2.6);
  assert.ok(player.trapped > 0);
  assert.equal(game.result, null);
  game.update(0.02, [{ drop: true }]);
  assert.equal(player.trapped, 0);
  assert.equal(player.needles, 0);
  assert.equal(player.pickups.needle, 1);
  game.update(1.1);
  game.update(0.02, [{ drop: true }]);
  game.update(7.1);
  assert.equal(player.alive, false);
  assert.equal(outcomeFor(game, 0), 'lose');
});
