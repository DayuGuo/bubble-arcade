const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { setImmediate: flush } = require('node:timers/promises');

test('music follows played time, retries interrupted downloads and respects mute and pause', async () => {
  const requests = new Map(), sources = [], gains = [];
  const browser = { window: {}, fetch: url => new Promise(resolve => requests.set(url, resolve)) };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../music.js'), 'utf8'), browser);
  const node = { connect() {}, disconnect() {} };
  const context = {
    currentTime: 3, destination: node,
    createGain() {
      const gain = { setTargetAtTime(v) { this.value = v; }, cancelScheduledValues() {},
        setValueAtTime() {}, linearRampToValueAtTime() {} };
      gains.push(gain);
      return { ...node, gain };
    },
    createBufferSource() {
      const source = { ...node, start(_time, offset) { this.offset = offset; }, stop() { this.stopped = true; } };
      sources.push(source);
      return source;
    },
    async decodeAudioData(key) { return { key, duration: 42 }; },
  };
  const {createGame, FIRST_DROP} = require('../game.js');
  const music = browser.window.createBubbleMusic(context, FIRST_DROP);
  async function deliver(name, ok = true) {
    const url = 'assets/music/' + name + '.mp3';
    const resolve = requests.get(url);
    assert.ok(resolve, 'expected a request for ' + name);
    requests.delete(url);
    resolve({ ok, arrayBuffer: async () => name });
    await flush();
  }

  music(true, 0, 65);
  music(false, 0.1, 65);
  await deliver('garden');
  assert.equal(sources.length, 0);
  music(true, 5, 65);
  await flush();
  assert.equal(sources[0].offset, 5);
  assert.equal(sources[0].loop, true);
  assert.ok(gains[0].value > 0 && gains[0].value < 0.1);
  music(true, 29.99, 65);
  assert.equal(sources.length, 1);
  await deliver('rush', false); // The preload and the first transition can both hit an outage.
  music(true, 30 - 1e-12, 65);
  await deliver('rush', false);
  assert.ok(!sources[0].stopped);
  context.currentTime += 1;
  music(true, 31, 65);
  assert.equal(requests.size, 0);
  context.currentTime += 5;
  music(true, 36, 65);
  music(true, 36.1, 0);
  await deliver('rush');
  assert.equal(sources.length, 1);
  assert.ok(sources[0].stopped);
  music(true, 37, 65);
  await flush();
  assert.equal(sources[1].buffer.key, 'rush');
  assert.equal(sources[1].offset, 7);
  music(false, 37, 65);
  assert.ok(sources[1].stopped);

  // Reuse the audio context across rounds, as the browser does.
  for (const mode of ['battle','adventure']) {
    const solo = createGame({mode,seats:[0]});
    music(true, 30, 65, solo.rushAt);
    await flush();
    assert.equal(sources.at(-1).buffer.key, 'garden');
    music(true, 60, 65, solo.rushAt);
    await flush();
    assert.equal(sources.at(-1).buffer.key, 'rush');
    assert.equal(sources.at(-1).offset, 0);
  }
});
