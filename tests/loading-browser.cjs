'use strict';

const assert = require('node:assert/strict');
const {once} = require('node:events');
const browsers = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const {server} = require('../server.cjs');

async function check(browser, origin, viewport, file, group) {
  const mobile = viewport.width < 600;
  const page = await browser.newPage({viewport, isMobile:mobile, hasTouch:mobile, reducedMotion:'reduce'});
  try {
    // Hold one required atlas so the test can observe startup even on a fast local server.
    let failAtlas;
    const gate = new Promise(resolve => { failAtlas = resolve; });
    await page.route('**/assets/art/'+file+'*', async route => {
      await gate;
      await route.fulfill({status:503, contentType:'text/plain', body:'Unavailable'});
    }, {times:1});
    await page.goto(origin, {waitUntil:'domcontentloaded'});
    const loading = page.locator('#loading-art');
    const retry = page.locator('#retry-art');
    await loading.waitFor({state:'visible'});
    await page.waitForFunction(() => {
      const progress = document.getElementById('loading-progress');
      return progress.value === progress.max - 1 && document.getElementById('loading-garden').naturalWidth > 0;
    });
    assert((await page.locator('#loading-status').innerText()).includes(group));
    assert(await page.locator('#lobby').evaluate(el => el.inert));
    assert(await retry.isHidden());
    // Inject both runtime errors and failed script loads during the real boot
    // without contacting any external service or changing the bundle.
    await page.evaluate(() => {
      for (const src of ['analytics.js', 'vendor/app.js', 'https://example.invalid/app.js']) {
        const script = document.createElement('script');
        script.type = 'application/json';
        script.src = src;
        document.head.append(script);
        script.dispatchEvent(new Event('error'));
        window.dispatchEvent(new ErrorEvent('error', {filename:script.src, message:'non-game error'}));
        script.remove();
      }
    });
    assert(await retry.isHidden(), 'Unrelated scripts must not interrupt startup');
    failAtlas();
    await retry.waitFor({state:'visible'});
    assert(await loading.isVisible());
    await retry.click();
    await page.waitForFunction(() => document.getElementById('loading-art').hidden);
    await page.locator('[data-play-mode="battle"]').click();
    assert(await page.locator('#play-dialog').isVisible());
  } finally {
    await page.close();
  }
}

async function checkFileRetry(browser, origin, file, message) {
  const page = await browser.newPage();
  try {
    await page.route('**/' + file + '*', route =>
      route.fulfill({status:503, contentType:'text/plain', body:'Unavailable'}), {times:1});
    await page.goto(origin);
    assert(await page.locator('#lobby').evaluate(el => el.inert));
    assert.match(await page.locator('#loading-status').innerText(), message);
    await page.locator('#retry-art').click();
    await page.locator('#loading-art').waitFor({state:'hidden'});
    await page.locator('[data-play-mode="battle"]').click();
    assert(await page.locator('#play-dialog').isVisible());
  } finally { await page.close(); }
}

async function checkDeferredArt(browser, origin) {
  const page = await browser.newPage({viewport:{width:1100,height:680}});
  const art = [];
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    const {pathname} = new URL(request.url());
    if (/\.(png|webp)$/.test(pathname)) art.push(pathname.split('/').pop());
  });
  const core = ['wordmark.webp',
    'cast.webp','stride.webp','map-previews.webp','badges.webp','summer.webp','shore.webp','breaker.webp'];
  try {
    for (const file of ['world-harbor.webp', 'sea-dragon.webp']) {
      await page.route('**/assets/art/' + file + '*', route =>
        route.fulfill({status:503, contentType:'text/plain', body:'Unavailable'}), {times:1});
    }
    await page.goto(origin);
    await page.locator('#loading-art').waitFor({state:'hidden'});
    assert.deepEqual([...new Set(art)].sort(), core.sort(), 'Only default art should load at startup');
    await page.locator('#map-open').click();
    const gallery = page.locator('#map-dialog');
    await gallery.waitFor();
    const cards=await gallery.locator('.map-tile canvas').evaluateAll(list=>list.map(c=>c.toDataURL()));
    assert.equal(new Set(cards).size,10,'Nine arenas and the dragon must have distinct postcards');
    assert.deepEqual([...new Set(art)].sort(), core.sort());
    await gallery.locator('[data-map="harbor"]').click();
    const retry = page.locator('#asset-retry');
    await retry.waitFor({state:'visible'});
    assert.equal(await page.locator('#map-name').textContent(), '春日庭院');
    await retry.click();
    await gallery.waitFor({state:'hidden'});
    await page.waitForFunction(() => document.getElementById('map-name').textContent === '海风码头');
    assert.equal(art.filter(name => name === 'world-harbor.webp').length, 2);
    assert.equal(art.filter(name => name === 'objects-biomes.webp').length, 1);
    assert(!art.includes('sea-dragon.webp'));
    await page.locator('#map-open').click();
    await gallery.locator('[data-map="leviathan"]').click();
    await retry.waitFor({state:'visible'});
    await page.locator('#asset-cancel').click();
    if (await gallery.isVisible()) await page.keyboard.press('Escape');
    assert.equal(await page.locator('#map-name').textContent(), '海风码头');
    await page.locator('[data-play-mode="battle"]').click();
    await page.locator('#play-start').click();
    await page.waitForFunction(() => document.body.dataset.phase === 'playing');
    assert.equal(art.filter(name => name === 'sea-dragon.webp').length, 1);
    assert.deepEqual(errors, []);
  } finally { await page.close(); }
}

async function checkStageRetry(browser, origin) {
  const page = await browser.newPage();
  let blocked = true, requests = 0;
  const png = new Set();
  page.on('request', request => png.add(new URL(request.url()).pathname.split('/').pop()));
  try {
    await page.route('**/world-harbor.webp*', route => {
      requests++;
      return blocked ? route.fulfill({status:503, body:'Unavailable'}) : route.continue();
    });
    await page.goto(origin);
    await page.locator('#loading-art').waitFor({state:'hidden'});
    await page.evaluate(() => {
      const create = BubbleGame.createGame;
      BubbleGame.createGame = options => (window.round = create({...options, seed:81, countdown:0}));
    });
    await page.locator('[data-play-mode="adventure"]').click();
    await page.locator('#play-start').click();
    await page.waitForFunction(() => window.round?.stats.elapsed > .25);
    assert.equal(requests, 1, 'Prefetch should run once and leave the current stage playable');
    assert(await page.locator('#asset-dialog').isHidden());
    // Fast-forward to the real stage-clear animation, then let the app
    // decide when it is safe to show the draft and enter the next stage.
    await page.evaluate(() => {
      round.players[0].immune = 120;
      for (let i = 0; i < 1000 && !round.adventure.clear; i++) {
        for (const m of round.monsters) {
          round.blasts.push({x:Math.floor(m.x), y:Math.floor(m.y), owner:0, edges:0, ttl:.06});
        }
        round.update(.1);
      }
      if (!round.adventure.clear) throw Error('Missing stage clear');
    });
    const retry = page.locator('#asset-retry');
    await retry.waitFor({state:'visible'});
    assert.equal(await page.evaluate(() => round.map), 'sakura');
    assert(await page.locator('#power-dialog').isHidden());
    blocked = false;
    await retry.click();
    await page.locator('#power-dialog [data-power="echo"]').click();
    assert.deepEqual(await page.evaluate(() => [round.map, round.adventure.wave, round.players[0].powers]),
      ['harbor', 2, ['echo']]);
    assert(!png.has('sea-dragon.webp') && !png.has('monsters.webp'));
  } finally { await page.close(); }
}

async function run() {
  let browser;
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const origin = 'http://127.0.0.1:' + server.address().port;
    browser = await browsers[process.argv[2] || 'chromium'].launch();
    await check(browser, origin, {width:1100,height:680}, 'cast.webp', '角色');
    await check(browser, origin, {width:390,height:844}, 'breaker-mobile.webp', '界面');
    for(const file of ['style.css','match.css','splash.css'])await checkFileRetry(browser, origin, file, /样式/);
    await checkFileRetry(browser, origin, 'app.js', /程序/);
    await checkDeferredArt(browser, origin);
    await checkStageRetry(browser, origin);
    console.log(browser.browserType().name() + ': startup, script isolation, on-demand maps, retry and fallback passed');
  } finally {
    if (browser) await browser.close();
    server.closeAllConnections();
    server.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
