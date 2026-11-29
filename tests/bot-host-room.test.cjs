'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const {fork} = require('node:child_process');
const {once} = require('node:events');
const {setTimeout:delay} = require('node:timers/promises');
const {createGame} = require('../game.js');
const peer = require('../peer.js');

const capability = {botReplay:peer.rulesVersion};
const snapshot = game => JSON.parse(JSON.stringify(peer.snapshot(game)));

async function roomFactory(t) {
  const child = fork(path.join(__dirname,'../server.cjs'),[],{
    env:{...process.env,HOST:'127.0.0.1',PORT:'0',PUBLIC_URL:'',LAN_URL:''},
    stdio:['ignore','ignore','inherit','ipc'],
  });
  const streams = [];
  t.after(() => {
    for (const stream of streams) stream.abort();
    child.kill();
  });
  const [{port}] = await Promise.race([
    once(child,'message'), once(child,'exit').then(() => { throw Error('Test server exited before listening'); }),
  ]);
  const rooms = 'http://127.0.0.1:'+port+'/api/rooms';
  const headers = seat => seat ? {Authorization:'Bearer '+seat.token} : {};
  async function post(url, seat, data, status) {
    const response = await fetch(url,{method:'POST',headers:{...headers(seat),'Content-Type':'application/json'},
      body:JSON.stringify(data)});
    const result = await response.json();
    assert.equal(response.status,status,JSON.stringify(result));
    return result;
  }
  return async function createRoom() {
    const host = await post(rooms,null,{mode:'four',map:'sakura'},201);
    const endpoint = rooms+'/'+host.code+'/';
    const seat = () => fetch(endpoint+'seat',{headers:headers(host)});
    const state = async () => (await (await seat()).json()).state;
    const command = (name, data={}, status=200) => post(endpoint+name,host,data,status);
    async function connect(player=host) {
      const controller = new AbortController();
      streams.push(controller);
      const stream = await fetch(endpoint+'stream',{headers:headers(player),signal:controller.signal});
      assert.equal(stream.status,200);
      const reader = stream.body.getReader();
      let welcome = '';
      while (!welcome.includes('\n\n')) {
        const {done,value} = await reader.read();
        assert.equal(done,false);
        welcome += Buffer.from(value).toString();
      }
      reader.releaseLock();
      stream.body.pipeTo(new WritableStream()).catch(() => {});
      assert.match(welcome,/^event: welcome\n/);
      return JSON.parse(welcome.split('\n')[1].slice(6)).epoch;
    }
    const epoch = await connect();
    for (const botSeat of [1,2,3]) await command('configure',{botSeat,bot:true});
    return {host,epoch,seat,state,command,connect,join:() => post(endpoint+'join',null,{},201)};
  };
}

test('bot rooms keep server simulation when the host omits or mismatches the replay rules', async t => {
  const createRoom = await roomFactory(t);
  const room = await createRoom();
  for (const capabilities of [{},{botReplay:'older-rules'}]) {
    await room.command('start',capabilities);
    const playing = await room.state();
    assert.equal(playing.phase,'playing');
    assert.equal(playing.botHost,false);
    assert.equal(playing.direct,false);
    await room.command('pause');
    await room.command('lobby');
  }
});

test('one human and three bots can replay, pause and recover independently of a second room',
  {timeout:20000}, async t => {
    const createRoom = await roomFactory(t);
    const mixed = await createRoom();
    const guest = await mixed.join();
    await mixed.command('start',capability,409);
    await mixed.connect(guest);
    await mixed.command('start',capability);
    const otherStart = await mixed.state();
    assert.equal(otherStart.botHost,false);
    assert.equal(otherStart.direct,false);
    assert.deepEqual(otherStart.game.players.map(p => p.bot),[false,false,true,true]);

    const room = await createRoom();
    await room.command('start',capability);
    const start = await room.state();
    assert.equal(start.phase,'playing');
    assert.equal(start.botHost,true);
    assert.equal(start.direct,false);
    assert.deepEqual(start.game.players.map(p => p.bot),[false,true,true,true]);
    const game = createGame({snapshot:start.game});
    const checkpoint = (segment,first,frames,final=false) => room.command('checkpoint',{
      round:segment.round, turn:segment.turn, first, frames, final,
    });
    const frames = Array.from({length:105},(_,i) =>
      peer.encode({dx:i>=90 ? 1 : 0,drop:i===93}) + 18*peer.neutral);
    for (let first=0; first<frames.length; first+=15) {
      const batch = frames.slice(first,first+15);
      await delay(batch.length*1000/peer.hz);
      await checkpoint(start,first,batch);
      for (const frame of batch) peer.advance(game,frame);
    }
    assert(game.players[0].x > start.game.players[0].x);
    assert.equal(game.bombs.filter(b => b.owner===0).length,1);
    await room.command('pause');
    assert.equal((await room.state()).handingOff,true);
    // The last acknowledged batch may be retried by the host during handoff.
    await checkpoint(start,90,frames.slice(90),true);
    const paused = await room.state();
    assert.equal(paused.phase,'paused');
    assert.equal(paused.reason,'manual');
    assert.equal(paused.botHost,false);
    assert.equal(paused.frame,frames.length);
    assert.deepEqual(paused.game,snapshot(game));

    await room.command('resume',capability);
    const resumed = await room.state();
    assert.equal(resumed.botHost,true);
    assert.equal(resumed.round,start.round);
    assert.notEqual(resumed.turn,start.turn);
    assert.equal(resumed.frame,0);
    assert.deepEqual(resumed.game,paused.game);
    const next = [peer.neutral + 18*peer.neutral];
    await checkpoint(resumed,0,next);
    peer.advance(game,next[0]);
    await room.connect(); // The refreshed tab no longer has the original host's journal.
    const deadline = performance.now()+4000;
    let restored;
    do {
      restored = await (await room.seat()).json();
      if (restored.state.phase==='paused') break;
      await delay(50);
    } while (performance.now()<deadline);
    assert.equal(restored.code,room.host.code);
    assert.equal(restored.seat,0);
    assert.equal(restored.token,room.host.token);
    assert.equal(restored.state.phase,'paused');
    assert.equal(restored.state.reason,'disconnect');
    assert.equal(restored.state.botHost,false);
    assert.equal(restored.state.frame,next.length);
    assert.deepEqual(restored.state.game,snapshot(game));

    await room.command('resume');
    assert.equal((await room.state()).botHost,false);
    await room.command('leave');
    assert.equal((await room.seat()).status,404);
    const other = await mixed.state();
    assert.equal(other.phase,'playing');
    assert.equal(other.round,otherStart.round);
    assert(other.game.stats.elapsed > otherStart.game.stats.elapsed);
  });

test('a connected host that stops uploading progress falls back to live server movement',
  {timeout:18000}, async t => {
    const createRoom = await roomFactory(t);
    const room = await createRoom();
    await room.command('start',capability);
    const start = await room.state();
    assert.equal(start.botHost,true);
    const frames = Array.from({length:105},(_,i) => peer.encode({dx:i>=90 ? 1 : 0}) + 18*peer.neutral);
    for (let first=0; first<frames.length; first+=15) {
      const batch = frames.slice(first,first+15);
      await delay(batch.length*1000/peer.hz);
      await room.command('checkpoint',{round:start.round,turn:start.turn,first,frames:batch});
    }
    const confirmed = await room.state();
    const x = confirmed.game.players[0].x;
    assert.equal(confirmed.frame,frames.length);
    assert(x > start.game.players[0].x);

    // Keep reading the event stream, but send no checkpoint or final acknowledgment.
    const deadline = performance.now()+8000;
    let takeover;
    do {
      takeover = await room.state();
      if (!takeover.botHost) break;
      await delay(50);
    } while (performance.now()<deadline);
    assert.equal(takeover.botHost,false);
    assert.equal(takeover.phase,'playing');
    assert.equal(takeover.round,start.round);
    assert.equal(takeover.players[0].connected,true);
    assert.equal(takeover.frame,confirmed.frame);
    assert.equal(takeover.game.players[0].x,x);

    await room.command('input',{epoch:room.epoch,turn:takeover.turn,seq:1,dx:-1,dy:0,drop:false});
    const moveDeadline = performance.now()+2000;
    let live;
    do {
      await delay(50);
      live = await room.state();
    } while (live.game.players[0].x>=x && performance.now()<moveDeadline);
    assert(live.game.players[0].x < x);
    assert(live.game.stats.elapsed > confirmed.game.stats.elapsed);
  });
