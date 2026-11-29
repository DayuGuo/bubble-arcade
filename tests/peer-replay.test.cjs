const test = require('node:test');
const assert = require('node:assert/strict');
const { createGame } = require('../game.js');
const peer = require('../peer.js');

const snapshot = game => JSON.parse(JSON.stringify(peer.snapshot(game)));

test('ordered direct steps reproduce both players, bots, terrain and sounds between keyframes', () => {
  const hostSounds = [], guestSounds = [];
  const host = createGame({ mode:'duo', map:'sakura', seed:5,
    sound:(...event) => hostSounds.push(event) });
  let guest = createGame({ snapshot:snapshot(host), sound:(...event) => guestSounds.push(event) });
  let frame = 0;
  while (!host.result && frame < 400) {
    const batch = [];
    const limit = frame % 5 + 1;
    while (batch.length < limit && !host.result) {
      const n = frame + batch.length;
      const first = peer.encode({ dx:n % 90 < 45 ? 1 : -1, drop:n % 52 === 0 });
      const second = peer.encode({ dy:n % 70 < 35 ? 1 : -1, drop:n % 65 === 0 });
      batch.push(first + 18*second);
      peer.advance(host, batch.at(-1));
    }
    assert.equal(peer.replay(guest, frame, frame + batch.length, batch), true);
    frame += batch.length;
    assert.deepEqual(snapshot(guest), snapshot(host));
    assert.deepEqual(guestSounds, hostSounds);
    if (frame % 31 === 0) {
      guest = createGame({ snapshot:snapshot(host), sound:(...event) => guestSounds.push(event) });
    }
  }
  assert(frame > 100);
  assert(hostSounds.some(([event]) => event === 'drop'));
});

test('a duplicate, gap or invalid step never changes the guest simulation', () => {
  const game = createGame({ mode:'versus', countdown:0, seed:22 });
  const frame = peer.encode({ dx:1, drop:true }) + 18*peer.neutral;
  assert.equal(peer.replay(game, 20, 21, [frame]), true);
  const original = snapshot(game);
  for (const [end, batch] of [
    [21, [frame]], [23, [frame]], [21, []], [23, [frame, 324]],
    [23, [frame, -1]], [22, [1.1]], [22, null],
    [21 + peer.historySize + 1, Array(peer.historySize + 1).fill(frame)],
  ]) {
    assert.equal(peer.replay(game, 21, end, batch), false);
    assert.deepEqual(snapshot(game), original);
  }
});

test('a final handoff retries a transient failure once inside the barrier and only in the original turn', async () => {
  const timeouts = [];
  await peer.sendFinalCheckpoint(async timeout => {
    timeouts.push(timeout);
    if (timeouts.length === 1) throw new TypeError('connection reset');
  }, () => true);
  assert.equal(timeouts.length, 2);
  assert(timeouts[0] + 80 < 1800);
  assert(timeouts[1] > 0 && timeouts[1] <= 1600);

  let attempts = 0;
  const failed = () => { attempts++; throw new TypeError('connection reset'); };
  await assert.rejects(peer.sendFinalCheckpoint(failed, () => false));
  assert.equal(attempts, 1);
  attempts = 0;
  await assert.rejects(peer.sendFinalCheckpoint(failed, () => true));
  assert.equal(attempts, 2);
});
