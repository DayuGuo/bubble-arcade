'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const {fork} = require('node:child_process');
const {once} = require('node:events');
const path = require('node:path');
const {setTimeout: delay} = require('node:timers/promises');

async function openRoom(t, mode) {
  const child = fork(path.join(__dirname, '../server.cjs'), [], {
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
  const post = (url, data, seat) => fetch(url, {
    method:'POST', headers:{'Content-Type':'application/json', ...headers(seat)}, body:JSON.stringify(data),
  });
  const created = await post(rooms,{mode});
  assert.equal(created.status,201);
  const host = await created.json();
  const endpoint = rooms+'/'+host.code+'/';
  const cmd = (name, data={}, seat=host) => post(endpoint+name,data,seat);
  const state = async (seat=host) => (await (await fetch(endpoint+'seat',{headers:headers(seat)})).json()).state;
  async function connect(seat) {
    const controller = new AbortController();
    streams.set(seat.token,controller);
    const response = await fetch(endpoint+'stream',{headers:headers(seat),signal:controller.signal});
    assert.equal(response.status,200);
    void response.body.pipeTo(new WritableStream()).catch(() => {});
  }
  async function join() {
    const response = await post(endpoint+'join',{});
    assert.equal(response.status,201);
    return response.json();
  }
  async function until(predicate, timeout=2000) {
    const deadline = performance.now()+timeout;
    while (performance.now()<deadline) {
      const current = await state();
      if (predicate(current)) return current;
      await delay(40);
    }
    const last = await state();
    assert.fail('Timed out waiting for '+predicate+'; phase='+last.phase+
      ', reason='+last.reason+', countdown='+last.game?.countdown);
  }
  await connect(host);
  return {host, cmd, state, connect, join, until, disconnect:seat=>streams.get(seat.token).abort()};
}

test('mixed four-player rooms keep human credentials, readiness and bot configuration across rounds', async t => {
  const {host,cmd,state,join,connect,disconnect,until} = await openRoom(t,'four');
  const setBot = (botSeat,bot,seat) => cmd('configure',{botSeat,bot},seat);
  for (const data of [{bot:true},{botSeat:0,bot:true},{botSeat:4,bot:true},{botSeat:2,bot:1}]) {
    assert.equal((await cmd('configure',data)).status,400);
  }
  for (const i of [3,2,1,1]) assert.equal((await setBot(i,true)).status,200);
  for (const seat of (await state()).players.slice(1)) {
    assert.deepEqual(seat,{seat:seat.seat,occupied:true,connected:false,bot:true});
  }
  const checkRound = async bots => {
    assert.equal((await cmd('start')).status,200);
    const s = await state();
    assert.equal(s.direct,false);
    assert.deepEqual(s.game.players.filter(p=>p.bot).map(p=>p.id),bots);
    assert.equal((await setBot(3,false)).status,409);
    assert.equal((await cmd('join')).status,409);
    return s;
  };
  const backToLobby = async () => {
    assert.equal((await cmd('pause')).status,200);
    assert.equal((await cmd('lobby')).status,200);
  };
  const solo = await checkRound([1,2,3]);
  await until(s=>s.game.players.some(p=>p.bot && (p.x!==solo.game.players[p.id].x || p.y!==solo.game.players[p.id].y)),7000);
  await backToLobby();
  for (let n=0;n<2;n++) assert.equal((await setBot(2,false)).status,200);
  const first = await join();
  assert.equal(first.seat,2,'a vacant seat takes precedence over a lower numbered bot');
  assert.equal((await setBot(1,false,first)).status,403);
  assert.equal((await setBot(2,true)).status,409,'a reserved human cannot be displaced');
  assert.equal((await cmd('start')).status,409,'a human who has not connected is still required');
  await connect(first);
  await checkRound([1,3]);
  disconnect(first);
  const paused = await until(s=>s.phase==='paused');
  assert.equal(paused.reason,'disconnect');
  assert.equal(paused.players[2].occupied,true);
  assert.equal((await cmd('resume')).status,409);
  await connect(first);
  assert.deepEqual((await state(first)).game,paused.game);
  assert.equal((await cmd('resume',{},first)).status,200);
  await backToLobby();
  assert.equal((await cmd('configure',{mode:'versus'})).status,409,'P3 is human');
  const next = await join();
  assert.equal(next.seat,1,'full lobby gives the lowest numbered bot seat to a human');
  await connect(next);
  await checkRound([3]);
  await backToLobby();
  assert.equal((await cmd('leave',{},first)).status,200);
  assert.equal((await cmd('configure',{mode:'duo'})).status,200,'P4 bot can be removed by resize');
  assert.equal((await cmd('start')).status,200);
  const duo = await state();
  assert.deepEqual(duo.game.players.map(p=>p.bot),[false,false,true,true]);
  for (const s of [host,next]) await cmd('ready',{link:duo.link,rules:duo.rules,ready:true},s);
  await until(s=>s.direct);
});

test('a host can duel a bot, rematch and then let a human take its seat', async t => {
  const {cmd,state,join,until} = await openRoom(t,'versus');
  assert.equal((await cmd('configure',{botSeat:1,bot:true})).status,200);
  const lobby = await state();
  await cmd('ready',{link:lobby.link,ready:true});
  assert.equal((await cmd('start')).status,200);
  const go = await until(s=>s.game.countdown===0,5500);
  assert.equal(go.peerReady,false);
  assert.equal(go.direct,false);
  assert.deepEqual(go.game.players.map(p=>p.bot),[false,true]);
  await cmd('input',{epoch:1,turn:go.turn,seq:1,dx:0,dy:0,drop:true,dropTotal:1});
  const done = await until(s=>s.phase==='ended',12500);
  assert.equal((await cmd('start')).status,200);
  const rematch = await state();
  assert.equal(rematch.round,done.round+1);
  assert.equal(rematch.game.players[1].bot,true);
  assert.equal((await cmd('pause')).status,200);
  assert.equal((await cmd('lobby')).status,200);
  assert.equal((await cmd('configure',{mode:'duo'})).status,200);
  assert.equal((await cmd('start')).status,200);
  const mixedDuo = await state();
  assert.deepEqual(mixedDuo.game.players.map(p=>[p.team,p.bot]),[[0,false],[0,true],[1,true],[1,true]]);
  assert.equal(mixedDuo.direct,false);
  assert.equal((await cmd('pause')).status,200);
  assert.equal((await cmd('lobby')).status,200);
  const guest = await join();
  assert.equal(guest.seat,1);
  assert.equal(Boolean((await state()).players[1].bot),false);
});
