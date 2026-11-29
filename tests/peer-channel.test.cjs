'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../peer.js'), 'utf8');
const flush = () => new Promise(resolve => setImmediate(resolve));

function browser(seat = 0) {
  let pc, now = 0, closes = 0;
  const timers = new Set(), signals = [];
  const channel = {label:'bubble-v1', close() {}};
  class Connection {
    constructor() { pc = this; this.iceGatheringState = 'gathering'; }
    createDataChannel() { return channel; }
    async createOffer() { return {type:'offer', sdp:'v=0\r\n'}; }
    async setLocalDescription(description) {
      this.localDescription = {...description, toJSON() { return {type:this.type, sdp:this.sdp}; }};
    }
    close() {}
  }
  const context = {module:{exports:{}}, RTCPeerConnection:Connection,
    setTimeout(fn, ms) { const timer = {fn, time:now+ms}; timers.add(timer); return timer; },
    clearTimeout(timer) { timers.delete(timer); },
  };
  vm.runInNewContext(source, context);
  const link = context.module.exports.connect({seat, signal:s=>signals.push(s), opened() {},
    received() {}, closed() { closes++; }});
  async function advance(ms) {
    now += ms;
    for (const timer of timers) {
      if (timer.time > now) continue;
      timers.delete(timer); timer.fn();
    }
    await flush();
  }
  function candidate(host) {
    pc.localDescription.sdp += 'a=candidate:1 1 udp 100 '+host+' 60000 typ host\r\n';
  }
  function complete() {
    pc.iceGatheringState = 'complete';
    pc.onicegatheringstatechange?.();
  }
  function state(value) { pc.connectionState=value; pc.onconnectionstatechange(); }
  return {link, signals, channel, advance, candidate, complete, state, closes:()=>closes};
}

test('the only offer includes a Wi-Fi address discovered after an earlier interface', async () => {
  const b = browser();
  await flush();
  b.candidate('wired.local');
  await b.advance(2500);
  assert.equal(b.signals.length, 0);
  b.candidate('wifi.local');
  b.complete();
  await flush();
  assert.equal(b.signals.length, 1);
  assert.match(b.signals[0].sdp, /wired\.local/);
  assert.match(b.signals[0].sdp, /wifi\.local/);
  b.link.close();
});

test('a stalled gather can use a known LAN address and reports failure if it has none', async () => {
  const usable = browser(), empty = browser();
  await flush();
  usable.candidate('wifi.local');
  await usable.advance(8000);
  await empty.advance(8000);
  assert.equal(usable.signals.length, 1);
  assert.equal(usable.closes(), 0);
  assert.equal(empty.signals.length, 0);
  assert.equal(empty.closes(), 1);
  usable.link.close();
});

test('an abandoned guest offer or unopened data channel eventually yields to a new attempt', async () => {
  const guest = browser(1), host = browser();
  await flush();
  host.complete();
  await flush();
  // A completed gather can still use a remote candidate advertised by the guest.
  assert.equal(host.signals.length, 1);
  await guest.advance(25000);
  await host.advance(25000);
  assert.equal(guest.closes(), 1);
  assert.equal(host.closes(), 1);
});

test('an open channel survives a brief ICE disconnect and closes on a persistent one', async () => {
  const b = browser();
  await flush();
  b.complete();
  await flush();
  b.channel.onopen();
  b.state('disconnected');
  await b.advance(1000);
  b.state('connected');
  await b.advance(25000);
  assert.equal(b.closes(), 0);
  b.state('disconnected');
  await b.advance(2000);
  assert.equal(b.closes(), 1);
});

test('closing an obsolete link cancels its pending offer and timeout', async () => {
  const b = browser();
  await flush();
  b.link.close();
  b.complete();
  await b.advance(30000);
  assert.equal(b.signals.length, 0);
  assert.equal(b.closes(), 1);
});
