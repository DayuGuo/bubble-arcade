'use strict';

// Build the standalone HTML with package_game.py before running this check.
const assert = require('node:assert/strict');
const {fork} = require('node:child_process');
const {once} = require('node:events');
const {mkdir} = require('node:fs/promises');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium,webkit,devices} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const root = path.resolve(__dirname,'..');
const desktop = {viewport:{width:1280,height:800}};
const output = process.env.SCREENSHOT_DIR;

async function hiddenOnNonDesktop(browser, origin) {
  for (const options of [devices['iPhone 13'], devices['Pixel 7'], devices['iPad (gen 7)']]) {
    const page = await browser.newPage(options);
    try {
      await page.goto(origin);
      await page.locator('#loading-art').waitFor({state:'hidden'});
      await page.locator('[data-play-mode="battle"]').click();
      const secondPlayer=page.locator('input[name="play-humans"][value="2"]');
      assert(await secondPlayer.isDisabled() || await secondPlayer.isHidden());
      await page.keyboard.press('Escape');
      await page.locator('#preferences').click();
      assert(await page.locator('#duo-bindings').isHidden());
    } finally { await page.close(); }
  }
}

async function rebind(page, offline) {
  await page.locator('#preferences').click();
  const settings=page.locator('#pref-dialog');
  const first=settings.locator('[data-bind-seat="0"]'), second=settings.locator('[data-bind-seat="1"]');
  const hint=settings.locator('#duo-bind-hint');
  await first.click();
  await first.press('KeyW');
  assert.match(await hint.innerText(),/移动/);
  await first.press('KeyM');
  assert.match(await hint.innerText(),/另一位玩家/);
  await first.press('Shift+KeyJ');
  assert.match(await hint.innerText(),/单个按键/);
  await first.press('Escape');
  assert(await settings.isVisible());
  assert.equal(await first.locator('kbd').innerText(),'F');
  await first.click();
  await first.press('Space');
  await second.click();
  await page.keyboard.down('Enter');
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  assert.equal(await second.getAttribute('aria-pressed'),'false','Holding Enter must not reopen capture');
  assert.equal(await first.locator('kbd').innerText(),'空格');
  assert.equal(await second.locator('kbd').innerText(),'回车');
  await settings.locator('[data-close]').click();
  if (!offline) {
    await page.reload();
    await page.locator('#loading-art').waitFor({state:'hidden'});
  }
}

async function play(browser, url, mode) {
  const offline = url.startsWith('file:');
  const page = await browser.newPage({...desktop,offline});
  const posts = [], errors = [];
  page.on('request',request=>{
    if (request.method()==='POST' && new URL(request.url()).pathname.startsWith('/api/rooms')) posts.push(request.url());
  });
  page.on('pageerror',error=>errors.push(error.message));
  try {
    await page.addInitScript(()=>{
      window.requestAnimationFrame = callback => { window.nextGameFrame=callback; return 1; };
    });
    await page.goto(url);
    await page.locator('#loading-art').waitFor({state:'hidden'});
    const custom=offline || mode==='duo';
    const [first,second]=custom?['Space','Enter']:['KeyF','KeyM'];
    if (custom) await rebind(page,offline);
    // Give each human one needle so both bindings can be exercised after a real blast.
    await page.evaluate(()=>{
      const create = BubbleGame.createGame;
      BubbleGame.createGame = options=>{
        const game = create(options);
        for (const p of game.players) if (!p.bot) p.needles=1;
        window.keyboardGame=game;
        return game;
      };
    });
    await page.getByRole('button',{name:mode==='duo'?'组队 2v2':'自由混战',exact:true}).click();
    const dialog=page.locator('#play-dialog');
    await dialog.locator('label:has(input[name="play-humans"][value="2"])').click();
    if (mode!=='duo') await dialog.locator('#play-bots').selectOption('0');
    await dialog.locator('#play-start').click();
    assert(await dialog.isHidden());
    if (custom) assert.match(await page.locator('#board').getAttribute('aria-label'),/空格.*回车/);
    await page.locator('#board').focus();
    const step = frames => page.evaluate(n=>{
      window.frameTime ??= performance.now();
      for(let i=0;i<n;i++) window.nextGameFrame(window.frameTime+=1000/60);
    },frames);
    await step(185);
    const opening=await page.evaluate(()=>({mode:keyboardGame.mode,countdown:keyboardGame.countdown,
      players:keyboardGame.players.map(p=>[p.team,p.bot]),x:keyboardGame.players.map(p=>p.x)}));
    assert.equal(opening.countdown,0);
    assert.deepEqual(opening.players,mode==='duo'?[[0,false],[0,false],[1,true],[1,true]]:[[0,false],[1,false]]);

    const direction=opening.x[1]<5?'ArrowRight':'ArrowLeft';
    await page.keyboard.down('KeyD');
    await page.keyboard.down(direction);
    await step(12);
    const moved=await page.evaluate(()=>keyboardGame.players.map(p=>p.x));
    assert(moved[0]>opening.x[0]+.4);
    assert(direction==='ArrowRight'?moved[1]>opening.x[1]+.4:moved[1]<opening.x[1]-.4);
    await page.keyboard.up('KeyD');
    await page.keyboard.up(direction);
    const owners=()=>page.evaluate(()=>keyboardGame.bombs.filter(b=>b.owner===0||b.owner===1).map(b=>b.owner));
    if (custom) {
      await page.keyboard.press('KeyF');
      await page.keyboard.press('KeyM');
      await step(1);
      assert.deepEqual(await owners(),[],'Replaced action keys are inactive');
    }
    if (mode==='duo') {
      await page.keyboard.down(first);
      await page.keyboard.down(second);
      await step(1);
      await page.keyboard.up(first);
      await page.keyboard.up(second);
    } else {
      await page.keyboard.press(first);
      await step(1);
      assert.deepEqual(await owners(),[0]);
      await page.keyboard.press(second);
      await step(1);
    }
    assert.deepEqual(await owners(),[0,1]);
    await step(50);
    if (output && !offline) await page.screenshot({path:path.join(output,browser.browserType().name()+'-keyboard-'+mode+'.png')});
    await step(102);
    const humanStates=()=>page.evaluate(()=>keyboardGame.players.slice(0,2).map(p=>[p.trapped>0,p.needles]));
    assert.deepEqual(await humanStates(),[[true,1],[true,1]]);
    await page.keyboard.press(second);
    await step(1);
    assert.deepEqual(await humanStates(),[[true,1],[false,0]],'P2 uses their own rescue key');
    await page.keyboard.press(first);
    await step(1);
    assert.deepEqual(await humanStates(),[[false,0],[false,0]],'P1 uses their own rescue key');
    assert.deepEqual(await owners(),[],'Rescue does not also place a bubble');
    if(custom){
      const phase=()=>page.locator('body').getAttribute('data-phase');
      const focus=()=>page.evaluate(()=>document.activeElement.id);
      for(const key of ['Enter','NumpadEnter','Space']){
        await page.keyboard.down(key);
        await page.keyboard.press('Escape');
        await page.keyboard.down(key);
        await page.keyboard.up(key);
        assert.equal(await phase(),'paused',key+' repeat cannot resume a paused match');
        assert.equal(await focus(),'overlay-primary');
        await page.keyboard.press('Shift+Tab');
        assert.equal(await focus(),'back-lobby');
        await page.keyboard.press('Tab');
        assert.equal(await focus(),'overlay-primary');
        await page.keyboard.press(key);
        assert.equal(await focus(),'board');
        await page.evaluate(()=>{keyboardGame.countdown=0;keyboardGame.timeLeft=.01;});
        await page.keyboard.down(key);
        await step(2);
        await page.keyboard.down(key);
        await page.keyboard.up(key);
        assert.equal(await phase(),'ended',key+' repeat cannot skip the result');
        assert.equal(await focus(),'overlay-primary');
        await page.keyboard.press(key);
        assert.equal(await phase(),'playing');
      }
      if(mode==='duo'){
        await page.evaluate(()=>{keyboardGame.countdown=0;keyboardGame.players[0].alive=false;});
        await step(1);
        assert(await page.locator('#spectate').isHidden(),'P2 is still in the match');
      }
    }
    assert.equal(await page.evaluate(()=>typeof window.BubbleNet),'undefined');
    assert.deepEqual(posts,[],'A shared keyboard round sends no room actions');
    assert.deepEqual(errors,[]);
  } finally { await page.close(); }
}

(async()=>{
  if (output) await mkdir(output,{recursive:true});
  const server=fork(path.join(root,'server.cjs'),[],{
    env:{...process.env,HOST:'127.0.0.1',PORT:'0'},stdio:['ignore','ignore','inherit','ipc'],
  });
  try {
    const [{port}]=await Promise.race([once(server,'message'),once(server,'exit').then(()=>{throw Error('Local server failed to start');})]);
    const origin='http://127.0.0.1:'+port;
    const file=pathToFileURL(path.join(root,'泡泡大作战.html')).href;
    const engines={chromium,webkit};
    for (const name of process.argv[2]?[process.argv[2]]:Object.keys(engines)) {
      const browser=await engines[name].launch();
      try {
        await hiddenOnNonDesktop(browser,origin);
        await play(browser,origin,'versus');
        await play(browser,origin,'duo');
        await play(browser,file,'versus');
      } finally { await browser.close(); }
      console.log(name+': desktop two-player movement, bubble and rescue bindings passed in 1v1, co-op and offline play');
    }
  } finally { server.kill(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
