const test = require('node:test');
const assert = require('node:assert/strict');
const { createGame, mapIds, itemTypes, ROUND_TIME } = require('../game.js');
const peer = require('../peer.js');

const cells = game => [...game.bombs, ...game.items];
const wave = (game, time) => cells(game).filter(cell => cell.landedAt === time);
const pos = cell => [cell.x, cell.y].join(',');

test('waves follow played time at 60, 70, … seconds, including practice but excluding countdown and results', () => {
  for (const mode of ['four', 'practice']) {
    const drops = [];
    const game = createGame({ mode, seed: 4, sound(event) {
      if (event === 'airdrop') drops.push(Math.round(game.stats.elapsed));
    } });
    for (const p of game.players) p.immune = 200;
    game.update(game.countdown + 59.99);
    assert.equal(cells(game).some(cell => cell.landedAt != null), false);
    const last = mode === 'practice' ? 130 : 110;
    for (let at = 60; at <= last; at += 10) {
      game.update(0.01);
      const landed = wave(game, at);
      assert.ok([3, 4].includes(landed.length), at);
      assert.equal(new Set(landed.map(pos)).size, landed.length);
      assert.ok(landed.some(cell => cell.owner === null && cell.timer === 2.45 && cell.power === 2));
      assert.ok(landed.some(cell => itemTypes.includes(cell.type)));
      game.update(9.99);
    }
    if (mode === 'four') {
      game.update(1);
      assert.ok(game.result);
      assert.equal(wave(game, ROUND_TIME).length, 0);
      game.update(20);
    }
    assert.deepEqual(drops, Array.from({length: (last - 60) / 10 + 1}, (_, i) => 60 + i * 10));
  }
});

test('drop locations are unique free cells, share the seeded RNG and survive authority handoff', () => {
  const patterns = new Set(), counts = new Set();
  for (const [seed, map] of mapIds.entries()) {
    const game = createGame({ mode: 'four', map, countdown: 0, seed });
    game.update(59.99);
    const forbidden = new Set(game.items.map(pos));
    for (const p of game.players) forbidden.add([Math.floor(p.x), Math.floor(p.y)].join(','));
    game.bombs.push({x: 2, y: 1, owner: 0, power: 2, timer: 10});
    game.blasts.push({x: 3, y: 1, owner: 0, edges: 0, ttl: 0.4});
    forbidden.add('2,1'); forbidden.add('3,1');
    const before = createGame({snapshot: peer.snapshot(game)});
    const noInput = peer.neutral + 18 * peer.neutral;
    peer.advance(game, noInput);
    peer.advance(before, noInput);
    assert.deepEqual(peer.snapshot(before), peer.snapshot(game));
    const landed = wave(game, 60);
    for (const cell of landed) {
      assert.equal(game.tiles[cell.y][cell.x], '.');
      assert.ok(!forbidden.has(pos(cell)));
    }
    patterns.add(landed.map(pos).join('/'));
    counts.add(landed.length);
    const after = createGame({snapshot: peer.snapshot(game)});
    for (let i = 0; i < 310; i++) {
      peer.advance(game, noInput);
      peer.advance(after, noInput);
    }
    assert.deepEqual(peer.snapshot(after), peer.snapshot(game));
  }
  assert.deepEqual(counts, new Set([3, 4]));
  assert.ok(patterns.size > 1);
});

test('a nearly full arena only uses the remaining open cells', () => {
  const game = createGame({ mode: 'practice', seed: 5 });
  game.update(59.99);
  game.items = [];
  for (let y = 1; y < game.height - 1; y++) for (let x = 1; x < game.width - 1; x++) {
    if (game.tiles[y][x] === '.' && !(y === 1 && x <= 2)) game.items.push({x, y, type:'power'});
  }
  game.update(0.01);
  const landed = wave(game, 60);
  assert.equal(landed.length, 1);
  assert.equal(pos(landed[0]), '2,1');
});

test('a neutral bubble can break crates, chain other bubbles and trap without awarding a player KO', () => {
  const game = createGame({ mode: 'versus', countdown: 0, seed: 2 });
  game.bombs.push({x: 3, y: 1, owner: null, timer: 0, power: 2});
  game.bombs.push({x: 3, y: 2, owner: 1, timer: 8, power: 2});
  game.update(0.05);
  assert.equal(game.bombs.length, 0);
  assert.equal(game.tiles[1][4], '.');
  assert.equal(game.players[0].trappedBy, null);
  assert.ok(game.players[0].trapped > 0);
  assert.equal(game.blasts.find(b => b.x === 4 && b.y === 1).owner, null);
  assert.deepEqual(game.players.map(p => p.crates), [0, 1]);
  game.update(5);
  assert.equal(game.players[0].alive, false);
  assert.deepEqual(game.players.map(p => p.kos), [0, 0]);
});
