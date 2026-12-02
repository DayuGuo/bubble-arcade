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
    const guest = await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
    await host.goto(origin);
    const desktopTrigger = host.locator('#map-open');
    await desktopTrigger.waitFor({state:'visible'});
    const triggerBox = await desktopTrigger.boundingBox();
    assert(triggerBox.y + triggerBox.height <= host.viewportSize().height);
    await desktopTrigger.click();
    const chooser = host.locator('#map-dialog');
    assert.equal(await chooser.locator('.map-tile').count(),9);
    const box = await chooser.boundingBox();
    assert(box.x > host.viewportSize().width / 2);
    if(process.env.SCREENSHOT_DIR) await host.screenshot({path:join(process.env.SCREENSHOT_DIR,engine.name()+'-map-desktop.png')});
    await host.keyboard.press('Escape');
    await chooser.waitFor({state:'hidden'});
    assert(await desktopTrigger.evaluate(el=>el===document.activeElement));
    await desktopTrigger.click();
    await host.mouse.click(box.x-10,box.y+12);
    await chooser.waitFor({state:'hidden'});

    await host.evaluate(()=>{
      const create=BubbleGame.createGame;
      BubbleGame.createGame=options=>(window.dialogRound=create(options));
    });
    await host.locator('[data-play-mode="battle"]').click();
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
    await guestChooser.locator('[data-map="reef"]').click();
    await guestChooser.waitFor({state:'hidden'});
    assert.equal(await guest.locator('#map-name').textContent(),'珊瑚浅滩');
    console.log(engine.name()+': map selection, nested guide pause and keyboard focus after emotes');
  } finally {
    await browser?.close();
    server.kill();
  }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
