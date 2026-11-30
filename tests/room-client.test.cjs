'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const peer = require('../peer.js');
const game = require('../game.js');
const script = fs.readFileSync(path.join(__dirname, '../net.js'), 'utf8');
const storageKey = 'bubble-arcade-room-v1';

function browserRoom(state, leave, rtc = {}) {
  const seat = {code:state.code, token:'host-seat', seat:0};
  const saved = new Map([[storageKey, JSON.stringify(seat)]]);
  const commands = [];
  let events;
  const timers = new Map();
  const window = {BubblePeer:peer, BubbleGame:game, addEventListener() {}, ...rtc.window};
  const fetch = async (url, options) => {
    const action = url.split('/').pop();
    if (action === 'seat') return Response.json({...seat, state, ...rtc.invites});
    if (action === 'invite' && rtc.refreshInvites) return Response.json(rtc.refreshInvites());
    if (action === 'stream') {
      const body = new ReadableStream({start(controller) { events = controller; }});
      options.signal.addEventListener('abort', () => events.close(), {once:true});
      return new Response(body);
    }
    commands.push({action, data:JSON.parse(options.body)});
    if (action === 'ready' && rtc.ready) return rtc.ready();
    if (action === 'leave' && leave) return leave();
    return Response.json({ok:true});
  };
  vm.runInNewContext(script, {window, location:new URL(rtc.origin || 'https://rooms.example/'), document:{addEventListener() {}},
    URL, URLSearchParams, AbortController, performance:rtc.performance || performance, TextDecoder, fetch,
    sessionStorage:{getItem:k=>saved.get(k), setItem:(k,v)=>saved.set(k,v), removeItem:k=>saved.delete(k)},
    setTimeout() {}, clearTimeout() {},
    setInterval(fn, ms) { timers.set(ms,fn); return ms; }, clearInterval(ms) { timers.delete(ms); },
  });
  async function event(name, data) {
    events.enqueue(new TextEncoder().encode('event: '+name+'\ndata: '+JSON.stringify(data)+'\n\n'));
    await new Promise(resolve=>setImmediate(resolve));
  }
  return {net:window.BubbleNet, event, commands, saved, timers};
}

test('LAN entry targets the supplied host and carries only a valid room code', () => {
  const {net}=browserRoom({},null);
  assert.equal(net.localLobby,false);
  assert.equal(net.lanInvitation('192.168.0.25').href,'http://192.168.0.25:4173/');
  assert.equal(net.lanInvitation('My-Mac.local/?room=VT4W64').href,'http://my-mac.local:4173/?room=VT4W64');
  assert.equal(net.lanInvitation('My-Mac.local:80').href,'http://my-mac.local/');
  assert.equal(net.lanInvitation('http://192.168.0.25/').href,'http://192.168.0.25/');
  assert.equal(net.lanInvitation('10.19.36.180:4173/?room=vt4w64').href,'http://10.19.36.180:4173/?room=VT4W64');
  assert.equal(net.lanInvitation(' https://My-Mac.local:4242/index.html?token=unused#fragment ').href,'https://my-mac.local:4242/');
  assert.equal(net.lanInvitation('http://[fd00::2]:4173').host,'[fd00::2]:4173');
  assert.equal(net.lanInvitation('http://203.0.113.41:54212/?room=VT4W64').href,'http://203.0.113.41:54212/?room=VT4W64');
  for (const value of ['VT4W64','file:///etc', 'javascript:alert(1)', 'https://example.org/', '//10.0.0.2',
    'http://localhost:4173/', '127.0.0.2:4173', '224.0.0.1:4173', 'http://guest@host.local', 'http://host.local/admin',
    'http://host.local/?room=', 'http://host.local/?room=123', 'http://host.local/?room=ABC234&room=ABC234']) {
    assert.throws(()=>net.lanInvitation(value));
  }
  for (const origin of ['http://127.0.0.1:4173','http://192.168.0.1:5000','http://garden.local']) {
    assert.equal(browserRoom({},null,{origin}).net.localLobby,true);
  }
  assert.equal(browserRoom({},null,{origin:'file:///game.html'}).net.localLobby,false);
});

test('room input polling runs during gameplay and stops while idle or paused', async () => {
  const state={code:'ABC234',phase:'lobby',players:[],turn:1,revision:1};
  const {net,event,timers}=browserRoom(state,null);
  await net.reconnect();
  assert.equal(timers.has(40),false);
  await event('welcome',{epoch:1});
  for (const [i,phase] of ['playing','paused','playing','ended','lobby'].entries()) {
    await event('state',{...state,phase,turn:i+2,revision:i+2});
    assert.equal(timers.has(40),phase==='playing',phase);
  }
  await net.leave();
});

test('a fast turn and drop leave together, with further input coalesced to the latest direction', async () => {
  let now=100;
  const state={code:'ABC234',phase:'playing',players:[],turn:1,revision:1};
  const {net,event,commands,timers}=browserRoom(state,null,{performance:{now:()=>now}});
  const inputs=()=>commands.filter(command=>command.action==='input').map(command=>command.data);
  await net.reconnect();
  await event('welcome',{epoch:2});
  net.setInput({dx:1});
  now+=4;
  net.setInput({dy:1,drop:true});
  assert.deepEqual(inputs().map(p=>[p.dx,p.dy,p.dropTotal]),[[1,0,0],[0,1,1]]);

  // Releasing both controls must eventually send a neutral state. Repeated
  // animation-frame polls should not duplicate the one-shot action.
  net.setInput({dx:-1});
  net.setInput({});
  assert.equal(inputs().length,2);
  now+=36;
  await timers.get(40)();
  await timers.get(40)();
  assert.deepEqual(inputs().map(p=>[p.seq,p.dx,p.dy,p.drop,p.dropTotal]),
    [[1,1,0,false,0],[2,0,1,true,1],[3,0,0,false,1]]);
  await net.leave();
});

test('only the localhost lobby uses advertised invite choices and can refresh after a Wi-Fi change', async () => {
  const state={code:'ABC234',phase:'lobby',players:[],turn:0};
  const wifi='http://192.168.1.30:4173', wired='http://10.0.2.6:4173', next='http://192.168.1.44:4173';
  const invites={lanOrigins:[wifi,wired],lanOrigin:wifi,publicOrigin:'https://game.example'};
  const url=origin=>origin+'/?room='+state.code;
  for (const [origin,expected] of [['http://localhost:4173',[wifi,wired]],['http://garden.local:4173',['http://garden.local:4173']],
    ['https://rooms.example',['https://game.example']]]) {
    let refreshes=0;
    const {net}=browserRoom(state,null,{origin, invites,refreshInvites(){refreshes++;return {lanOrigins:[next]};}});
    await net.reconnect();
    assert.equal(net.session.inviteUrl,url(expected[0]));
    assert.deepEqual([...net.session.inviteUrls],expected.map(url));
    await net.refreshInvites();
    assert.equal(refreshes,origin.includes('localhost') ? 1 : 0);
    assert.equal(net.session.inviteUrl,url(refreshes ? next : expected[0]));
    await net.leave();
  }
});

test('a ready lobby keeps its server route and a failed handshake restarts with both seats', async () => {
  const state = {code:'ABC234', phase:'lobby', players:[{connected:true},{connected:true}],
    turn:0, revision:2, link:3, rules:peer.rulesVersion, peerReady:false};
  const attempts = [];
  let reports=0;
  const client = browserRoom(state, null, {
    window:{RTCPeerConnection:function(){}, BubblePeer:{...peer,connect(callbacks) {
      attempts.push(callbacks);
      return {send(){return true;},close:callbacks.closed};
    }}},
    ready(){
      if (!reports++) throw new TypeError('offline');
      return Response.json({ok:true});
    },
  });
  const {net,event,commands,timers} = client;
  await net.reconnect();
  await event('welcome',{epoch:1});
  await event('state',state);
  assert.equal(net.transport.peerStatus,'connecting');
  attempts[0].opened();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(reports,1);
  await timers.get(1500)();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(reports,2,'a lost first ready is resent');
  await event('state',{...state,revision:3,peerReady:true});
  assert.equal(net.transport.peerStatus,'ready');
  assert.equal(net.transport.kind,'server');
  attempts[0].closed();
  assert.equal(net.transport.peerStatus,'retrying');
  assert.equal(commands.at(-1).data.retry,true);
  await event('state',{...state,revision:4,linkRetrying:true});
  assert.equal(attempts.length,1);
  await event('state',{...state,revision:5,link:4});
  assert.equal(attempts.length,2);
  assert.equal(net.transport.peerStatus,'connecting');
  attempts[0].closed();
  assert.equal(net.transport.peerStatus,'connecting','old callbacks are ignored');
  await net.leave();
});

test('a browser waking from a long timer gap probes before replacing its LAN channel', async () => {
  const state = {code:'ABC234', phase:'lobby', players:[{connected:true},{connected:true}],
    turn:0, revision:2, link:3, rules:peer.rulesVersion};
  let now=10, channel, closes=0;
  const probes=[];
  const {net,event,timers} = browserRoom(state, null, {
    performance:{now:()=>now}, window:{RTCPeerConnection:function(){}, BubblePeer:{...peer,connect(callbacks) {
      channel=callbacks;
      return {send(msg){probes.push(msg);return true;},close(){closes++;callbacks.closed();}};
    }}},
  });
  await net.reconnect();
  await event('welcome',{epoch:1});
  await event('state',state);
  channel.opened();
  channel.received({type:'pong',at:probes.at(-1).at});
  now+=20000;
  await timers.get(1500)();
  assert.equal(closes,0);
  assert.equal(probes.at(-1).at,now);
  channel.received({type:'pong',at:now});
  for (let i=0;i<4;i++) {
    now+=1500;
    await timers.get(1500)();
  }
  assert.equal(closes,1,'repeated unanswered probes still trigger recovery');
  await net.leave();
});

test('a failed leave preserves the seat for retry after a network interruption', async () => {
  let calls = 0;
  const {net, event, saved} = browserRoom({code:'ABC234', phase:'lobby', players:[], turn:0}, () => {
    if (!calls++) throw new TypeError('temporarily offline');
    return Response.json({ok:true});
  });
  assert(await net.reconnect());
  await event('welcome', {epoch:2});
  await assert.rejects(net.leave());
  assert.equal(net.session?.code, 'ABC234');
  assert(saved.has(storageKey));
  await net.leave();
  assert.equal(net.session, null);
  assert(!saved.has(storageKey));
});

test('leaving an already expired seat clears its saved credentials', async () => {
  for (const status of [401,404]) {
    const {net, saved} = browserRoom({code:'ABC234', phase:'lobby', players:[], turn:0},
      () => Response.json({error:'座位已失效'}, {status}));
    await net.reconnect();
    await net.leave();
    assert.equal(net.session, null);
    assert(!saved.has(storageKey));
  }
});

test('a reloaded host leaves the final journal to browsers that ran the direct turn', async () => {
  const state = {code:'ABC234', phase:'playing', players:[{connected:true},{connected:true}], revision:4,
    round:1, turn:1, frame:24, direct:true, handingOff:false, rules:peer.rulesVersion, link:3, sounds:[], soundId:0,
    game:peer.snapshot(game.createGame({mode:'versus', countdown:0, seed:7}))};
  const {net, event, commands} = browserRoom(state);
  assert(await net.reconnect());
  await event('welcome', {epoch:3});
  await event('state', {...state, revision:5, link:4, handingOff:true});
  assert.equal(net.state.handingOff, true);
  assert.equal(commands.some(c=>c.action==='checkpoint'), false);
  await net.leave();
});

test('a bot host retries the saved inputs on reload if the unload request was lost', async () => {
  const {net, saved, commands} = browserRoom({code:'ABC234', phase:'paused', players:[], turn:3});
  const seat = JSON.parse(saved.get(storageKey));
  const journal = {round:1, turn:2, first:30, frames:[76,85], final:true};
  saved.set(storageKey, JSON.stringify({...seat,journal}));
  assert(await net.reconnect());
  assert.deepEqual(commands.filter(c => c.action==='checkpoint'), [{action:'checkpoint',data:journal}]);
  assert.equal(JSON.parse(saved.get(storageKey)).journal, undefined);
  await net.leave();
});
