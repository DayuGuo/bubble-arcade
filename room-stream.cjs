'use strict';

const peer = require('./peer.js');
const sync = require('./sync.js');

function peerEligible(room) {
  // The fixed-step journal encodes human inputs for P1 and P2. Team slots
  // P3/P4 may be empty or AI, but even a disconnected human owns their slot.
  const pair = room.seats.length===2 || (room.mode==='teams' && !room.seats.slice(2).some(Boolean));
  return pair && !room.lanHosted && !room.lanMode && !!room.seats[0]?.stream && !!room.seats[1]?.stream;
}
function peerReady(room) {
  return peerEligible(room) && !!room.seats[0].ready && !!room.seats[1].ready;
}

function publicState(room) {
  return {
    code: room.code, phase: room.phase, reason: room.reason, map: room.map, mode: room.mode, lanMode:!!room.lanMode,
    round:room.round, turn:room.turn, revision:room.revision, link:room.link, linkRetrying:!!room.linkRetryAt, rules:peer.rulesVersion,
    lanHosted:!!room.lanHosted, direct:room.direct, botHost:!!room.botHost, handingOff:!!room.handoff,
    peerEligible:peerEligible(room), peerReady:peerReady(room), frame:room.frame, soundId:room.soundId,
    // Empty team seats are open for invitations until a round is committed.
    // The simulation fills them for this round only, including while paused.
    players: room.seats.map((s, seat) => room.botSeats?.has(seat) || (!s && room.mode === 'teams' && room.game)
      ? {seat, occupied:true, connected:false, bot:true}
      : {seat, occupied:!!s, connected:!!s?.stream}),
    game: room.game && peer.snapshot(room.game), sounds: room.sounds,
  };
}
function eventPacket(name, data) {
  return 'event: ' + name + '\ndata: ' + JSON.stringify(data) + '\n\n';
}
function writeEvent(res, name, data) {
  return res.write(eventPacket(name, data));
}
function writeStream(seat, packet) {
  if (!seat.stream.write(packet)) seat.blockedSince = Date.now();
}
function sendSignal(seat, data) {
  // Each ICE generation produces a single complete offer or answer. Retain
  // only the newest one if its peer is still draining the previous state.
  if (seat.blockedSince) seat.pendingSignal = data;
  else writeStream(seat, eventPacket('signal', data));
}
function broadcast(room) {
  room.revision++;
  const seats = room.seats.filter(s => s?.stream);
  if (!seats.length) { room.wireState = null; return; }
  const now = Date.now(), state = publicState(room), previous = room.wireState;
  let full, patch;
  if (seats.some(s => s.compact)) {
    if (!previous || previous.turn !== room.turn || previous.link !== room.link || now - room.keyframeAt >= 5000) {
      room.wireState = sync.capture(state);
      room.keyframeAt = now;
    } else {
      const delta = sync.diff(previous, state);
      room.wireState = delta.snapshot;
      patch = eventPacket('patch', delta.patch);
      // Dense changes, e.g. a chain reaction, can cost more paths than data.
      // Only encode both forms when the last keyframe suggests a crossover.
      if (patch.length > room.fullSize) {
        full = eventPacket('state', state);
        if (full.length <= patch.length) {
          patch = null;
          room.keyframeAt = now;
        }
      }
    }
  } else room.wireState = null;
  for (const s of seats) {
    if (s.blockedSince) continue;
    if (s.compact && patch && s.sentRevision === previous.revision) writeStream(s, patch);
    else writeStream(s, full ??= eventPacket('state', state));
    s.sentRevision = room.revision;
  }
  if (full) room.fullSize = full.length;
  room.idleBroadcastAt = now;
}
function heartbeat(room, now) {
  if (now - room.idleBroadcastAt < 5000) return;
  room.idleBroadcastAt = now;
  let legacy;
  // Legacy streams expose the heartbeat as a new state revision. Compact
  // subscribers keep their previous baseline until the next actual change.
  if (room.seats.some(s => s?.stream && !s.compact)) room.revision++;
  for (const s of room.seats) {
    if (!s?.stream || s.blockedSince) continue;
    if (s.compact) writeStream(s, ': heartbeat\n\n');
    else {
      writeStream(s, legacy ??= eventPacket('state', publicState(room)));
      s.sentRevision = room.revision;
    }
  }
}

// A blocked writable has accepted its last packet, but may have missed all
// following increments. A complete latest state avoids replaying that queue.
function resumeStream(room, seat, res) {
  if (seat.stream !== res) return;
  seat.blockedSince = 0;
  const snapshot = seat.compact ? room.wireState : null;
  const revision = snapshot?.revision ?? room.revision;
  if (seat.sentRevision !== revision) {
    writeStream(seat, eventPacket('state', snapshot || publicState(room)));
    seat.sentRevision = revision;
  }
  if (seat.pendingSignal && !seat.blockedSince) {
    const pending = seat.pendingSignal;
    seat.pendingSignal = null;
    if (pending.link === room.link) sendSignal(seat, pending);
  }
}

module.exports = {publicState, peerEligible, peerReady, writeEvent, sendSignal, broadcast, heartbeat, resumeStream};
