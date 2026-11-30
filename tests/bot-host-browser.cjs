// Optional end-to-end check. Set PLAYWRIGHT_MODULE to use an existing Playwright installation.
const assert = require('node:assert/strict');
const {fork} = require('node:child_process');
const {once} = require('node:events');
const path = require('node:path');
const {chromium, webkit} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function exercise(engine, origin, loseLastUpload) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(10000);
    const errors = [], inputRequests = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', req => { if (req.url().endsWith('/input')) inputRequests.push(req.url()); });
    await page.goto(origin);
    await page.locator('#settings-open').click();
    await page.locator('label:has([name="room-mode"][value="four"])').click();
    await page.locator('#start').click();
    for (let seat = 1; seat <= 3; seat++) {
      await page.locator('button[data-bot-seat="'+seat+'"][data-bot="true"]').click();
      await page.waitForFunction(i => BubbleNet.state.players[i].bot, seat);
    }
    await page.locator('#start').click();
    const playing = () => page.waitForFunction(() => BubbleNet.transport.kind === 'bot-host' &&
      BubbleNet.state.phase === 'playing' && !BubbleNet.state.game.countdown);
    await playing();
    assert.match(await page.locator('#match-room').textContent(), /本机对战/);
    await page.waitForFunction(() => BubbleNet.state.game.players.some(p => p.bot && p.moving));
    await page.locator('#board').focus();
    async function walk(key, arrived) {
      await page.keyboard.down(key);
      try { await page.waitForFunction(arrived); } finally { await page.keyboard.up(key); }
      await page.waitForFunction(() => !BubbleNet.state.game.players[0].moving);
    }
    await walk('ArrowRight', () => BubbleNet.state.game.players[0].x >= 3.4);
    await walk('ArrowDown', () => BubbleNet.state.game.players[0].pickups.capacity === 1);
    if (loseLastUpload) {
      // Model a tab that loses both its live upload and keepalive. A real reload
      // creates a new document with working fetch and the saved input journal.
      await page.evaluate(() => {
        const fetch = window.fetch.bind(window);
        window.fetch = (url, options) => new URL(url, location.href).pathname.endsWith('/checkpoint')
          ? Promise.reject(new TypeError('Checkpoint connection interrupted')) : fetch(url, options);
      });
    }
    await page.keyboard.press('Space');
    await page.waitForFunction(() => BubbleNet.state.game.bombs.some(b => b.owner === 0));
    const read = () => page.evaluate(() => {
      const {code, seat} = BubbleNet.session, {round, game} = BubbleNet.state;
      const {x, y, pickups} = game.players[0];
      const bombs = game.bombs.filter(b => b.owner === 0).map(b => [b.x, b.y]);
      return {code, seat, round, x, y, pickups, bombs, bots: game.players.map(p => p.bot)};
    });
    const before = await read();
    assert.deepEqual(before.bots, [false, true, true, true]);
    assert.equal(before.bombs.length, 1);
    await page.reload();
    await page.waitForFunction(() => window.BubbleNet?.status === 'connected' && BubbleNet.state?.phase === 'paused');
    assert.deepEqual(await read(), before, 'Seat, position, inventory and bubble survive host refresh');
    assert.equal(await page.locator('.pickup-row[data-seat="0"] [data-item="capacity"] b').textContent(), '1');
    await page.locator('#overlay-primary').click();
    await playing();
    assert.equal(inputRequests.length, 0, 'Bot host uses the journal for movement and bubbles');
    assert.deepEqual(errors, []);
    console.log(engine.name() + ': local simulation, pickup, bubble and ' +
      (loseLastUpload ? 'interrupted upload recovery' : 'normal refresh/resume') + ' passed');
  } finally { await browser.close(); }
}

async function run() {
  const child = fork(path.resolve(__dirname, '../server.cjs'), [], {
    env:{...process.env, HOST:'127.0.0.1', PORT:'0'}, stdio:['ignore','ignore','inherit','ipc'],
  });
  try {
    const [{port}] = await Promise.race([once(child, 'message'), once(child,'exit').then(() => {
      throw Error('The local test server exited before listening');
    })]);
    for (const engine of [chromium, webkit]) {
      for (const loseLastUpload of [false, true]) await exercise(engine, 'http://127.0.0.1:' + port, loseLastUpload);
    }
  } finally { child.kill(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
