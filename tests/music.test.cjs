const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { setImmediate: flush } = require('node:timers/promises');

test('music follows played time and a delayed download cannot undo mute or pause', async () => {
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
  const music = browser.window.createBubbleMusic(context, 60);
  async function deliver(name) {
    requests.get('assets/music/' + name + '.mp3')({ ok: true, arrayBuffer: async () => name });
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
  music(true, 59, 65);
  assert.equal(sources.length, 1);
  music(true, 60, 65);
  music(true, 60.1, 0);
  await deliver('rush');
  assert.equal(sources.length, 1);
  assert.ok(sources[0].stopped);
  music(true, 64, 65);
  await flush();
  assert.equal(sources[1].buffer.key, 'rush');
  assert.equal(sources[1].offset, 4);
  music(false, 64, 65);
  assert.ok(sources[1].stopped);
});
