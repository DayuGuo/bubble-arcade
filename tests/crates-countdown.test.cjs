const test = require('node:test');
const assert = require('node:assert/strict');
const { createGame, mapIds } = require('../game.js');

// From the source checkout: node --test tests/crates-countdown.test.cjs
const right = { 0: { dx: 1 } };
const duel = () => createGame({ map: 'harbor', mode: 'battle', seats:[0,1], countdown: 0, random: () => 0.1 });

test('the opening freezes both players and does not spend match time or queue a bomb', () => {
  const game = createGame({ mode: 'battle', seats:[0,1] });
  const input = { 0: { dx: 1, drop: true }, 1: { dx: -1, drop: true } };
  const positions = game.players.map(p => p.x);
  game.update(2.9, input);
  assert.deepEqual(game.players.map(p => p.x), positions);
  assert.equal(game.bombs.length, 0);
  assert.equal(game.timeLeft, 120);
  assert.ok(game.countdown > 0 && game.countdown < 0.11);
  // This input began before GO. Its movement applies only to the last 0.1 s.
  game.update(0.2, input);
  assert.equal(game.countdown, 0);
  assert.ok(Math.abs(game.timeLeft - 119.9) < 1e-8);
  assert.ok(Math.abs(game.players[0].x - (positions[0] + 0.355)) < 1e-8);
  assert.equal(game.bombs.length, 0);
  game.update(0.02, input);
  assert.equal(game.bombs.length, 2);
});

test('every board has mirrored movable crates and keeps ordinary crates', () => {
  for (const map of mapIds) {
    const {tiles, players} = createGame({map});
    const counts = tiles.flat();
    assert.equal(counts.filter(c => c === 'X').length, 4, map);
    assert.ok(counts.includes('+'), map);
    for (const row of tiles) assert.deepEqual(row, [...row].reverse(), map);
    for (const p of players) assert.equal(tiles[Math.floor(p.y)][Math.floor(p.x)], '.');
  }
});

test('an uninterrupted hold at the crate face moves it one square, even on the guest seat', () => {
  for (const seat of [0, 1]) {
    const game = duel();
    const dx = seat === 0 ? 1 : -1;
    const x = seat === 0 ? 4 : 10;
    const p = game.players[seat];
    const input = { [seat]: { dx } };
    game.update(0.5, input);
    assert.equal(p.push, null);  // Still walking towards the crate.
    game.update(0.4, input);
    assert.equal(game.tiles[1][x], 'X');
    game.update(0.03, {});       // Releasing loses the partial hold.
    game.update(0.23, input);
    game.update(0.03, { [seat]: { dy: -1 } }); // A turn also loses the hold.
    game.update(0.32, input);
    assert.equal(game.tiles[1][x], 'X');
    game.update(0.09, input);
    assert.equal(game.tiles[1][x], '.');
    assert.equal(game.tiles[1][x + dx], 'X');
    assert.equal(game.pushes[0].fromX, x);
    assert.equal(game.pushes[0].x, x + dx);
    game.update(0.21, {});
    assert.deepEqual(game.pushes, []);
  }
});

test('a push requires an empty destination and cannot be charged through a blocker', () => {
  const obstacles = [
    g => { g.tiles[1][5] = '#'; },
    g => { g.tiles[1][5] = '+'; },
    g => { g.tiles[1][5] = 'X'; },
    g => { g.bombs.push({x: 5, y: 1, owner: 1, timer: 2, power: 2}); },
    g => { g.blasts.push({x: 5, y: 1, owner: 1, ttl: 1}); },
    g => { g.items.push({x: 5, y: 1, type: 'speed'}); },
    g => { Object.assign(g.players[1], {x: 5.5, y: 1.5}); },
    g => { Object.assign(g.players[1], {x: 5.5, y: 1.5, trapped: 3}); },
  ];
  for (const addObstacle of obstacles) {
    const game = duel();
    game.players[0].x = 3.78;
    addObstacle(game);
    game.update(0.65, right);
    assert.equal(game.tiles[1][4], 'X');
    assert.equal(game.players[0].push, null);
    game.tiles[1][5] = '.';
    game.items = []; game.blasts = []; game.bombs = [];
    game.players[1].x = 13.5;
    game.update(0.16, right);
    assert.equal(game.tiles[1][4], 'X');
    game.update(0.25, right);
    assert.equal(game.tiles[1][5], 'X');
  }
});

test('simultaneous pushes into the same cell preserve both crates', () => {
  const game = duel();
  game.tiles[1][6] = 'X';
  game.tiles[1][7] = '.';
  game.players[0].x = 3.78;
  game.players[1].x = 7.22;
  const before = game.tiles.flat().filter(c => c === 'X').length;
  game.update(0.41, {0: {dx: 1}, 1: {dx: -1}});
  assert.equal(game.tiles[1][5], 'X');
  assert.equal(game.pushes.length, 1);
  assert.equal(game.tiles.flat().filter(c => c === 'X').length, before);
});

test('an off-center turn can approach a stationary crate up to its face', () => {
  const g=createGame({map:'sakura',mode: 'battle', seats:[0],seed:1});
  const p=g.players[0];
  Object.assign(p,{x:3.5,y:3.12});
  assert.equal(g.tiles[3][2],'+');
  g.update(0.45,{0:{dx:-1}});
  assert.ok(Math.abs(p.x-3.22)<1e-8);
  assert.equal(p.y,3.12);
  assert.equal(g.tiles[3][2],'+');
});

test('a player crossing from the side waits until the sliding box clears its original square', () => {
  const g=duel(), [p,q]=g.players;
  g.tiles[1][4]='.';
  g.tiles[2][4]='X';
  g.tiles[2][5]=g.tiles[3][4]=g.tiles[2][3]='.';
  Object.assign(p,{x:3.78,y:2.5});
  Object.assign(q,{x:4.5,y:3.22});
  const inputs={0:{dx:1},1:{dy:-1}};
  g.update(0.41,inputs);
  assert.equal(g.tiles[2][5],'X');
  assert.ok(g.pushes.length);
  g.update(0.10,inputs);
  assert.ok(g.pushes.length);
  assert.equal(q.y,3.22);
  g.update(0.13,inputs);
  assert.equal(g.pushes.length,0);
  assert.ok(q.y<3.22);
});

test('breaking a sliding crate releases its old square immediately', () => {
  const g=duel(), p=g.players[0];
  p.x=3.78;
  g.update(0.41,right);
  assert.equal(g.pushes.length,1);
  g.bombs.push({x:6,y:1,owner:1,timer:0,power:1});
  g.update(0.03,right);
  assert.equal(g.tiles[1][5],'.');
  assert.equal(g.pushes.length,0);
  assert.ok(p.x>3.78);
});

test('a chained burst destroys X, stops there, and can uncover an item', () => {
  const game = duel();
  game.tiles[4][3] = '.'; // Isolate the X crate from the second bomb's vertical ray.
  game.bombs.push({x: 1, y: 1, owner: 0, power: 2, timer: 0.01},
                  {x: 3, y: 1, owner: 1, power: 3, timer: 2});
  game.update(0.04);
  assert.equal(game.bombs.length, 0);
  assert.equal(game.tiles[1][4], '.');
  assert.ok(game.blasts.some(b => b.x === 4 && b.y === 1));
  assert.ok(!game.blasts.some(b => b.x === 5 && b.y === 1));
  assert.ok(game.items.some(i => i.x === 4 && i.y === 1));
  assert.equal(game.players[1].crates, 1);
});
