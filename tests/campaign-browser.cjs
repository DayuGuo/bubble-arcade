'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const browsers = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function verify(browser, touch) {
  const page = await browser.newPage({
    offline:true, reducedMotion:'reduce', isMobile:touch, hasTouch:touch,
    viewport:touch ? {width:390,height:844} : {width:1280,height:800},
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const capture = async name => {
    if (process.env.SCREENSHOT_DIR) {
      await page.screenshot({path:path.join(process.env.SCREENSHOT_DIR, name + (touch ? '-phone' : '-desktop') + '.png')});
    }
  };
  try {
    await page.addInitScript(() => {
      let stamp = 0;
      window.requestAnimationFrame = callback => { window.campaignFrame = callback; return 1; };
      window.paintFrame = () => window.campaignFrame(stamp += 1000 / 60);
    });
    await page.goto(pathToFileURL(path.join(__dirname,'../泡泡大作战.html')).href);
    await page.locator('#loading-art').waitFor({state:'hidden'});
    await page.evaluate(() => {
      const create = BubbleGame.createGame;
      BubbleGame.createGame = options => (window.round = create({...options,seed:81}));
    });
    assert.deepEqual(await page.locator('[data-play-mode]').allTextContents(), ['自由混战','组队 2v2','冒险模式']);
    await capture('home');
    // Start at the second biome to exercise wrapping around the entire route.
    await page.locator('#map-open').click();
    await page.locator('[data-map="harbor"]').click();
    await page.locator('[data-play-mode="adventure"]').click();
    if (!touch) await page.locator('label:has(input[name="play-humans"][value="2"])').click();
    await page.locator('#play-start').click();
    const route = ['harbor','garden','market','reef','snow','ruins','orchard','lava','sakura'];
    for (const [index, map] of route.entries()) {
      const visited = await page.evaluate(key => {
        const run = round.adventure;
        if (round.map !== key || run.final) throw Error('Unexpected stage ' + round.map);
        const kinds = new Set();
        // Stage short water hits under the minions. Keep the regular spawning,
        // score, power-choice and map transitions, including all nine HUDs.
        for (let i=0; i<1000; i++) {
          for (const m of round.monsters) {
            kinds.add(m.kind);
            if (m.kind === 'hermit') Object.assign(m,{phase:'stunned',phaseTime:1,hitThisCrash:false});
            round.blasts.push({x:Math.floor(m.x),y:Math.floor(m.y),owner:0,edges:0,ttl:.09});
          }
          round.update(.1);
          if (run.final || run.draft || round.map !== key) break;
        }
        window.paintFrame();
        return {kinds:[...kinds],final:run.final,draft:!!run.draft,won:!!round.result};
      }, map);
      assert(visited.kinds.includes(map), 'The current biome must spawn its own monster');
      assert.equal(visited.kinds.includes('hermit'), map === 'reef');
      assert.equal(visited.final, index === route.length-1);
      assert.equal(visited.won,false);
      assert.equal(visited.draft,index<3);
      if (visited.draft) {
        for (let i=0; i<(touch ? 1 : 2); i++) {
          await page.locator('#power-dialog [data-power]:enabled').first().click();
        }
        await page.evaluate(() => window.paintFrame());
      }
      if (!visited.final) assert.match(await page.locator('#wave-number').innerText(), new RegExp((index+2) + '/9'));
    }

    assert.match(await page.locator('#wave-number').innerText(), /深潮龙王/);
    assert.match(await page.locator('#wave-kills').innerText(), /6\s*\/\s*6/);
    // Keep the test party alive while watching several full attack cycles.
    // Each hit is resolved by the normal water collision and boss cooldown.
    await page.evaluate(() => {
      for (const p of round.players) p.immune=120;
      window.watchTide = (attack, second = false) => {
        for (let i=0; i<1000; i++) {
          const boss = round.monsters[0];
          if (boss?.phase === 'warn' && boss.attack === attack && boss.secondPulse === second && boss.attackTiles.length) {
            window.paintFrame(); return;
          }
          round.update(.05);
        }
        throw Error('Missing tide warning ' + attack);
      };
      window.hitDragon = () => {
        const m = round.monsters[0];
        round.blasts.push({x:Math.floor(m.x),y:Math.floor(m.y),owner:0,edges:0,ttl:.08});
        round.update(.8); window.paintFrame();
      };
      window.dodgeTide = () => {
        // Step out after the warning locks. The tide stays at the original tiles.
        round.update(.35, {0:{dx:-1},1:{dx:1}});
        round.update(.35, {0:{dy:-1},1:{dy:1}});
        window.paintFrame();
      };
      window.watchTide('cross');
      window.dodgeTide();
    });
    await capture('dragon');
    await page.evaluate(() => { window.watchTide('ring',true); window.hitDragon(); window.hitDragon(); });
    assert.match(await page.locator('#wave-kills').innerText(), /4\s*\/\s*6/);
    await page.evaluate(() => {
      window.watchTide('undertow'); window.hitDragon(); window.hitDragon();
      window.watchTide('undertow',true);
      window.dodgeTide();
    });
    assert.match(await page.locator('#wave-kills').innerText(), /2\s*\/\s*6/);
    await capture('wounded-dragon');
    await page.evaluate(() => { window.hitDragon(); window.hitDragon(); });
    assert.equal(await page.locator('#overlay-title').innerText(), '冒险通关！');
    assert.deepEqual(errors,[]);
  } finally { await page.close(); }
}

(async () => {
  const browser = await browsers[process.argv[2] || 'chromium'].launch();
  try {
    await verify(browser,false);
    await verify(browser,true);
    console.log('Campaign verified offline on desktop and phone: nine habitats, three drafts, both bosses and final victory.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode=1; });
