// Opt-in, real-time transport check: node --test tests/concurrent-rooms.cjs
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {once} = require('node:events');
const {fork} = require('node:child_process');
const path = require('node:path');
const {setTimeout: delay} = require('node:timers/promises');
const {apply} = require('../sync.js');
const {itemTypes} = require('../game.js');

async function post(url, data, seat) {
  const response = await fetch(url, {
    method: 'POST',
    headers: {'Content-Type':'application/json', ...(seat && {Authorization:'Bearer ' + seat.token})},
    body: JSON.stringify(data),
  });
  assert.ok(response.ok, url + ' returned ' + response.status);
  return response.json();
}

async function watch(client, stream, code, map) {
  let buffer = '', state;
  const decoder = new TextDecoder();
  for await (const chunk of stream.body) {
    buffer += decoder.decode(chunk, {stream: true});
    let end;
    while ((end = buffer.indexOf('\n\n')) >= 0) {
      const [event, body] = buffer.slice(0, end).split('\n');
      buffer = buffer.slice(end + 2);
      if (event !== 'event: state' && event !== 'event: patch') continue;
      const data = JSON.parse(body.slice(6));
      state = event === 'event: state' ? data : apply(state, data);
      assert.equal(state.code, code);
      assert.equal(state.map, map);
      if (!state.game) continue;
      assert.equal(state.game.players.filter(p => !p.bot).length, 4);
      client.updates++;
      client.state = state;
      for (const time of [60, 70]) {
        if (client.waves[time]) continue;
        const wave = [...state.game.bombs, ...state.game.items]
          .filter(cell => cell.landedAt === time)
          .map(cell => [cell.x, cell.y, cell.type || 'bomb']);
        if (!wave.length) continue;
        assert.ok(wave.length === 3 || wave.length === 4);
        assert.ok(wave.some(([, , type]) => type === 'bomb'));
        assert.ok(wave.some(([, , type]) => itemTypes.includes(type)));
        client.waves[time] = wave;
      }
      if (client.waves[70]) return;
    }
  }
  throw new Error('Game stream closed before the second drop');
}

async function openRoom(base, map, signal) {
  const host = await post(base, {mode: 'four', map});
  const url = base + '/' + host.code + '/';
  const guests = await Promise.all(Array.from({length: 3}, () => post(url + 'join', {})));
  const clients = await Promise.all([host, ...guests].map(async seat => {
    const stream = await fetch(url + 'stream', {
      headers: {Authorization: 'Bearer ' + seat.token, 'X-Bubble-State': 'delta-v1'}, signal,
    });
    assert.equal(stream.status, 200);
    const client = {seat: seat.seat, updates: 0, waves: {}, state: null};
    client.finished = watch(client, stream, host.code, map);
    // Attach an immediate handler in case a stream fails before both rooms start.
    client.finished.catch(() => {});
    return client;
  }));
  return {code: host.code, map, clients, command: action => post(url + action, {}, host)};
}

test('two live four-player rooms isolate the simulation clock and synchronize the first two drop waves', {timeout: 95_000}, async t => {
  const child = fork(path.resolve(__dirname, '../server.cjs'), [], {
    env: {...process.env, HOST: '127.0.0.1', PORT: '0'}, stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
  });
  const controller = new AbortController();
  t.after(() => { controller.abort(); child.kill(); });
  const [{port}] = await Promise.race([once(child, 'message'), once(child, 'exit').then(() => {
    throw Error('Server exited before accepting rooms');
  })]);
  const rooms = await Promise.all(['sakura', 'harbor'].map(map =>
    openRoom('http://127.0.0.1:' + port + '/api/rooms', map, controller.signal)));
  assert.notEqual(rooms[0].code, rooms[1].code);
  await Promise.all(rooms.map(room => room.command('start')));
  await delay(6000);
  const [a, b] = rooms.map(room => room.clients[0]);
  const before = b.state.game.stats.elapsed;
  await rooms[0].command('pause');
  await delay(250);
  const frozen = a.state.game.stats.elapsed;
  assert.equal(a.state.phase, 'paused');
  await delay(800);
  assert.equal(a.state.game.stats.elapsed, frozen);
  assert.equal(b.state.phase, 'playing');
  assert.ok(b.state.game.stats.elapsed - before > 0.6);
  await rooms[0].command('resume');
  await Promise.all(rooms.flatMap(room => room.clients.map(c => c.finished)));
  for (const room of rooms) {
    const first = room.clients[0];
    for (const client of room.clients) assert.deepEqual(client.waves, first.waves);
    t.diagnostic(JSON.stringify({map: room.map, seatUpdates: room.clients.map(c => c.updates), waves: first.waves}));
  }
});
