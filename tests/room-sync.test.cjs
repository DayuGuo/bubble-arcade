'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {createGame} = require('../game.js');
const sync = require('../sync.js');
const {broadcast, heartbeat, resumeStream, sendSignal, publicState, peerEligible, peerReady} = require('../room-stream.cjs');

test('direct team replay requires online human P1 and P2 and no additional human seats', () => {
  const connected=()=>({stream:{},ready:true});
  const room={mode:'teams',seats:[connected(),connected(),null,null],botSeats:new Set()};
  assert.equal(peerReady(room),true,'vacant slots become bots during the round');
  room.botSeats.add(2); room.botSeats.add(3);
  assert.equal(peerReady(room),true,'explicit bots produce the same two-input journal');
  const partner=room.seats[1];
  room.seats[1]=null; room.botSeats.add(1);
  assert.equal(peerEligible(room),false,'AI cannot act as the second peer');
  room.seats[1]=partner; room.botSeats.clear();
  for (const seat of [2,3]) {
    room.seats[seat]={stream:null};
    assert.equal(peerEligible(room),false,'a third human owns the seat even while reconnecting');
    room.seats[seat]=null;
  }
  assert.equal(peerEligible({...room,lanHosted:true}),false);
  assert.equal(peerEligible({...room,lanMode:true}),false);
  assert.equal(peerEligible({...room,mode:'four'}),false);
  partner.ready=false;
  assert.equal(peerEligible(room),true);
  assert.equal(peerReady(room),false);
});

function makeSeat(compact) {
  const packets = [];
  const stream = {write(packet) { packets.push(packet); return !this.slow; }};
  return {compact, packets, stream, sentRevision:-1, blockedSince:0};
}

function makeRoom() {
  return {code:'ABC234', phase:'playing', round:1, turn:1, link:1, revision:0,
    map:'sakura', mode:'duo', direct:false, frame:0, sounds:[], soundId:0,
    seats:[makeSeat(true), makeSeat(false)], game:createGame({mode:'duo', seed:1, countdown:0})};
}

function receive(packet, previous) {
  const [event, body] = packet.trim().split('\n');
  const data = JSON.parse(body.slice('data: '.length));
  return event === 'event: patch' ? sync.apply(previous, data) : data;
}

test('negotiated frames reconstruct the same game as a legacy seat without mutating old frames', () => {
  const room = makeRoom(), [compact, legacy] = room.seats;
  let observed, first, patchBytes=0, fullBytes=0;
  for (let i=0; i<120; i++) {
    room.game.update(.05, [{dx:i%60<30 ? 1 : -1, drop:i%29===0}, {dy:1, drop:i%37===0}]);
    broadcast(room);
    const packet = compact.packets.pop(), full = legacy.packets.pop();
    observed = receive(packet, observed);
    assert.deepEqual(observed, receive(full));
    if (!i) first = observed;
    else {
      assert.match(packet, /^event: patch\n/);
      patchBytes += Buffer.byteLength(packet);
      fullBytes += Buffer.byteLength(full);
    }
  }
  assert.equal(first.revision, 1);
  assert(first.game.stats.elapsed < .051);
  assert(patchBytes < fullBytes/2);
  const previous = {revision:4, props:[{x:1, broken:'X'}, {x:2}]};
  const expected = {revision:5, props:[{x:1}, {x:2, timer:.5}]};
  const {patch} = sync.diff(previous, expected);
  assert.deepEqual(sync.apply(previous, patch), expected);
  assert.throws(() => sync.apply(first, patch), /Missing room snapshot/);
});

test('slow readers recover the latest paused snapshot on drain and stale drains leave a replacement stream alone', () => {
  const room = makeRoom(), [slow, healthy] = room.seats;
  healthy.compact = true;
  slow.stream.slow = true;
  broadcast(room);
  room.game.update(.05);
  broadcast(room);
  room.turn++;
  room.phase = 'paused';
  broadcast(room);
  assert.equal(slow.packets.length, 1);
  assert.equal(healthy.packets.length, 3);
  resumeStream(room, slow, {});
  assert(slow.blockedSince > 0);
  slow.stream.slow = false;
  resumeStream(room, slow, slow.stream);
  const catchup = slow.packets.at(-1);
  assert.match(catchup, /^event: state\n/);
  assert.deepEqual(receive(catchup), sync.capture(publicState(room)));
  assert.equal(slow.blockedSince, 0);
  const count = slow.packets.length;
  resumeStream(room, slow, slow.stream);
  assert.equal(slow.packets.length, count);
});

test('a stalled four-player stream catches up after the other three receive an item pickup', () => {
  const room = {...makeRoom(), mode:'four', seats:Array.from({length:4},()=>makeSeat(true)),
    game:createGame({mode:'four',seed:2,countdown:0})};
  // P3 accepts the first snapshot but its socket cannot take another frame yet.
  const slow = room.seats[2];
  slow.stream.slow = true;
  broadcast(room);
  const baseline = receive(slow.packets[0]);
  const item = room.game.items.find(i=>i.type==='capacity');
  const collector = room.game.players[3];
  collector.x = item.x+.5;
  collector.y = item.y+.5;
  room.game.update(.05);
  broadcast(room);
  assert.equal(slow.packets.length,1);
  const latest = sync.capture(publicState(room));
  for (const seat of room.seats.filter(s=>s!==slow)) {
    const [,packet] = seat.packets;
    assert.match(packet,/^event: patch\n/);
    assert.deepEqual(receive(packet,baseline),latest);
  }
  assert.deepEqual(latest.game.players.map(p=>p.pickups.capacity),[0,0,0,1]);
  assert(!latest.game.items.some(i=>i.x===item.x && i.y===item.y));
  slow.stream.slow = false;
  resumeStream(room,slow,slow.stream);
  assert.deepEqual(receive(slow.packets[1]),latest);
});

test('WebRTC and server authority transitions get full baselines; idle and direct heartbeats carry no game for a modern seat', () => {
  const room = makeRoom(), [modern, legacy] = room.seats;
  for (const direct of [true, false]) {
    room.turn++;
    room.direct = direct;
    broadcast(room);
    assert.match(modern.packets.at(-1), /^event: state\n/);
    let current = receive(modern.packets.at(-1));
    assert.deepEqual(current, receive(legacy.packets.at(-1)));
    room.game.update(.05);
    room.frame++;
    heartbeat(room, room.idleBroadcastAt + 5001);
    assert.match(modern.packets.at(-1), /^:/);
    assert.match(legacy.packets.at(-1), /^event: state\n/);
    broadcast(room);
    current = receive(modern.packets.at(-1), current);
    assert.deepEqual(current, receive(legacy.packets.at(-1)));
  }
  room.keyframeAt = Date.now()-5100;
  broadcast(room);
  assert.match(modern.packets.at(-1), /^event: state\n/);
});

test('ICE signaling survives backpressure after state catch-up, and expires when the link changes', () => {
  const room = makeRoom(), seat = room.seats[0];
  seat.stream.slow = true;
  broadcast(room);
  sendSignal(seat, {link:room.link, description:{type:'offer', sdp:'latest'}});
  broadcast(room);
  resumeStream(room, seat, seat.stream);
  assert.match(seat.packets.at(-1), /^event: state\n/);
  seat.stream.slow = false;
  resumeStream(room, seat, seat.stream);
  assert.match(seat.packets.at(-1), /^event: signal\n/);
  assert.equal(receive(seat.packets.at(-1)).description.sdp, 'latest');
  seat.stream.slow = true;
  broadcast(room);
  sendSignal(seat, {link:room.link, description:{type:'answer', sdp:'obsolete'}});
  room.link++;
  broadcast(room);
  seat.stream.slow = false;
  resumeStream(room, seat, seat.stream);
  assert.equal(seat.pendingSignal, null);
  assert.match(seat.packets.at(-1), /^event: state\n/);
});

test('a dense change sends a shorter complete frame', () => {
  const room = makeRoom(), seat = room.seats[0];
  room.game.blasts = Array.from({length:60}, (_, i) => ({x:i%10, y:i%6, ttl:.4, edges:15}));
  broadcast(room);
  for (const blast of room.game.blasts) {
    blast.x++;
    blast.y++;
    blast.ttl = .24;
    blast.edges = 1;
  }
  broadcast(room);
  assert.match(seat.packets.at(-1), /^event: state\n/);
  assert.deepEqual(receive(seat.packets.at(-1)), sync.capture(publicState(room)));
});
