'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {once} = require('node:events');
const engines = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const {server} = require('../server.cjs');

const screenshotDir = process.env.SCREENSHOT_DIR;
async function capture(page, name) {
  if (screenshotDir) await page.screenshot({path:path.join(screenshotDir, name + '.png')});
}

async function play(browser, url, pair, touch) {
  const offline = url.startsWith('file:');
  const page = await browser.newPage({
    offline, reducedMotion:'reduce', hasTouch:touch, isMobile:touch,
    viewport:touch ? {width:390,height:844} : {width:1280,height:800},
  });
  const errors = [], traffic = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', req => {
    if (offline ? /^https?:/.test(req.url()) : /\/api\//.test(req.url())) traffic.push(req.url());
  });
  const advance = count => page.evaluate(n => {
    window.testTime ??= performance.now();
    for (let i = 0; i < n; i++) window.testFrame(window.testTime += 1000 / 30);
  }, count);
  try {
    await page.addInitScript(() => {
      window.requestAnimationFrame = callback => { window.testFrame = callback; return 1; };
    });
    await page.goto(url);
    await page.locator('#loading-art').waitFor({state:'hidden'});
    await page.evaluate(() => {
      const create = BubbleGame.createGame;
      // Reproducible starting positions for the visual and input checks.
      BubbleGame.createGame = options => (window.round = create({...options, seed:83}));
    });
    await page.locator('[data-play-mode="adventure"]').click();
    const setup = page.locator('#play-dialog');
    if (pair) await setup.locator('label:has(input[name="play-humans"][value="2"])').click();
    assert(await setup.locator('#play-bots').isHidden());
    if (pair) await capture(page, 'play-options');
    await setup.locator('#play-start').click();
    assert(await page.locator('#adventure-stage').isVisible());
    const playerNames=pair?['卷卷','一一']:['卷卷'];
    assert.deepEqual(await page.locator('#roster .player small').allInnerTexts(),playerNames);
    const hearts = page.locator('#roster .life-hearts canvas');
    assert.equal(await hearts.count(), pair ? 6 : 3);
    assert.equal(await page.locator('#roster .life-hearts .empty').count(), 0);
    await advance(93);
    // Drop a needle under a wounded player. Check both the visible hearts
    // and the pickup counter, then continue through the normal input path.
    const picker=pair ? 1 : 0;
    await page.evaluate(id => { round.players[id].hp=2; }, picker);
    await advance(1);
    assert.equal(await page.locator('#roster .life-hearts .empty').count(), 1);
    await page.evaluate(id => {
      const p=round.players[id];
      round.items.unshift({x:Math.floor(p.x),y:Math.floor(p.y),type:'needle'});
    }, picker);
    await advance(1);
    assert.equal(await page.locator('#roster .life-hearts .empty').count(), 0);
    assert.equal(await page.locator('.pickup-row[data-seat="'+picker+'"] [data-item="needle"]').getAttribute('data-count'), '1');
    const start = await page.evaluate(() => round.players.map(p => [p.x,p.y]));
    if (pair) {
      await page.keyboard.down('KeyS');
      await page.keyboard.down('ArrowRight');
      await advance(12);
      await page.keyboard.up('KeyS');
      await page.keyboard.up('ArrowRight');
      const positions = await page.evaluate(() => round.players.map(p => [p.x,p.y]));
      assert(positions[0][1] > start[0][1] && positions[1][0] > start[1][0]);
      await page.keyboard.press('KeyF');
      await page.keyboard.press('KeyM');
      await advance(1);
      assert.deepEqual(await page.evaluate(() => round.bombs.map(b => b.owner)), [0,1]);
      await page.keyboard.down('KeyD');
      await page.keyboard.down('ArrowDown');
      await advance(14);
      await page.keyboard.up('KeyD');
      await page.keyboard.up('ArrowDown');
      await advance(60);
      await capture(page, 'adventure-coop');
    } else {
      await page.locator('#touch-drop').tap();
      await advance(1);
      assert.equal(await page.evaluate(() => round.bombs[0].owner), 0);
      await advance(55);
      await capture(page, 'adventure-phone');
    }
    // Idle in the arena. Monster contact and real bubble damage should drain
    // the HUD, bring up the result, and allow another run from the overlay.
    for (let i = 0; i < 18 && !await page.locator('#board-overlay').isVisible(); i++) {
      await advance(90);
    }
    assert.equal(await page.locator('#overlay-title').innerText(), '冒险结束');
    assert.equal(await page.locator('#roster .life-hearts .empty').count(), pair ? 6 : 3);
    assert.deepEqual(await page.locator('#roster .player.dead small').allInnerTexts(),playerNames);
    await page.locator('#overlay-primary').click();
    assert.equal(await page.locator('#roster .life-hearts .empty').count(), 0);
    assert(await page.locator('#board-overlay').isHidden());
    assert.deepEqual(errors, []);
    assert.deepEqual(traffic, []);
  } finally {
    await page.close();
  }
}

(async () => {
  const engine = engines[process.argv[2] || 'chromium'];
  let browser;
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    browser = await engine.launch();
    await play(browser, 'http://127.0.0.1:' + server.address().port, true, false);
    await play(browser, pathToFileURL(path.join(__dirname, '../泡泡大作战.html')).href, false, true);
    console.log(engine.name() + ': shared-keyboard and offline touch adventure, three hearts, damage, defeat and restart');
  } finally {
    await browser?.close();
    server.closeAllConnections();
    server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
