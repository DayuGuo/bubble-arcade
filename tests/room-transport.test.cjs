'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const {fork} = require('node:child_process');
const {once} = require('node:events');
const {setTimeout:delay} = require('node:timers/promises');
const {createGame} = require('../game.js');
const peer = require('../peer.js');

test('the room resumes a direct game exactly once from overlapping input journals', {timeout:15000}, async t => {
  const child = fork(path.join(__dirname,'../server.cjs'),[],{
    env:{...process.env,HOST:'127.0.0.1',PORT:'0',PUBLIC_URL:'https://example.test',LAN_URL:''},
    stdio:['ignore','ignore','inherit','ipc'],
  });
  t.after(()=>child.kill());
  const [{port}] = await Promise.race([
    once(child,'message'), once(child,'exit').then(()=>{throw Error('The local test server could not start');}),
  ]);
  const origin='http://127.0.0.1:'+port;
  const controllers=[];
  t.after(()=>controllers.forEach(c=>c.abort()));
  const post=(url,data,token)=>fetch(origin+url,{method:'POST',headers:{
    'Content-Type':'application/json', ...(token ? {Authorization:'Bearer '+token} : {}),
  },body:JSON.stringify(data)});
  const host=await (await post('/api/rooms',{mode:'duo'})).json();
  const endpoint='/api/rooms/'+host.code+'/';
  const guest=await (await post(endpoint+'join',{})).json();
  const cmd=(seat,action,data={})=>post(endpoint+action,data,seat.token);
  const seatState=async()=> (await (await fetch(origin+endpoint+'seat',{
    headers:{Authorization:'Bearer '+host.token},
  })).json()).state;
  async function connect(seat) {
    const controller=new AbortController();
    controllers.push(controller);
    const stream=await fetch(origin+endpoint+'stream',{signal:controller.signal,headers:{Authorization:'Bearer '+seat.token}});
    assert.equal(stream.status,200);
  }
  for(const seat of [host,guest]) await connect(seat);
  assert.equal(host.publicOrigin,'https://example.test');
  let state=await seatState();
  // A fast Start initially uses the VPS; a completed handshake moves this
  // same round onto the direct path even if it finishes after Start.
  assert.equal((await cmd(host,'start')).status,200);
  const playing=await seatState();
  assert.equal(playing.direct,false);
  const failLink={link:state.link,rules:peer.rulesVersion,ready:false,retry:true};
  await cmd(guest,'ready',failLink);
  await cmd(host,'ready',failLink);
  await cmd(guest,'ready',{...failLink,ready:true,retry:false});
  state=await seatState();
  assert.equal(state.linkRetrying,true);
  assert.equal(state.link,playing.link);
  assert.equal(state.peerReady,false);
  const retryDeadline=Date.now()+4000;
  while(state.link===playing.link && Date.now()<retryDeadline) {
    await delay(50);
    state=await seatState();
  }
  assert.equal(state.link,playing.link+1,'both clients receive a single new link generation');
  assert.equal(state.linkRetrying,false);
  assert.equal(state.turn,playing.turn);
  assert.equal(state.round,playing.round);
  assert(state.game.countdown<playing.game.countdown,'the server continues the same round during retry');
  await cmd(guest,'ready',failLink);
  assert.equal((await seatState()).linkRetrying,false,'stale close cannot restart the new handshake');
  await cmd(host,'ready',{link:state.link,ready:true});
  await cmd(guest,'ready',{link:state.link,rules:peer.rulesVersion,ready:true});
  assert.equal((await seatState()).peerReady,false,'a browser with older simulation rules stays on server authority');
  await cmd(host,'ready',{link:state.link,rules:peer.rulesVersion-1,ready:true});
  assert.equal((await seatState()).peerReady,false,'previous-release clients cannot replay different movement rules');
  for(const seat of [host,guest]) assert.equal((await cmd(seat,'ready',{link:state.link,rules:peer.rulesVersion,ready:true})).status,200);
  for(let i=0;i<20 && !(state=await seatState()).direct;i++) await delay(20);
  assert(state.direct);
  const {round,turn}=state;
  const restored=createGame({snapshot:state.game});
  const frame=peer.encode({dx:1,drop:true})+18*peer.encode({dy:-1});
  const frames=Array(99).fill(frame); // Includes the countdown, a bomb and live bots.
  for(const value of frames)peer.advance(restored,value);
  const packet=(first,list,final=false)=>({round,turn,first,frames:list,final});
  assert.equal((await cmd(guest,'checkpoint',packet(0,[frame]))).status,403);
  assert.equal((await cmd(host,'checkpoint',packet(1,[frame]))).status,400);
  assert.equal((await cmd(host,'checkpoint',packet(0,[324]))).status,400);
  // Don't let wall time run ahead of the journal watchdog while gathering it.
  for(let i=0;i<frames.length;i+=15) {
    const slice=frames.slice(0,Math.min(i+15,frames.length));
    await delay((slice.length-i)*1000/peer.hz);
    assert.equal((await cmd(host,'checkpoint',packet(0,slice))).status,200);
  }
  assert.equal((await cmd(host,'checkpoint',packet(12,frames.slice(12)))).status,200);
  assert.equal((await cmd(guest,'pause')).status,200);
  assert.equal((await cmd(guest,'checkpoint',packet(0,frames,true))).status,200);
  assert.equal((await cmd(host,'checkpoint',packet(0,frames,true))).status,200);
  const paused=await seatState();
  assert.equal(paused.phase,'paused');
  assert.equal(paused.direct,false);
  assert.equal(paused.frame,frames.length);
  assert.deepEqual(paused.game,JSON.parse(JSON.stringify(peer.snapshot(restored))));
  assert.equal((await cmd(guest,'emote',{id:'wave'})).status,200);
  assert.equal((await cmd(guest,'emote',{id:'wave'})).status,429);
  assert.equal((await cmd(host,'emote',{id:'unknown'})).status,400);
  assert.equal((await cmd(host,'resume')).status,200);
  const resumed=await seatState();
  assert.equal(resumed.round,round);
  assert(resumed.direct);
  assert.notEqual(resumed.turn,turn);
  // An acknowledged HTTP retry from the previous segment must be harmless.
  await cmd(host,'checkpoint',packet(0,frames,true));
  assert.equal((await seatState()).frame,0);
  await cmd(guest,'ready',{...failLink,link:resumed.link});
  const handingOff=await seatState();
  assert(handingOff.direct && handingOff.handingOff,'a live channel failure waits for the input journal');
  assert.equal(handingOff.turn,resumed.turn);
  assert.equal(handingOff.link,resumed.link);

  // On refresh the new host tab has only the server snapshot. Its empty
  // final journal can arrive before the guest finishes uploading live steps.
  const guestGame=createGame({snapshot:resumed.game});
  peer.advance(guestGame,frame);
  await connect(host);
  const refreshPacket={round,turn:resumed.turn,first:0,final:true};
  assert.equal((await cmd(host,'checkpoint',{...refreshPacket,frames:[]})).status,200);
  assert.equal((await seatState()).handingOff,true);
  assert.equal((await cmd(guest,'checkpoint',{...refreshPacket,frames:[frame]})).status,200);
  const deadline=performance.now()+3000;
  let recovered;
  do {
    recovered=await seatState();
    if (!recovered.direct) break;
    await delay(40);
  } while (performance.now()<deadline);
  assert.equal(recovered.phase,'paused');
  assert.equal(recovered.reason,'disconnect');
  assert.equal(recovered.frame,1);
  assert.deepEqual(recovered.game,JSON.parse(JSON.stringify(peer.snapshot(guestGame))));
});
