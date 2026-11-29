// Optional browser regression. Build the offline HTML with package_game.py first.
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function run() {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({offline: true});
    await page.addInitScript(() => {
      window.requestAnimationFrame = callback => { window.advanceGameFrame = callback; return 1; };
    });
    await page.goto(pathToFileURL(path.resolve(__dirname, '../泡泡大作战.html')).href);
    await page.waitForFunction(() => document.getElementById('loading-art').hidden);
    await page.locator('#practice-start').click();
    for (const selector of ['#field-inventory [data-item=power] .pickup-name', '#inventory [data-item=power] span']) {
      assert.equal(await page.locator(selector).textContent(), '炸弹');
    }
    assert.equal(await page.locator('#guide-items').getByText('炸弹', {exact: true}).count(), 1);
    const start = await page.evaluate(() => {
      const stamp = performance.now();
      window.advanceGameFrame(stamp);
      return stamp;
    });
    await page.keyboard.press('Space');
    await page.evaluate(stamp => {
      for (let i = 1; i <= 20; i++) window.advanceGameFrame(stamp + i * 100);
    }, start);
    assert.equal(await page.locator('#clock').textContent(), '00:02', 'Clock at 10 FPS');
    await page.evaluate(stamp => {
      for (let i = 21; i <= 27; i++) window.advanceGameFrame(stamp + i * 100);
    }, start);
    assert.match(await page.locator('#live-player').textContent(), /被水泡困住/, 'Bubble fuse at 10 FPS');
  } finally {
    await browser.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
