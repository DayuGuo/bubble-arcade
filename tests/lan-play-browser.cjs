'use strict';

// Use the same server mode as the installed Mac app. Open a real interface
// for the guest whenever the host has an address to share.
const assert = require('node:assert/strict');
const {fork} = require('node:child_process');
const {once} = require('node:events');
const path = require('node:path');
const browsers = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function run() {
  const engine = browsers[process.argv[2] || 'chromium'];
  const child = fork(path.join(__dirname,'../server.cjs'), [], {
    env:{...process.env,PORT:'0',HOST:'0.0.0.0',LAN_URL:'',PUBLIC_URL:'',BUBBLE_LAN_HOST:'1'},
    stdio:['ignore','ignore','inherit','ipc'],
  });
  const launched=[];
  try {
    const [{port}] = await Promise.race([once(child,'message'),once(child,'exit').then(()=>{
      throw Error('LAN host exited before listening');
    })]);
    for (let i=0; i<2; i++) launched.push(await engine.launch());
    const [host,guest] = await Promise.all(launched.map(browser=>browser.newPage()));
    let signals=0;
    for (const page of [host,guest]) page.on('request',r=>{if (r.url().endsWith('/signal')) signals++;});
    const local='http://127.0.0.1:'+port;
    await host.goto(local);
    await host.locator('#lan-open').click();
    await host.locator('#lan-host-local').click();
    await host.waitForFunction(()=>window.BubbleNet?.session?.code);
    const {inviteUrl,code}=await host.evaluate(()=>BubbleNet.session);
    if (inviteUrl) {
      await host.locator('#lan-invite-help summary').click();
      await host.locator('#copy-lan-check').click();
      const checkUrl = new URL(await host.locator('#invite-link').inputValue());
      assert.equal(checkUrl.origin,new URL(inviteUrl).origin);
      assert.equal(checkUrl.pathname,'/lan-check');
      assert.equal(checkUrl.searchParams.get('room'),code);
      await guest.goto(checkUrl.href);
      assert(await guest.getByRole('heading',{name:'已连到游戏服务器'}).isVisible());
      assert.equal(await guest.getByRole('link').evaluate(a=>a.href),inviteUrl);
      assert.equal(await guest.locator('script,img,link').count(),0);
      assert.equal(await host.evaluate(()=>BubbleNet.state.players.filter(p=>p.connected).length),1);
      await host.locator('#copy-invite').click();
      assert.equal(await host.locator('#invite-link').inputValue(),inviteUrl);
    }
    // Serve the public landing page's static files without contacting a live
    // site. All game traffic must move to the invited host after submission.
    let publicRoomRequests=0;
    await guest.route('https://arcade.example/**',async route=>{
      const {pathname}=new URL(route.request().url());
      if (pathname.startsWith('/api/')) publicRoomRequests++;
      const response=await guest.request.get(local+pathname);
      await route.fulfill({response});
    });
    await guest.goto('https://arcade.example/');
    await guest.locator('#lan-open').click();
    assert(await guest.locator('#lan-host-local').isHidden());
    assert(await guest.locator('#practice-start').isVisible());
    await guest.locator('#lan-address').fill(code);
    await guest.locator('#lan-join-form button').click();
    assert.match(await guest.locator('#lan-error').innerText(),/完整局域网邀请/);
    if (inviteUrl) {
      await guest.locator('#lan-address').fill(inviteUrl);
      await guest.locator('#lan-join-form button').click();
      await guest.waitForURL(inviteUrl);
    } else {
      await guest.goto(local+'/?room='+code);
    }
    await host.waitForFunction(()=>BubbleNet.state.players.filter(p=>p.connected).length===2);
    // Leave P3 empty while P4 is a bot. All clients must agree on seat IDs
    // for the controls, roster, inventory and authoritative game state.
    await host.locator('button[data-bot-seat="3"][data-bot="true"]').click();
    await guest.waitForFunction(()=>BubbleNet.state.players[3].bot);
    await guest.locator('[data-close="room-panel"]').click();
    assert(await guest.locator('#lan-open').isHidden());
    await guest.getByRole('button',{name:'我的房间'}).click();
    await host.locator('#start').click();
    for (const page of [host,guest]) {
      await page.waitForFunction(()=>BubbleNet.state.phase==='playing' && !BubbleNet.state.game.countdown);
      assert(await page.evaluate(()=>BubbleNet.state.lanHosted && !BubbleNet.state.direct));
      assert(await page.locator('#room-panel').isHidden());
      assert.deepEqual(await page.evaluate(()=>BubbleNet.state.game.players.map(p=>[p.id,p.bot])),
        [[0,false],[1,false],[3,true]]);
      assert.deepEqual((await page.locator('.pickup-row').evaluateAll(rows=>rows.map(r=>r.dataset.seat))).sort(),
        ['0','1','3']);
    }
    assert.match(await host.locator('#match-room').textContent(),/本机房间服务器/);
    if (inviteUrl) assert.match(await guest.locator('#match-room').textContent(),/局域网服务器|房主电脑/);

    // The press must enter the network queue in the input event itself, even
    // when a busy renderer hasn't drawn its next frame.
    await guest.locator('#board').focus();
    assert(await guest.evaluate(()=>{
      const original=BubbleNet.setInput;
      let placed=false;
      BubbleNet.setInput=input=>{if (input.drop) placed=true; original(input);};
      try {
        document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{code:'Space',bubbles:true}));
        return placed;
      } finally {BubbleNet.setInput=original;}
    }));
    for (const page of [host,guest]) {
      await page.waitForFunction(()=>BubbleNet.state.game.bombs.some(b=>b.owner===1));
    }
    assert.equal(signals,0);
    assert.equal(publicRoomRequests,0);
    if (process.env.SCREENSHOT) await guest.screenshot({path:process.env.SCREENSHOT});
    await host.evaluate(()=>BubbleNet.leave());
    console.log(engine.name()+': two humans and a P4 bot via '+(inviteUrl?'advertised LAN address':'loopback')+
      ', immediate keyboard input, synchronized seats and bubble on both screens, zero WebRTC offers');
  } finally {
    await Promise.allSettled(launched.map(browser=>browser.close()));
    child.kill();
  }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
