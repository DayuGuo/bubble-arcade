'use strict';

const assert = require('node:assert/strict');
const {readFileSync, readdirSync} = require('node:fs');
const path = require('node:path');
const {setTimeout: delay} = require('node:timers/promises');

const root = path.resolve(__dirname, '..');
const hostOrigin = process.argv[2];

async function checkFiles() {
  const response = await fetch(hostOrigin);
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.equal(html, readFileSync(path.join(root, 'index.html'), 'utf8'));
  const files = Array.from(html.matchAll(/(?:src|href)="([\w.-]+\.(?:js|css))"/g), match => match[1]);
  // Compare against the release source tree so a file omitted from the DMG
  // cannot accidentally also be omitted from the check.
  for (const [dir, ext] of [['assets/art', '.png'], ['assets/music', '.mp3']]) {
    for (const name of readdirSync(path.join(root, dir))) {
      if (name.endsWith(ext)) files.push(dir + '/' + name);
    }
  }
  for (const name of files) {
    const asset = await fetch(new URL(name, hostOrigin));
    assert.equal(asset.status, 200, name);
    const bytes = Buffer.from(await asset.arrayBuffer());
    const source = readFileSync(path.join(root, name));
    // The server prepends the PNG version manifest to atlas.js.
    assert(source.equals(name === 'atlas.js' ? bytes.subarray(-source.length) : bytes), name);
  }
  console.log('Loaded lobby, scripts, styles, music and every sprite atlas from the installed app.');
}

async function checkRoom() {
  const opened = [];
  const headers = seat => seat ? {Authorization:'Bearer ' + seat.token} : {};
  async function post(url, data, seat, expected = 200) {
    const response = await fetch(url, {method:'POST', body:JSON.stringify(data),
      headers:{'Content-Type':'application/json', 'X-Lan-Invite':'1', ...headers(seat)}});
    assert.equal(response.status, expected, url);
    return response.json();
  }
  async function connect(endpoint, seat) {
    const abort = new AbortController();
    opened.push(abort);
    const stream = await fetch(endpoint + 'stream', {headers:headers(seat), signal:abort.signal});
    assert.equal(stream.status, 200);
    void stream.body.pipeTo(new WritableStream()).catch(() => {});
  }
  try {
    const host = await post(hostOrigin + '/api/rooms', {mode:'versus'}, null, 201);
    assert.equal(host.seat, 0);
    assert.equal(host.state.lanHosted, true);
    assert.ok(host.lanOrigins.length, 'The installed host must advertise a LAN interface for this integration test');
    assert.equal(host.lanOrigin, host.lanOrigins[0]);
    const suffix = '/api/rooms/' + host.code + '/';
    const hostEndpoint = hostOrigin + suffix;
    // Join through the actual second interface when available. A machine with
    // one interface still tests a real LAN address and the listener binding.
    const guestOrigin = host.lanOrigins[1] || host.lanOrigin;
    assert.notEqual(guestOrigin, hostOrigin);
    const guestEndpoint = guestOrigin + suffix;
    const guest = await post(guestEndpoint + 'join', {}, null, 201);
    assert.equal(guest.code, host.code);
    assert.equal(guest.seat, 1);
    await Promise.all([connect(hostEndpoint, host), connect(guestEndpoint, guest)]);
    async function guestState() {
      const response = await fetch(guestEndpoint + 'seat', {headers:headers(guest)});
      assert.equal(response.status, 200);
      return (await response.json()).state;
    }
    const lobby = await guestState();
    assert.equal(lobby.lanHosted, true);
    // Two older clients may both report a ready WebRTC channel. A hosted LAN
    // room must still keep the Mac's server in charge of this round.
    const ready = {link:lobby.link, rules:lobby.rules, ready:true};
    await post(hostEndpoint + 'ready', ready, host);
    await post(guestEndpoint + 'ready', ready, guest);
    assert.equal((await guestState()).peerReady, false);
    await post(hostEndpoint + 'start', {}, host);
    for (let i = 0; i < 70; i++) {
      const state = await guestState();
      assert.equal(state.phase, 'playing');
      assert.equal(state.direct, false);
      if (!state.game.countdown) {
        assert(state.players.every(p => p.occupied && p.connected));
        await post(hostEndpoint + 'input', {turn:state.turn, epoch:1, seq:1, drop:true, dx:0, dy:0}, host);
        for (let j = 0; j < 20; j++) {
          if ((await guestState()).game.bombs.some(b => b.owner === 0)) {
            await post(hostEndpoint + 'leave', {}, host);
            console.log('Two seats started a round. The guest saw the host place a bubble using ' + new URL(guestEndpoint).host + '.');
            return;
          }
          await delay(50);
        }
        assert.fail('Guest did not see the bubble');
      }
      await delay(100);
    }
    assert.fail('Round countdown did not finish');
  } finally {
    opened.forEach(abort => abort.abort());
  }
}

const timeout = setTimeout(() => { console.error('Timed out testing the installed game server'); process.exit(1); }, 35000);
(async () => { await checkFiles(); await checkRoom(); })()
  .catch(error => { console.error(error); process.exitCode = 1; })
  .finally(() => clearTimeout(timeout));
