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

async function healingIcon(page, name) {
  const guide = page.locator('#guide-items .guide-item').filter({has:page.locator('b',{hasText:name})});
  assert.deepEqual(await guide.locator('b').allTextContents(),[name]);
  const icon = await guide.locator('canvas').evaluate(canvas=>canvas.toDataURL());
  assert.equal(await page.locator('#inventory [data-item="needle"] span').textContent(),name);
  const seats = await page.locator('#roster .player').count();
  assert.deepEqual(await page.locator('.pickup-row [data-item="needle"] .pickup-name').allTextContents(),Array(seats).fill(name));
  const slots = page.locator(':is(#roster .rack, .pickup-row, #inventory) [data-item="needle"] canvas');
  assert.equal(await slots.count(),2*seats+1);
  assert(await slots.evaluateAll((nodes,expected)=>nodes.every(c=>c.toDataURL()===expected),icon),
    'Every seat and the bag should match the guide icon for '+name);
  return icon;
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
    await setup.waitFor({state:'hidden'});
    assert(await page.locator('#adventure-stage').isVisible());
    const playerNames=pair?['卷卷','一一']:['卷卷'];
    assert.deepEqual(await page.locator('#roster .player small').allInnerTexts(),playerNames);
    const hearts = page.locator('#roster .life-hearts canvas');
    assert.equal(await hearts.count(), pair ? 6 : 3);
    assert.equal(await page.locator('#roster .life-hearts .empty').count(), 0);
    await advance(93);
    // A heart is consumed on contact, including when all hearts are full.
    const picker=pair ? 1 : 0;
    const card=page.locator('#roster .player[data-seat="'+picker+'"]');
    const slots=page.locator('.pickup-row[data-seat="'+picker+'"] [data-item="needle"], '+
      '#roster .player[data-seat="'+picker+'"] .rack [data-item="needle"]');
    await page.evaluate(id => { round.players[id].hp=2; }, picker);
    await advance(1);
    assert.equal(await page.locator('#roster .life-hearts .empty').count(), 1);
    for(const hp of [2,3]){
      await page.evaluate(id=>{
        const p=round.players[id];
        round.items.unshift({x:Math.floor(p.x),y:Math.floor(p.y),type:'needle'});
      },picker);
      await advance(1);
      assert.deepEqual(await page.evaluate(id=>{
        const p=round.players[id];
        const onFloor=round.items.some(item=>item.type==='needle' &&
          item.x===Math.floor(p.x) && item.y===Math.floor(p.y));
        return [p.hp,p.needles,onFloor];
      },picker),[3,0,false],'Picking up a needle at '+hp+' hearts');
      assert.equal(await card.locator('.life-hearts .empty').count(),0);
      assert.deepEqual(await slots.evaluateAll(nodes=>nodes.map(el=>[el.dataset.count,el.querySelector('b').textContent])),
        [['0','0'],['0','0']]);
    }
    await card.click();
    const heart = await healingIcon(page,'红心');
    assert.equal(heart,await page.evaluate(()=>{
      const icon=document.createElement('canvas');
      icon.width=icon.height=64;
      HudArt.draw(icon.getContext('2d'),'heart',0,0,64);
      return icon.toDataURL();
    }),'The healing pickup should use the life meter artwork');
    assert.equal(await page.locator('#inventory [data-item="needle"] b').textContent(),'0');
    await page.locator('[data-close="bag-dialog"]').click();
    await page.locator('body[data-phase="playing"]').waitFor();
    await page.evaluate(id=>{
      const p=round.players[id];
      round.blasts.push({x:Math.floor(p.x),y:Math.floor(p.y),owner:id,ttl:.06,edges:0});
    },picker);
    await advance(3);
    assert.equal(await page.evaluate(id=>round.players[id].hp,picker),2,'No stored heal after a full-health pickup');
    assert.equal(await card.locator('.life-hearts .empty').count(),1);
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
    await page.locator('#field-pause').click();
    await page.locator('#back-lobby').click();
    await page.locator('[data-play-mode="battle"]').click();
    await setup.locator('#play-start').click();
    await setup.waitFor({state:'hidden'});
    await page.locator('#roster .player').first().click();
    const needle = await healingIcon(page,'自救针');
    assert(heart!==needle,'Switching to battle should restore the needle artwork');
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
