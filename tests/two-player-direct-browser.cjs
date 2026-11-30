'use strict';

// Optional browser integration check. Install Playwright, Chromium and WebKit,
// or point PLAYWRIGHT_MODULE at an existing installation.
const assert = require('node:assert/strict');
const {fork} = require('node:child_process');
const {once} = require('node:events');
const path = require('node:path');
const {chromium, webkit} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function exercise(engine, origin, startOnServer) {
  const browsers = [];
  let host, guest;
  const signals = [];
  try {
    for (let i=0; i<2; i++) browsers.push(await engine.launch());
    [host, guest] = await Promise.all(browsers.map(browser=>browser.newPage()));
    for (const page of [host, guest]) {
      page.setDefaultTimeout(35000);
      page.on('request', req=>{
        if (!req.url().endsWith('/signal')) return;
        const {link,description} = req.postDataJSON();
        const candidates = description.sdp.split(/\r?\n/).filter(line=>line.startsWith('a=candidate:'));
        signals.push({link,type:description.type,candidates:candidates.map(line=>
          line.split(' ')[4].endsWith('.local') ? 'mDNS' : 'IP')});
      });
      await page.addInitScript(()=>{
        window.testPeers = [];
        if (!window.RTCPeerConnection) return;
        const setLocal = RTCPeerConnection.prototype.setLocalDescription;
        RTCPeerConnection.prototype.setLocalDescription = function(...args) {
          if (!window.testPeers.includes(this)) window.testPeers.push(this);
          return setLocal.apply(this,args);
        };
      });
    }
    let blocked = true, dropped = 0, inputPosts = 0;
    const errors = [];
    for (const page of [host, guest]) page.on('pageerror', error=>errors.push(error.message));
    guest.on('request', req=>{ if (req.url().endsWith('/input')) inputPosts++; });
    await host.route('**/signal', async route=>{
      if (blocked) {
        dropped++;
        if (startOnServer) await route.abort();
        else {
          // Model an offer accepted by HTTP but never delivered to the guest.
          // Neither browser gets an error; the channel-open deadline must recover it.
          blocked = false;
          await route.fulfill({json:{ok:true}});
        }
      } else await route.continue();
    });
    await host.goto(origin);
    await host.locator('#settings-open').click();
    await host.locator('#start').click();
    await host.waitForFunction(()=>window.BubbleNet?.session?.code);
    const code = await host.evaluate(()=>BubbleNet.session.code);
    await guest.goto(origin+'/?room='+code);
    await host.waitForFunction(()=>BubbleNet.state.players.every(p=>p.connected));

    async function walkLeft() {
      const before = await host.evaluate(()=>BubbleNet.state.game.players[1].x);
      await guest.locator('#board').focus();
      await guest.keyboard.down('ArrowLeft');
      try {
        await host.waitForFunction(x=>BubbleNet.state.game.players[1].x < x-.12, before);
      } finally { await guest.keyboard.up('ArrowLeft'); }
      await host.waitForFunction(()=>!BubbleNet.state.game.players[1].moving);
    }

    if (!startOnServer) {
      for (const page of [host, guest]) {
        await page.waitForFunction(()=>document.querySelector('#transport').textContent==='设备直连已就绪',
          undefined, {polling:100, timeout:90000});
        assert.equal(await page.evaluate(()=>BubbleNet.state.phase),'lobby');
      }
    }
    await host.locator('#start').click();
    await host.waitForFunction(()=>BubbleNet.state.phase==='playing' && !BubbleNet.state.game.countdown);
    const round = await host.evaluate(()=>BubbleNet.state.round);
    let initialPosition;
    if (startOnServer) {
      assert.notEqual(await host.evaluate(()=>BubbleNet.transport.kind), 'direct');
      await walkLeft();
      assert(inputPosts>0, 'The guest can play on the server while direct negotiation is unavailable');
      initialPosition = await host.evaluate(()=>BubbleNet.state.game.players[1].x);
      blocked = false;
    }
    for (const page of [host, guest]) {
      await page.waitForFunction(()=>BubbleNet.transport.kind==='direct' && BubbleNet.state.direct &&
        document.querySelector('#match-room').textContent.startsWith('设备直连'), undefined, {polling:100, timeout:90000});
      assert.equal(await page.evaluate(()=>BubbleNet.state.round), round);
      assert.equal(await page.evaluate(()=>BubbleNet.session.code), code);
      if (initialPosition!==undefined) {
        const x = await page.evaluate(()=>BubbleNet.state.game.players[1].x);
        assert(Math.abs(x-initialPosition)<.02, 'The server position survives the switch');
      }
    }
    const previousPosts = inputPosts;
    await walkLeft();
    await guest.keyboard.press('Space');
    await host.waitForFunction(()=>BubbleNet.state.game.bombs.some(b=>b.owner===1));
    assert.equal(inputPosts, previousPosts, 'Direct movement and bubbles do not generate HTTP input requests');
    assert(dropped>0);
    assert.deepEqual(errors, []);
    console.log(engine.name()+': automatic direct recovery in '+(startOnServer?'the same round':'the lobby')+
      ', '+dropped+' signaling request(s) dropped, position and guest input verified');
  } catch (error) {
    // Record candidate types and visibility only. SDP, tokens and addresses
    // must not appear in public CI logs.
    console.error('Signaling attempts:', JSON.stringify(signals));
    for (const page of [host,guest].filter(Boolean)) {
      console.error(await page.evaluate(()=>({
        transport:window.BubbleNet?.transport, phase:window.BubbleNet?.state?.phase,
        link:window.BubbleNet?.state?.link, hidden:document.hidden, focus:document.hasFocus(),
        peers:(window.testPeers || []).map(pc=>({ice:pc.iceConnectionState, gathering:pc.iceGatheringState,
          signaling:pc.signalingState, localCandidates:(pc.localDescription?.sdp.match(/^a=candidate:/gm)||[]).length,
          remoteCandidates:(pc.remoteDescription?.sdp.match(/^a=candidate:/gm)||[]).length})),
      })).catch(()=> 'Browser closed before diagnosis'));
    }
    throw error;
  } finally {
    if (host) await host.evaluate(()=>window.BubbleNet?.session && BubbleNet.leave()).catch(()=>{});
    await Promise.allSettled(browsers.map(browser=>browser.close()));
  }
}

async function teamMatch(engine, origin) {
  const browsers=[];
  try {
    const pages=[];
    for (let i=0;i<3;i++) {
      const browser=await engine.launch();
      browsers.push(browser);
      pages.push(await browser.newPage());
    }
    const [host,partner,third]=pages;
    await host.goto(origin);
    await host.locator('#settings-open').click();
    await host.locator('label:has([name="room-rule"][value="teams"])').click();
    await host.locator('#start').click();
    await host.waitForFunction(()=>BubbleNet.session?.code);
    const invite=origin+'/?room='+await host.evaluate(()=>BubbleNet.session.code);
    await partner.goto(invite);
    const pair=pages.slice(0,2);
    for (const page of pair) {
      await page.waitForFunction(()=>BubbleNet.state?.peerReady);
      await page.evaluate(()=>{
        window.botFrames={};
        BubbleNet.on('state',state=>{
          if (!state.direct || state.game?.countdown!==0) return;
          const bots=state.game.players.filter(p=>p.bot);
          botFrames[state.frame]=bots.map(p=>[p.id,p.x,p.y]);
        });
      });
    }
    await host.locator('#start').click();
    await Promise.all(pair.map(page=>page.waitForFunction(()=>BubbleNet.transport.kind==='direct' &&
      Object.keys(botFrames).length>=35)));
    const [a,b]=await Promise.all(pair.map(page=>page.evaluate(()=>botFrames)));
    const frames=Object.keys(a).filter(frame=>b[frame]);
    assert(frames.length>=20);
    for (const frame of frames) {
      assert.deepEqual(a[frame].map(p=>p[0]),[2,3]);
      assert.deepEqual(a[frame],b[frame], 'Both guests see the same bot positions at frame '+frame);
    }
    for (let bot=0;bot<2;bot++) {
      assert(frames.some(frame=>a[frame][bot].slice(1).join()!==a[frames[0]][bot].slice(1).join()),
        'Bot P'+(bot+3)+' moved on both peers');
    }
    await partner.locator('#board').focus();
    await partner.keyboard.press('Space');
    await host.waitForFunction(()=>BubbleNet.state.game.bombs.some(b=>b.owner===1));
    await host.evaluate(()=>BubbleNet.pause());
    await host.waitForFunction(()=>BubbleNet.state.phase==='paused');
    await host.evaluate(()=>BubbleNet.lobby());
    await host.waitForFunction(()=>BubbleNet.state.phase==='lobby');
    await third.goto(invite);
    await host.waitForFunction(()=>BubbleNet.state.players[2].connected && !BubbleNet.state.peerEligible);
    if (!await host.locator('#start').isVisible()) await host.locator('#settings-open').click();
    await host.locator('#start').click();
    await Promise.all(pages.map(page=>page.waitForFunction(()=>BubbleNet.state?.phase==='playing' &&
      !BubbleNet.state.game.countdown && !BubbleNet.state.direct && BubbleNet.transport.peerStatus==='off')));
    assert.deepEqual(await host.evaluate(()=>BubbleNet.state.game.players.map(p=>p.bot)),[false,false,false,true]);
    await third.locator('#board').focus();
    await third.keyboard.press('Space');
    await host.waitForFunction(()=>BubbleNet.state.game.bombs.some(b=>b.owner===2));
    console.log(engine.name()+': 2v2 direct replay synchronized both bots; three humans played via the server');
    await host.evaluate(()=>BubbleNet.leave());
  } finally {await Promise.allSettled(browsers.map(browser=>browser.close()));}
}

async function main() {
  const engines = process.argv[2] ? [({chromium,webkit})[process.argv[2]]] : [chromium,webkit];
  if (engines.some(engine=>!engine)) throw Error('Choose chromium or webkit');
  const child = fork(path.resolve(__dirname,'../server.cjs'),[],{env:{...process.env,HOST:'127.0.0.1',
    PORT:'0',LAN_URL:'',PUBLIC_URL:''},stdio:['ignore','ignore','inherit','ipc']});
  try {
    const [{port}] = await Promise.race([once(child,'message'),once(child,'exit').then(()=>{
      throw new Error('Game server exited before listening');
    })]);
    for (const engine of engines) {
      const origin='http://127.0.0.1:'+port;
      if (process.argv[3]!=='teams') {
        for (const startOnServer of [false,true]) await exercise(engine,origin,startOnServer);
      }
      await teamMatch(engine,origin);
    }
  } finally { child.kill(); }
}
main().catch(error=>{ console.error(error); process.exitCode=1; });
