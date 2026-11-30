'use strict';

// Exercise trusted touch and cancellation in Chromium, plus native WebKit taps and mobile layout.
const assert = require('node:assert/strict');
const {once} = require('node:events');
const {fork} = require('node:child_process');
const path = require('node:path');
const {chromium,webkit} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function checkPhone(browser, viewport, origin) {
  const page = await browser.newPage({viewport, isMobile:true, hasTouch:true});
  page.setDefaultTimeout(8000);
  try {
    await page.goto(origin);
    await page.waitForFunction(()=>document.getElementById('loading-art').hidden);
    const inView = box => box.x>=0 && box.y>=0 &&
      box.x+box.width<=viewport.width+1 && box.y+box.height<=viewport.height+1;
    for (const button of await page.locator('.ready-actions button:visible').all()) {
      assert(inView(await button.boundingBox()), 'Lobby action fits '+JSON.stringify(viewport));
    }
    await page.evaluate(()=>{
      const create=BubbleGame.createGame;
      BubbleGame.createGame=options=>{
        const game=create(options), update=game.update;
        window.phoneGame=game;
        game.update=(dt,inputs)=>{
          window.phoneDirection=[inputs[0].dx,inputs[0].dy];
          return update(dt,inputs);
        };
        return game;
      };
    });
    await page.locator('#practice-start').tap();
    assert(await page.locator('#dpad').evaluate(async pad=>{
      const image=new Image();
      image.src=getComputedStyle(pad).backgroundImage.slice(5,-2);
      await image.decode();
      return image.width===image.height && image.width>0;
    }), 'The integrated D-pad artwork loads');
    const boxes={};
    for (const button of await page.locator('#dpad button').all()) {
      const box=await button.boundingBox();
      assert(inView(box) && box.width>=50 && box.height>=50);
      boxes[await button.getAttribute('data-move')]=box;
    }
    const drop=await page.locator('#touch-drop').boundingBox();
    assert(inView(drop));
    const {up,down,left,right}=boxes;
    assert(up.x===down.x && left.y===right.y);
    assert(up.y+up.height<=left.y && left.y+left.height<=down.y);
    assert(left.x+left.width<=up.x && up.x+up.width<=right.x);
    if (viewport.width>viewport.height) {
      const board=await page.locator('.board-viewport').boundingBox();
      assert(right.x+right.width<=board.x && board.x+board.width<=drop.x,'The two grips leave all tiles clear');
      const clock=await page.locator('.clock').boundingBox(), tools=await page.locator('.system-buttons').boundingBox();
      assert(clock.x+clock.width<=tools.x,'Timer remains visible next to system controls');
    }
    await page.locator('#dpad [data-move=right]').focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(()=>phoneDirection?.[0]===1);
    await page.waitForFunction(()=>phoneDirection?.[0]===0);

    if (browser.browserType()===chromium) {
      const cdp=await page.context().newCDPSession(page);
      const point=(box,id)=>({x:box.x+box.width/2,y:box.y+box.height/2,id});
      const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
      const direction=(dx,dy)=>page.waitForFunction(([x,y])=>phoneDirection?.[0]===x && phoneDirection?.[1]===y,[dx,dy]);
      await touch('touchStart',point(right,1));
      await direction(1,0);
      assert.equal(await page.locator('#dpad .held').getAttribute('data-move'),'right');
      await touch('touchStart',point(right,1),point(drop,2));
      await page.waitForFunction(()=>phoneGame.bombs.length===1);
      await direction(1,0);
      await touch('touchMove',point(down,1),point(drop,2));
      await direction(0,1);
      await touch('touchMove',point({...down,y:left.y},1),point(drop,2));
      await direction(0,0);
      await touch('touchMove',point(left,1),point(drop,2));
      await direction(-1,0);
      await touch('touchCancel');
      await direction(0,0);
      assert.equal(await page.locator('#dpad .held').count(),0);
      await touch('touchStart',point(up,1));
      await direction(0,-1);
      await touch('touchEnd');
      await direction(0,0);
    } else {
      await page.locator('#touch-drop').tap();
      await page.waitForFunction(()=>phoneGame.bombs.length===1);
    }
  } finally { await page.close(); }
}

(async()=>{
  const server=fork(path.resolve(__dirname,'../server.cjs'),[],{
    env:{...process.env,HOST:'127.0.0.1',PORT:'0'},stdio:['ignore','ignore','inherit','ipc']});
  try {
    const [{port}]=await Promise.race([once(server,'message'),once(server,'exit').then(()=>{throw Error('Game server did not start');})]);
    const engines={chromium,webkit};
    for (const name of (process.argv[2]?[process.argv[2]]:Object.keys(engines))) {
      const engine=engines[name];
      const browser=await engine.launch();
      try {
        for (const [width,height] of [[320,568],[360,640],[390,844],[412,915],[568,320],[844,390]]) {
          await checkPhone(browser,{width,height},'http://127.0.0.1:'+port);
        }
      } finally { await browser.close(); }
      console.log(engine.name()+': phone controls passed in six viewports');
    }
  } finally { server.kill(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
