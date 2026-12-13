'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {once} = require('node:events');
const browsers = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const {server} = require('../server.cjs');

async function exercise(browser, url, duo) {
  const page = await browser.newPage({
    viewport:duo ? {width:1280,height:800} : {width:390,height:844},
    isMobile:!duo, hasTouch:!duo, offline:!duo, reducedMotion:'reduce',
  });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const dialog = page.locator('#power-dialog');
  const shot = async name => {
    if (process.env.SCREENSHOT_DIR) await page.screenshot({path:path.join(process.env.SCREENSHOT_DIR,name+(duo?'-duo':'-solo')+'.png')});
  };
  const step = frames => page.evaluate(n => {for(let i=0;i<n;i++) window.tick();}, frames);
  const finishMinions = () => page.evaluate(() => {
    // Use the normal kill, reinforcement and end-of-wave logic; seed short
    // water jets under the minions to keep this focused on player interaction.
    for(const p of round.players)p.immune=120;
    for(let t=0;t<900 && !round.result;t++){
      if(round.adventure.draft || round.monsters.some(m=>m.kind==='hermit')){
        window.tick();
        return;
      }
      for(const m of round.monsters)round.blasts.push({x:Math.floor(m.x),y:Math.floor(m.y),owner:0,edges:0,ttl:.06});
      round.update(.1);
    }
    throw Error('Did not reach wave reward or boss');
  });
  try {
    await page.addInitScript(()=>{
      window.requestAnimationFrame=fn=>{window.advanceFrame=fn;return 1;};
      let now=0;
      window.tick=()=>window.advanceFrame(now+=1000/60);
    });
    await page.goto(url);
    await page.locator('#loading-art').waitFor({state:'hidden'});
    await page.evaluate(()=>{
      const create=BubbleGame.createGame;
      BubbleGame.createGame=options=>(window.round=create({...options,seed:83}));
    });
    await page.locator('[data-play-mode="adventure"]').click();
    const setup=page.locator('#play-dialog');
    assert.equal(await setup.locator('h2').innerText(),'冒险模式');
    await setup.locator('#play-map-open').click();
    await page.locator('#map-dialog [data-map="garden"]').click();
    await page.locator('#map-dialog').waitFor({state:'hidden'});
    if(duo)await setup.locator('label:has(input[name="play-humans"][value="2"])').click();
    await setup.locator('#play-start').click();
    await setup.waitFor({state:'hidden'});
    assert.match(await page.locator('#wave-number').innerText(),/1\/9 薄荷花园/);
    // The test fast-forwards multiple minutes in one task. Give real image
    // requests a chance to finish as they would during each stage.
    const prefetched=key=>page.waitForFunction(map=>BubbleAssets.has(map,'adventure'),key,{polling:20});
    await prefetched('market');
    await finishMinions();
    assert(await dialog.isVisible());
    const elapsed=await page.evaluate(()=>round.stats.elapsed);
    await step(100);
    assert.equal(await page.evaluate(()=>round.stats.elapsed),elapsed);
    assert.equal(await dialog.locator('button:enabled').count(),3);
    const fits=await dialog.evaluate(el=>{
      const r=el.getBoundingClientRect();
      return r.left>=0 && r.right<=innerWidth && r.top>=0 && r.bottom<=innerHeight && el.scrollHeight<=el.clientHeight+1;
    });
    assert(fits,'All three choices fit the viewport');
    await shot('water-powers');
    if(duo) {
      // A pause/resume may not discard the draft or grant an extra choice.
      await page.keyboard.press('Escape');
      assert(await page.locator('#board-overlay').isVisible());
      await page.locator('#overlay-primary').click();
      await step(1);
      assert(await dialog.isVisible());
      await page.keyboard.press('KeyS');
      await page.keyboard.press('KeyF');
      assert.match(await page.locator('#power-turn').innerText(),/P2/);
      await page.keyboard.press('KeyM');
    } else await dialog.locator('[data-power="echo"]').tap();
    assert(await dialog.isHidden());
    assert.deepEqual(await page.evaluate(()=>round.players.map(p=>p.powers)),duo?[['echo'],['lure']]:[['echo']]);
    assert.equal(await page.evaluate(()=>round.adventure.wave),2);
    assert.match(await page.locator('#wave-number').innerText(),/2\/9 日落集市/);
    await prefetched('reef');
    await finishMinions();
    assert(await dialog.locator('[data-power="echo"]').isDisabled());
    if(duo) {
      await dialog.locator('[data-power="roll"]').dblclick();
      assert(await dialog.isVisible(),'One double click may only pick a skill for P1');
      assert(await dialog.locator('[data-power="lure"]').isDisabled());
      await dialog.locator('[data-power="echo"]').click();
    } else await dialog.locator('[data-power="roll"]').tap();
    assert.equal(await page.evaluate(()=>round.adventure.wave),3);
    assert.match(await page.locator('#wave-number').innerText(),/3\/9 珊瑚浅滩/);
    await prefetched('snow');
    await finishMinions();

    // Stage each tell by the garden wall, then use the actual player controls,
    // fuse, terrain collision and water hit to damage the boss and finish.
    for(let hp=3;hp>0;hp--){
      await page.evaluate(()=>{
        const crab=round.monsters.find(m=>m.kind==='hermit');
        Object.assign(crab,{x:5.5,y:1.5,phase:'stalk',phaseTime:0,target:null,trail:[]});
        Object.assign(round.players[0],{x:1.5,y:1.5});
        if(round.players[1])Object.assign(round.players[1],{x:3.5,y:3.5});
      });
      await step(2);
      assert.match(await page.locator('#wave-kills').innerText(),/避开爪印/);
      if(hp===3)await shot('hermit-warning');
      if(duo)await page.keyboard.press('KeyF');
      else await page.locator('#touch-drop').tap();
      await step(1);
      assert(await page.evaluate(()=>round.bombs.some(b=>b.echo && b.roll)));
      // Escape the blast by moving three tiles along the open western lane.
      await page.keyboard.down(duo?'KeyS':'ArrowDown');
      await step(57);
      await page.keyboard.up(duo?'KeyS':'ArrowDown');
      await step(60);
      assert.match(await page.locator('#wave-kills').innerText(),/击中软腹/);
      if(hp===3)await shot('hermit-stunned');
      await step(110);
      if(hp>1)assert.equal(await page.evaluate(()=>round.monsters.find(m=>m.kind==='hermit').hp),hp-1);
    }
    assert(await dialog.isVisible(),'Defeating the reef boss completes the map and opens the third skill choice');
    for(let seat=0;seat<(duo?2:1);seat++)await dialog.locator('[data-power]:enabled').click();
    assert.match(await page.locator('#wave-number').innerText(),/4\/9 雪松营地/);
    await page.locator('#field-pause').click();
    await page.locator('#practice-restart').click();
    assert.match(await page.locator('#wave-number').innerText(),/1\/9 薄荷花园/);
    assert.deepEqual(await page.evaluate(()=>round.players.map(p=>p.powers)),duo?[[],[]]:[[]]);
    assert.deepEqual(errors,[]);
  } finally {await page.close();}
}

(async()=>{
  let browser;
  try {
    server.listen(0,'127.0.0.1');await once(server,'listening');
    browser=await browsers[process.argv[2] || 'chromium'].launch();
    await exercise(browser,'http://127.0.0.1:'+server.address().port,true);
    await exercise(browser,pathToFileURL(path.join(__dirname,'../泡泡大作战.html')).href,false);
    console.log(browser.browserType().name()+': first three maps, solo and co-op skill drafts, hermit warnings, three shell breaks and fresh replay');
  } finally {
    await browser?.close();server.closeAllConnections();server.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
