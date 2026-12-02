const test = require('node:test');
const assert = require('node:assert/strict');
const { createGame, itemTypes, mapIds } = require('../game.js');

const duel = () => createGame({ mode: 'battle', seats:[0,1], countdown: 0, seed: 19 });
const frame = 0.05;
const snapshot = game => JSON.parse(JSON.stringify(game));

function give(game, seat, type) {
  const player = game.players[seat];
  game.items.push({ x: Math.floor(player.x), y: Math.floor(player.y), type });
  game.update(frame);
}

test('spring courtyard is 13×11, with all five items placed on reachable squares', () => {
  const game = createGame();
  assert.equal(game.map, 'sakura');
  assert.deepEqual([game.width, game.height], [13, 11]);
  for (const map of mapIds.slice(1)) {
    const legacy = createGame({ map });
    assert.deepEqual([legacy.width, legacy.height], [15, 11], map);
  }
  const open = new Set(['1,1']), queue = [[1, 1]];
  for (const [x, y] of queue) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, key = [nx, ny].join(',');
      if (game.tiles[ny][nx] !== '.' || open.has(key)) continue;
      open.add(key);
      queue.push([nx, ny]);
    }
  }
  assert.deepEqual(new Set(game.items.map(i => i.type)), new Set(itemTypes));
  for (const item of game.items) assert.ok(open.has([item.x, item.y].join(',')), item.type);
});

test('pickup totals and per-type history belong to each seat, including capped upgrades', () => {
  const game = duel(), [host, guest] = game.players;
  for (let i = 0; i < 8; i++) give(game, 1, 'capacity');
  for (const type of itemTypes.filter(i => i !== 'capacity')) give(game, 1, type);
  give(game, 0, 'needle');
  assert.equal(guest.capacity, 5);
  assert.equal(guest.power, 3);
  assert.equal(guest.speed, 3.55 + 0.42);
  assert.equal(guest.items, 12);
  assert.deepEqual(guest.pickups, { capacity: 8, power: 1, speed: 1, shield: 1, needle: 1 });
  assert.equal(host.items, 1);
  assert.equal(host.pickups.capacity, 0);
  assert.equal(host.pickups.needle, 1);
  assert.equal(game.stats.items, 1);
});

test('old checkpoints retire lightning without changing the remaining inventory and upgrades', () => {
  const game = duel();
  give(game, 0, 'speed');
  const saved = snapshot(game);
  saved.items.push({x: 2, y: 1, type: 'lightning'});
  saved.players[0].boost = 4;
  saved.players[0].pickups.lightning = 2;
  saved.players[0].items += 2;
  saved.stats.items += 2;
  const restored = createGame({snapshot: saved});
  assert.deepEqual(snapshot(restored), snapshot(game));
  assert.equal(saved.players[0].boost, 4);

  const p = restored.players[0], x = p.x;
  restored.update(frame, [{dx: 1}]);
  assert.ok(Math.abs(p.x - x - p.speed * frame) < 1e-8);
});

test('shield protects against splashes for six seconds and needle frees its holder once', () => {
  const game = duel(), p = game.players[1];
  give(game, 1, 'shield');
  give(game, 1, 'needle');
  const hit = () => game.blasts.push({ x: Math.floor(p.x), y: Math.floor(p.y), owner: 0, ttl: 0.43 });
  hit();
  game.update(frame);
  assert.equal(p.trapped, 0);
  game.update(6);
  assert.equal(p.shield, 0);
  hit();
  game.update(frame);
  assert.ok(p.trapped > 4);
  game.update(frame, { 1: { drop: true } });
  assert.equal(p.trapped, 0);
  assert.ok(p.immune > 0);
  assert.equal(p.action, 'rescue');
  assert.equal(p.needles, 0);
  assert.equal(p.pickups.needle, 1);
  assert.equal(p.rescues, 0);
  assert.equal(game.bombs.length, 0);
  game.update(1.1);
  hit();
  game.update(frame, { 1: { drop: true } });
  assert.ok(p.trapped > 4);
  assert.equal(game.bombs.length, 0);
});

test('blast edge masks describe exactly the visited segments of a blocked water ray', () => {
  const game = duel();
  game.bombs.push({ x: 3, y: 1, owner: 1, timer: 0, power: 5 });
  game.update(frame);
  const find = (x, y) => game.blasts.find(b => b.x === x && b.y === y);
  assert.equal(find(3, 1).edges, 1 | 2 | 4);
  assert.equal(find(4, 1).edges, 4);
  assert.equal(find(2, 1).edges, 1 | 4);
  assert.equal(find(1, 1).edges, 1);
  assert.equal(find(5, 1), undefined);
});

test('seeded replays and a restored checkpoint reproduce the same complete round', () => {
  const options = { seed: 0, countdown: 0, mode: 'teams', seats:[0,1], map: 'sakura' };
  const host = createGame(options);
  const fallback = createGame(options);
  const input = i => [{ dx: i % 70 < 35 ? 1 : -1, drop: i % 61 === 0 }, { dy: i % 90 < 45 ? 1 : -1 }];
  for (let i = 0; i < 80; i++) {
    host.update(frame, input(i));
    fallback.update(frame, input(i));
  }
  const saved = snapshot(host);
  saved.tiles = saved.tiles.map(row => row.join(''));
  const restored = createGame({ snapshot: saved });
  saved.players[0].pickups.power = 99;
  assert.deepEqual(snapshot(host), snapshot(restored));
  for (let i = 80; i < 2600 && !host.result; i++) {
    for (const simulation of [host, fallback, restored]) simulation.update(frame, input(i));
  }
  assert.ok(host.result);
  assert.deepEqual(snapshot(fallback), snapshot(host));
  assert.deepEqual(snapshot(restored), snapshot(host));
});
