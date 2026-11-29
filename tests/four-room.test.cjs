'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {fork} = require('node:child_process');
const {once} = require('node:events');
const path = require('node:path');
const {setTimeout:delay} = require('node:timers/promises');

test('four seats can play, reconnect, rematch and reuse vacancies without changing identities', {timeout:25000}, async t => {
  const child = fork(path.join(__dirname,'../server.cjs'), [], {
    env:{...process.env, HOST:'127.0.0.1', PORT:'0'}, stdio:['ignore','ignore','inherit','ipc'],
  });
  const streams = new Map();
  t.after(() => {
    for (const controller of streams.values()) controller.abort();
    child.kill();
  });
  const [{port}] = await Promise.race([
    once(child,'message'), once(child,'exit').then(() => { throw Error('Local server failed to start'); }),
  ]);
  const rooms = 'http://127.0.0.1:' + port + '/api/rooms';
  const headers = seat => seat ? {Authorization:'Bearer '+seat.token} : {};
  const post = (url,data,seat) => fetch(url,{
    method:'POST', headers:{'Content-Type':'application/json',...headers(seat)}, body:JSON.stringify(data),
  });
  const created = await post(rooms,{mode:'four'});
  assert.equal(created.status,201);
  const host = await created.json();
  const endpoint = rooms+'/'+host.code+'/';
  const cmd = (seat,action,data={}) => post(endpoint+action,data,seat);
  const getSeat = seat => fetch(endpoint+'seat',{headers:headers(seat)});
  const state = async () => (await (await getSeat(host)).json()).state;
  async function until(predicate,timeout=2000) {
    const deadline = performance.now()+timeout;
    while (performance.now()<deadline) {
      const frame = await state();
      if (predicate(frame)) return frame;
      await delay(40);
    }
    assert.fail('Timed out waiting for room state: '+predicate);
  }
  async function connect(seat) {
    const controller = new AbortController();
    streams.set(seat.token,controller);
    // Exercise both encodings in the same room, including the reconnect.
    const compressed = seat.seat !== 1;
    const response = await fetch(endpoint+'stream',{
      signal:controller.signal, headers:{...headers(seat),'X-Bubble-State':'delta-v1',
        'Accept-Encoding':compressed ? 'gzip' : 'gzip;q=0, identity'},
    });
    assert.equal(response.status,200);
    assert.equal(response.headers.get('content-encoding'),compressed ? 'gzip' : null);
    assert.equal(response.headers.get('vary'),'Accept-Encoding');
    const reader = response.body.getReader();
    let welcome = '';
    while (!welcome.includes('\n\n')) {
      const {done,value} = await reader.read();
      assert.equal(done,false);
      welcome += Buffer.from(value).toString();
    }
    reader.releaseLock();
    assert.match(welcome,/^event: welcome\n/);
    return JSON.parse(welcome.split('\n')[1].slice(6)).epoch;
  }
  assert.deepEqual(host.state.players.map(p=>p.occupied),[true,false,false,false]);
  const epoch0 = await connect(host);
  assert.equal((await cmd(host,'start')).status,409);
  const joins = await Promise.all(Array.from({length:4},()=>cmd(null,'join')));
  assert.deepEqual(joins.map(r=>r.status).sort(),[201,201,201,409]);
  const guests = await Promise.all(joins.filter(r=>r.ok).map(r=>r.json()));
  const seats = [host,...guests.sort((a,b)=>a.seat-b.seat)];
  assert.deepEqual(seats.map(s=>s.seat),[0,1,2,3]);
  assert.equal(new Set(seats.map(s=>s.token)).size,4);
  assert.equal((await cmd(seats[2],'configure',{mode:'versus'})).status,403);
  assert.equal((await cmd(host,'configure',{mode:'versus'})).status,409);
  assert.equal((await cmd(seats[3],'start')).status,403);
  assert.equal((await cmd(host,'start')).status,409);
  const epochs = [epoch0,...await Promise.all(seats.slice(1).map(connect))];
  const {link} = await state();
  for (const seat of seats) assert.equal((await cmd(seat,'ready',{link,ready:true})).status,200);
  assert.equal((await cmd(host,'start')).status,200);
  assert.equal((await cmd(null,'join')).status,409);
  const go = await until(s=>s.game.countdown===0,5000);
  assert.equal(go.peerReady,false);
  assert.equal(go.direct,false);
  assert.deepEqual(go.game.players.map(p=>p.bot),[false,false,false,false]);
  // Unplug P4. The other three retain both their seat and the frozen game.
  streams.get(seats[3].token).abort();
  const paused = await until(s=>s.phase==='paused' && !s.players[3].connected);
  assert.equal(paused.reason,'disconnect');
  assert(paused.players.every(p=>p.occupied));
  assert.equal((await cmd(seats[1],'resume')).status,409);
  assert.equal((await cmd(seats[3],'lobby')).status,403);
  assert.equal((await (await getSeat(seats[3])).json()).seat,3);
  const oldEpoch = epochs[3];
  epochs[3] = await connect(seats[3]);
  assert(epochs[3]>oldEpoch);
  assert.deepEqual((await state()).game,paused.game);
  assert.equal((await cmd(seats[2],'resume')).status,200);
  const resumed = await state();
  assert.equal(resumed.round,go.round);
  const drop = {turn:resumed.turn,seq:1,dx:0,dy:0,drop:true,dropTotal:1};
  const inputs = await Promise.all(seats.map((s,i)=>cmd(s,'input',{...drop,epoch:i===3 ? oldEpoch : epochs[i]})));
  assert(inputs.every(r=>r.ok));
  const three = await until(s=>s.game.bombs.length>=3);
  assert.deepEqual(three.game.bombs.map(b=>b.owner).sort(),[0,1,2]);
  assert.equal((await cmd(seats[3],'input',{...drop,epoch:epochs[3]})).status,200);
  const four = await until(s=>s.game.bombs.length===4);
  assert.deepEqual(four.game.bombs.map(b=>b.owner).sort(),[0,1,2,3]);
  await until(s=>s.phase==='ended',9500);
  assert.equal((await cmd(host,'start')).status,200);
  assert.equal((await state()).round,go.round+1);
  assert.equal((await cmd(seats[2],'leave')).status,200);
  const lobby = await state();
  assert.equal(lobby.phase,'lobby');
  assert.deepEqual(lobby.players.map(p=>p.connected),[true,true,false,true]);
  assert.equal((await getSeat(seats[2])).status,401);
  const replacement = await (await cmd(null,'join')).json();
  assert.equal(replacement.seat,2);
  assert.notEqual(replacement.token,seats[2].token);
  assert.equal((await cmd(replacement,'leave')).status,200);
  assert.equal((await cmd(host,'configure',{mode:'duo'})).status,409);
  assert.equal((await cmd(seats[3],'leave')).status,200);
  assert.equal((await cmd(host,'configure',{mode:'duo'})).status,200);
  assert.equal((await state()).players.length,2);
  assert.equal((await cmd(null,'join')).status,409);
  assert.equal((await cmd(host,'configure',{mode:'four'})).status,200);
  assert.deepEqual((await state()).players.map(p=>p.connected),[true,true,false,false]);
  assert.equal((await cmd(host,'leave')).status,200);
  assert.equal((await getSeat(seats[1])).status,404);
});
