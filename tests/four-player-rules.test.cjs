const test = require('node:test');
const assert = require('node:assert/strict');
const { createGame, itemTypes, mapIds, outcomeFor } = require('../game.js');

const create = (map = 'sakura') => createGame({ mode: 'battle', seats:[0,1,2,3], map, seed: 7, countdown: 0 });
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

test('unused local seats never spawn, and sparse identities survive pickups, combat and replay', () => {
  for (let roster = 0; roster < 8; roster++) {
    const seats = [0, ...[1,2,3].filter(id => roster & (1 << (id - 1)))];
    const game = createGame({mode:'battle',seats,countdown:0,seed:17});
    assert.deepEqual(game.players.map(p => p.id),seats);
    assert.deepEqual(game.players.map(p => p.team),seats);
    assert.equal(game.timeLeft === null,seats.length === 1);
    if (seats.length === 1) {
      game.update(122);
      assert.equal(game.result,null);
    }
  }
  const game = createGame({mode:'battle',seats:[0,3],seed:7,countdown:0});
  const [host, guest] = game.players;
  game.items = [atPlayer(guest,'needle')];
  game.update(.05,{3:{drop:true}});
  assert.equal(game.bombs[0].owner,3);
  assert.equal(guest.pickups.needle,1);
  host.x = guest.x;
  host.y = guest.y;
  guest.shield = 6;
  game.tiles[Math.floor(guest.y)][Math.floor(guest.x)-1] = '+';
  const restored = createGame({snapshot:game});
  restored.update(2.6);
  assert.equal(restored.players[1].id,3);
  assert.equal(restored.players[1].pickups.needle,1);
  assert.ok(restored.players[1].crates > 0);
  assert.equal(restored.players[0].crates,0);
  assert.equal(restored.players[1].kos,1);
  assert.equal(outcomeFor(restored,3),'win');
  assert.equal(outcomeFor(restored,0),'lose');
  assert.equal(outcomeFor(restored,1),null);
});

test('2v2 pairs the two seats on each side, credits enemy KOs, and scores for both teammates', () => {
  for (let roster = 0; roster < 8; roster++) {
    const seats=[0,...[1,2,3].filter(id=>roster & (1 << (id - 1)))];
    const game=createGame({mode:'teams',seats,seed:19});
    assert.deepEqual(game.players.map(p=>p.team),[0,0,1,1]);
    assert.deepEqual(game.players.filter(p=>!p.bot).map(p=>p.id),seats);
    assert.equal(game.timeLeft,120);
    assert.equal(game.countdown,3);
    const restored=createGame({snapshot:game});
    assert.deepEqual(restored.players,game.players);
  }
  const game=createGame({mode:'teams',seats:[0,1,2,3],countdown:0});
  const [p1,p2,p3,p4]=game.players;
  p1.trapped=1;
  Object.assign(p2,{x:p1.x,y:p1.y});
  game.update(.05);
  assert.equal(p1.trapped,0);
  assert.equal(p2.rescues,1);
  p3.trapped=1;
  Object.assign(p2,{x:p3.x,y:p3.y});
  game.update(.05);
  assert.equal(p3.alive,false);
  assert.equal(p2.kos,1);
  assert.equal(game.result,null,'the surviving teammate still competes');
  p4.alive=false;
  game.update(.05);
  assert.deepEqual(game.players.map(p=>outcomeFor(game,p.id)),['win','win','lose','lose']);
  const tied=createGame({mode:'teams',countdown:0});
  tied.timeLeft=.01;
  tied.update(.05);
  assert.deepEqual(tied.players.map(p=>outcomeFor(tied,p.id)),Array(4).fill('draw'));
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

test('a long final frame cannot eliminate a survivor after the round deadline', () => {
  const game = createGame({mode:'battle', seats:[0,1], seed:1, countdown:0});
  game.timeLeft = .008;
  game.players[0].trapped = .018;
  game.update(.030);
  assert.equal(game.players[0].alive,true);
  assert.ok(Math.abs(game.players[0].trapped - .010) < 1e-9);
  assert.deepEqual(game.result,{outcome:'draw',winner:null});
});
