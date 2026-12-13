'use strict';

// Exercise trusted touch and cancellation in Chromium, plus native WebKit taps and mobile layout.
const assert = require('node:assert/strict');
const {once} = require('node:events');
const {fork} = require('node:child_process');
const path = require('node:path');
const {chromium,webkit} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function checkSystemButtons(page) {
  const sound=page.locator('#sound-toggle');
  const soundIcon=()=>sound.locator('canvas').evaluate(canvas=>canvas.toDataURL());
  const audible=await soundIcon();
  await page.getByRole('button',{name:'关闭游戏声音',exact:true}).tap();
  assert.equal(await sound.getAttribute('aria-pressed'),'false');
  assert.notEqual(await soundIcon(),audible,'Mute has a distinct symbol');
  await page.getByRole('button',{name:'开启游戏声音',exact:true}).tap();
  assert.equal(await sound.getAttribute('aria-pressed'),'true');
  assert.equal(await soundIcon(),audible);

  const emotes=page.getByRole('button',{name:'发送表情',exact:true});
  await emotes.tap();
  assert.equal(await emotes.getAttribute('aria-expanded'),'true');
  await page.locator('#emote-menu').getByRole('button',{name:'你好',exact:true}).tap();
  assert.equal(await emotes.getAttribute('aria-expanded'),'false');
  assert.match(await page.locator('#announce').textContent(),/你好/);

  await page.getByRole('button',{name:'游戏设置',exact:true}).tap();
  const settings=page.getByRole('dialog',{name:'游戏设置'});
  assert(await settings.isVisible());
  await settings.getByRole('button',{name:'关闭游戏设置'}).tap();
  assert(await settings.isHidden());
}

// A phone has one tappable card per seat. Check the contents as well as the
// page bounds, since a clipped counter could otherwise go unnoticed.
function inspectPortrait(seats) {
  const issues=[];
  const box=el=>el.getBoundingClientRect();
  const cards=[...document.querySelectorAll('#roster .player')];
  if(cards.length!==seats || box(document.querySelector('#field-inventory')).width)issues.push('duplicate/missing seats');
  if(document.documentElement.scrollHeight>innerHeight || document.documentElement.scrollWidth>innerWidth)issues.push('overflow');
  if(box(document.querySelector('[data-move=down]')).bottom>innerHeight-11)issues.push('down key');
  const tools=[...document.querySelectorAll('#field-pause,.system-btn')].map(box);
  const score=box(document.querySelector('#scoreboard'));
  if(tools.length!==4 || tools.some(r=>r.width<44 || r.height<44 || r.top<0 || r.bottom>50 ||
     (r.right>score.left && r.left<score.right)))issues.push('top bar');
  for(const card of cards) {
    const r=box(card);
    const counters=card.querySelectorAll('.rack .pickup-slot b');
    if(counters.length!==5)issues.push('missing inventory');
    for(const child of card.querySelectorAll('canvas,small,b,.picked')) {
      const c=box(child);
      if(!c.width || c.left<r.left || c.right>r.right || c.top<r.top || c.bottom>r.bottom)issues.push('clipped '+child.tagName);
    }
  }
  return issues;
}

async function checkSeats(page,viewport) {
  const field=page.locator('#board');
  const leave=async()=>{
    const before=await field.boundingBox();
    await page.locator('#field-pause').tap();
    assert.deepEqual(await field.boundingBox(),before,'Pausing keeps the field in place');
    await page.locator('#back-lobby').tap();
  };
  assert.deepEqual(await page.evaluate(inspectPortrait,1),[]);
  if(viewport.width!==320 && viewport.width!==390)return;
  for(const [mode,seats] of [['battle',2],['battle',3],['adventure',1],['teams',4]]) {
    await leave();
    await page.locator('[data-play-mode='+mode+']').tap();
    if(mode==='battle')await page.locator('#play-bots').selectOption(String(seats-1));
    await page.locator('#play-start').tap();
    await page.waitForFunction(()=>document.body.dataset.phase==='playing');
    const card=page.locator('#roster .player').last();
    await page.evaluate(()=>{
      const p=phoneGame.players.at(-1);
      // History is intentionally different from the usable amounts.
      for(const type of BubbleGame.itemTypes)p.pickups[type]=10;
      p.items=50;
      Object.assign(p,{capacity:5,power:8,speed:5.6,shield:6});
      if(!phoneGame.adventure)p.needles=12;
    });
    const expected=['5','✓','✓','✓',mode==='adventure'?'0':'12'];
    await card.locator('.rack [data-item="capacity"][data-count="5"]').waitFor();
    assert.deepEqual(await card.locator('.rack b').allInnerTexts(),expected);
    assert.deepEqual(await page.evaluate(inspectPortrait,seats),[],viewport.width+' '+mode+' '+seats);
    if(mode==='adventure')assert.equal(await card.locator('.life-hearts canvas:visible').count(),3);
    if(seats===2 && viewport.width===320) {
      assert((await field.boundingBox()).height>=263);
      await page.setViewportSize({width:viewport.height,height:viewport.width});
      const panel=await page.locator('#field-inventory').boundingBox();
      for(const row of await page.locator('.pickup-row:visible').all()) {
        const r=await row.boundingBox();
        assert(r.x>=panel.x && r.x+r.width<=panel.x+panel.width,'Landscape inventory stays clear of touch controls');
      }
      assert.deepEqual(await page.locator('.pickup-row:visible').last().locator('.pickup-slot b').allInnerTexts(),expected);
      await page.setViewportSize(viewport);
    }
    if(process.env.SCREENSHOT_DIR)await page.screenshot({path:path.join(process.env.SCREENSHOT_DIR,
      page.context().browser().browserType().name()+'-'+viewport.width+'-'+mode+seats+'.png')});
    await card.locator('.rack canvas').first().tap();
    assert.match(await page.locator('#inventory-label').innerText(),new RegExp('P'+seats));
    assert.deepEqual(await page.locator('#inventory b').allInnerTexts(),expected);
    assert.match(await page.locator('#effect-state').innerText(),/护盾剩余/);
    await page.locator('#bag-dialog .close-dialog').tap();
    await page.waitForFunction(()=>document.body.dataset.phase==='playing');
    await page.evaluate(()=>{phoneGame.players.at(-1).shield=0;});
    await card.locator('.rack [data-item="shield"][data-owned="false"]').waitFor();
    assert.deepEqual(await card.locator('.rack b').allInnerTexts(),[...expected.slice(0,3),'–',expected[4]]);
  }
  const before=await field.boundingBox();
  await page.evaluate(()=>{phoneGame.countdown=0;phoneGame.timeLeft=.01;});
  await page.waitForFunction(()=>document.body.dataset.phase==='ended');
  assert.deepEqual(await field.boundingBox(),before,'The result keeps the field in place');
  for(const size of [viewport,{width:viewport.height,height:viewport.width}]) {
    await page.setViewportSize(size);
    const panel=await page.locator('.overlay-card').boundingBox();
    assert(panel.y>=0 && panel.y+panel.height<=size.height,'Result actions fit');
    const rows=await page.locator('#overlay-text.scores span').evaluateAll(items=>
      items.map(item=>item.clientHeight/parseFloat(getComputedStyle(item).lineHeight)));
    assert.equal(rows.length,4);
    assert(rows.every(lines=>lines<1.1),'Each score stays on one line');
  }
}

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
    if (viewport.width===390 || viewport.height===320) await checkSystemButtons(page);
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
    await page.getByRole('button',{name:'自由混战',exact:true}).tap();
    await page.locator('#play-bots').selectOption('0');
    await page.locator('#play-start').tap();
    await page.waitForFunction(()=>document.body.dataset.phase==='playing');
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
    const startX=await page.evaluate(()=>phoneGame.players[0].x);
    await page.keyboard.press('Enter');
    // A full nudge can fit between two Playwright polls. Verify its displacement
    // and subsequent release even when the browser draws only one frame.
    await page.waitForFunction(x=>phoneGame.players[0].x>x && phoneDirection[0]===0,startX);

    if (browser.browserType()===chromium) {
      const cdp=await page.context().newCDPSession(page);
      const point=(box,id)=>({x:box.x+box.width/2,y:box.y+box.height/2,id});
      const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
      const direction=(dx,dy)=>page.waitForFunction(([x,y])=>phoneDirection?.[0]===x && phoneDirection?.[1]===y,[dx,dy]);
      const buttonDepth=()=>page.locator('#touch-drop .drop-art').evaluate(el=>getComputedStyle(el).transform);
      const released=await buttonDepth();
      await touch('touchStart',point(right,1));
      await direction(1,0);
      assert.equal(await page.locator('#dpad .held').getAttribute('data-move'),'right');
      await touch('touchStart',point(right,1),point(drop,2));
      await page.waitForFunction(()=>phoneGame.bombs.length===1);
      assert.notEqual(await buttonDepth(),released,'Dropping with the second thumb depresses the action key');
      await direction(1,0);
      await touch('touchMove',point(down,1),point(drop,2));
      await direction(0,1);
      await touch('touchMove',point({...down,y:left.y},1),point(drop,2));
      await direction(0,0);
      await touch('touchMove',point(left,1),point(drop,2));
      await direction(-1,0);
      await touch('touchCancel');
      await direction(0,0);
      assert.equal(await buttonDepth(),released,'Cancellation releases the action key');
      assert.equal(await page.locator('#dpad .held').count(),0);
      await touch('touchStart',point(up,1));
      await direction(0,-1);
      await touch('touchEnd');
      await direction(0,0);
    } else {
      await page.locator('#touch-drop').tap();
      await page.waitForFunction(()=>phoneGame.bombs.length===1);
    }
    if(viewport.height>viewport.width)await checkSeats(page,viewport);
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
