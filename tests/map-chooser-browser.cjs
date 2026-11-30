'use strict';

const assert = require('node:assert/strict');
const {fork} = require('node:child_process');
const {once} = require('node:events');
const {join} = require('node:path');
const browsers = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function run() {
  const engine = browsers[process.argv[2] || 'chromium'];
  const server = fork(join(__dirname,'../server.cjs'),[], {
    env:{...process.env,PORT:'0',HOST:'127.0.0.1',BUBBLE_LAN_HOST:'1'},silent:true,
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

    await host.locator('#settings-open').click();
    await host.locator('#room-map-open').click();
    await chooser.locator('[data-map="reef"]').click();
    assert(await host.locator('#room-panel').isVisible());
    assert.equal(await host.locator('#map-name').textContent(),'珊瑚浅滩');
    await host.locator('#start').click();
    await host.waitForFunction(()=>window.BubbleNet?.state?.map==='reef');
    const code = await host.evaluate(()=>BubbleNet.session.code);
    await guest.goto(origin+'/?room='+code);
    await guest.waitForFunction(()=>window.BubbleNet?.state?.map==='reef');
    await guest.locator('#room-map-open').click();
    const guestChooser = guest.locator('#map-dialog');
    assert.equal(await guestChooser.locator('.map-tile:disabled').count(),9);
    assert(await guest.locator('#map-permission').isVisible());
    if(process.env.SCREENSHOT_DIR) await guest.screenshot({path:join(process.env.SCREENSHOT_DIR,engine.name()+'-map-mobile.png')});
    const phoneBounds = await guestChooser.boundingBox();
    assert(phoneBounds.x >= 0 && phoneBounds.x + phoneBounds.width <= guest.viewportSize().width);
    await host.locator('#room-map-open').click();
    await chooser.locator('[data-map="snow"]').click();
    await guest.waitForFunction(()=>document.querySelector('.map-tile[data-map="snow"]').getAttribute('aria-pressed')==='true');
    await host.locator('#start').click();
    await guest.waitForFunction(()=>document.body.dataset.phase==='playing');
    assert(await guestChooser.isHidden());
    assert(await guest.locator('#map-open').isHidden());
    console.log(engine.name()+': nine map previews, keyboard/backdrop dismissal, settings return, synced host selection, read-only guest and clean kickoff.');
  } finally {
    await browser?.close();
    server.kill();
  }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
