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

async function checkStylesheetRetry(browser, origin) {
  const page = await browser.newPage();
  try {
    await page.route('**/style.css', route =>
      route.fulfill({status:503, contentType:'text/plain', body:'Unavailable'}), {times:1});
    await page.goto(origin);
    assert(await page.locator('#lobby').evaluate(el => el.inert));
    assert.match(await page.locator('#loading-status').innerText(), /样式/);
    await page.locator('#retry-art').click();
    await page.locator('#loading-art').waitFor({state:'hidden'});
    await page.locator('[data-play-mode="battle"]').click();
    assert(await page.locator('#play-dialog').isVisible());
  } finally { await page.close(); }
}

async function run() {
  let browser;
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const origin = 'http://127.0.0.1:' + server.address().port;
    browser = await browsers[process.argv[2] || 'chromium'].launch();
    await check(browser, origin, {width:1100,height:680}, 'actors.png', '角色');
    await check(browser, origin, {width:390,height:844}, 'hud-dpad.png', '界面');
    await checkStylesheetRetry(browser, origin);
    console.log(browser.browserType().name() + ': first load, failed asset and retry passed on desktop and phone');
  } finally {
    if (browser) await browser.close();
    server.closeAllConnections();
    server.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
