'use strict';

const assert = require('node:assert/strict');
const {fork} = require('node:child_process');
const {once} = require('node:events');
const {join} = require('node:path');
const browsers = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function run() {
  const engine = browsers[process.argv[2] || 'chromium'];
  const server = fork(join(__dirname,'../server.cjs'),[], {
    env:{...process.env,PORT:'0',HOST:'127.0.0.1'},silent:true,
  });
  let browser;
  try {
    const [{port}] = await Promise.race([
      once(server,'message'),
      once(server,'exit').then(([code,signal])=>{throw Error('Test server exited before listening: '+(signal || code));}),
    ]);
    const origin = 'http://127.0.0.1:'+port;
    browser = await engine.launch();
    const host = await browser.newPage({viewport:{width:1440,height:900}});
    const guest = await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
    const errors=[];
    for(const page of [host,guest]){
      page.on('pageerror',error=>errors.push(error.message));
      await page.addInitScript(()=>{
        window.addEventListener('DOMContentLoaded',()=>{
          const create=BubbleGame.createGame;
          BubbleGame.createGame=options=>(window.dialogRound=create({...options,seed:43}));
        });
      });
    }
    await host.goto(origin);
    const desktopTrigger = host.locator('#map-open');
    await desktopTrigger.waitFor({state:'visible'});
    const triggerBox = await desktopTrigger.boundingBox();
    assert(triggerBox.y + triggerBox.height <= host.viewportSize().height);
    await desktopTrigger.click();
    const chooser = host.locator('#map-dialog');
    assert.equal(await chooser.locator('.map-tile:visible').count(),10);
    assert.match(await chooser.locator('#map-count').innerText(),/9 张地图 · 1 场首领战/);
    const box = await chooser.boundingBox();
    assert(box.x > host.viewportSize().width / 2);
    if(process.env.SCREENSHOT_DIR) await host.screenshot({path:join(process.env.SCREENSHOT_DIR,engine.name()+'-map-desktop.png')});
    await host.keyboard.press('Escape');
    await chooser.waitFor({state:'hidden'});
    assert(await desktopTrigger.evaluate(el=>el===document.activeElement));
    await desktopTrigger.click();
    await host.mouse.click(box.x-10,box.y+12);
    await chooser.waitFor({state:'hidden'});

    const screenshot=async(page,name)=>{
      if(process.env.SCREENSHOT_DIR)await page.screenshot({path:join(process.env.SCREENSHOT_DIR,engine.name()+'-'+name+'.png')});
    };
    await desktopTrigger.click();
    await chooser.locator('[data-map="harbor"]').click();
    await desktopTrigger.click();
    await chooser.getByRole('button',{name:/深潮龙王/}).click();
    await host.locator('#play-dialog').waitFor({state:'visible'});
    assert.equal(await host.locator('#play-title').innerText(),'冒险模式');
    assert.equal(await host.locator('#play-start').innerText(),'挑战深潮龙王');
    await host.locator('label:has(input[name="play-humans"][value="2"])').click();
    await host.locator('#play-start').click();
    async function assertDragon(page,players){
      assert.deepEqual(await page.evaluate(()=>[
        dialogRound.map,dialogRound.adventure.direct,dialogRound.adventure.final,
        dialogRound.players.length,dialogRound.monsters.map(m=>m.kind)
      ]),['reef',true,true,players,['leviathan']]);
      assert.match(await page.locator('#wave-number').innerText(),/深潮龙王/);
      assert.match(await page.locator('#wave-kills').innerText(),/9\/9/);
    }
    await assertDragon(host,2);
    await host.waitForFunction(()=>dialogRound.stats.elapsed>.5);
    await screenshot(host,'dragon-duo');
    await host.locator('#field-pause').click();
    await host.locator('#practice-restart').click();
    await assertDragon(host,2);
    await host.locator('#field-pause').click();
    await host.locator('#back-lobby').click();
    await host.locator('[data-play-mode="battle"]').click();
    assert.equal(await host.locator('#map-name').innerText(),'海风码头');
    await host.locator('#play-map-open').click();
    assert.equal(await chooser.locator('.map-tile:visible').count(),9);
    assert(await chooser.locator('[data-map="leviathan"]').isHidden());
    await host.keyboard.press('Escape');
    await host.locator('label:has(input[name="play-humans"][value="1"])').click();
    await host.locator('#play-bots').selectOption('0');
    await host.locator('#play-start').click();
    await host.locator('#preferences').click();
    const help=host.locator('#pref-dialog [data-help]');
    await help.focus();
    await help.press('Enter');
    await host.locator('#guide-dialog').waitFor({state:'visible'});
    await host.keyboard.press('Escape');
    await host.locator('#guide-dialog').waitFor({state:'hidden'});
    assert(await host.locator('#pref-dialog').isVisible(),'Closing the guide returns to settings');
    assert.equal(await host.locator('body').getAttribute('data-phase'),'paused');
    assert(await help.evaluate(el=>el===document.activeElement));
    await host.locator('[data-close="pref-dialog"]').click();
    await host.waitForFunction(()=>document.body.dataset.phase==='playing');
    await host.locator('#emote-toggle').click();
    await host.keyboard.press('Escape');
    assert(await host.locator('#board').evaluate(el=>el===document.activeElement));
    await host.keyboard.press('Space');
    await host.waitForFunction(()=>dialogRound.bombs.length===1);
    assert(await host.locator('#emote-menu').isHidden());

    await guest.goto(origin);
    await guest.locator('#map-open').click();
    const guestChooser = guest.locator('#map-dialog');
    const phoneBounds = await guestChooser.boundingBox();
    assert(phoneBounds.x >= 0 && phoneBounds.x + phoneBounds.width <= guest.viewportSize().width);
    await screenshot(guest,'map-phone');
    await guestChooser.locator('[data-map="reef"]').click();
    await guestChooser.waitFor({state:'hidden'});
    assert.equal(await guest.locator('#map-name').textContent(),'珊瑚浅滩');
    await guest.locator('[data-play-mode="adventure"]').click();
    await guest.locator('#play-map-open').click();
    await guestChooser.locator('[data-map="leviathan"]').click();
    await guest.locator('#play-dialog').waitFor({state:'visible'});
    assert(await guest.locator('#play-human-options').isHidden());
    await guest.locator('#play-start').click();
    await assertDragon(guest,1);
    await guest.waitForFunction(()=>dialogRound.stats.elapsed>.5);
    await screenshot(guest,'dragon-phone');
    // At this exact position the old foreground sprite completely hid the
    // warning. Compare rendered pixels in the targeted cell, not the HUD.
    const overlap=await guest.evaluate(()=>{
      const round=BubbleGame.createGame({mode:'adventure',map:'leviathan',countdown:0,seed:20});
      for(let i=0;i<111;i++)round.update(1/60,[i<40?{dx:1}:i<90?{dy:-1}:{}]);
      const boss=round.monsters[0], target=boss.anchors[0], cells=boss.attackTiles;
      const field=WorldArt.layout(round), view=WorldArt.adventureView(round,field);
      const canvas=document.createElement('canvas');
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      function pixels(reducedMotion,tiles){
        boss.attackTiles=tiles;
        BubbleArt.drawBoard(canvas,round,{time:round.stats.elapsed,reducedMotion});
        return ctx.getImageData(field.left+target.x*field.tileWidth-view.x,
          field.top+target.y*field.tileHeight-view.y,field.tileWidth,field.tileHeight).data;
      }
      const visible=[false,true].map(reduced=>{
        const before=pixels(reduced,[]), after=pixels(reduced,cells);
        return after.filter((value,i)=>Math.abs(before[i]-value)>30).length>100;
      });
      const hp=round.players[0].hp;
      for(let i=0;i<75;i++)round.update(1/60);
      return [visible,hp,round.players[0].hp];
    });
    assert.deepEqual(overlap,[[true,true],3,2]);
    assert.deepEqual(errors,[]);
    console.log(engine.name()+': map selection, direct solo/co-op boss and restart, battle map fallback, nested dialogs and focus');
  } finally {
    await browser?.close();
    server.kill();
  }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
