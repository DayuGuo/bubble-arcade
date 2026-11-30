'use strict';

const assert = require('node:assert/strict');
const {fork} = require('node:child_process');
const {once} = require('node:events');
const path = require('node:path');
const browsers = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function checkTeams(pages, origin, engine) {
  const [host, partner, third, fourth]=pages;
  await host.goto(origin);
  await host.getByRole('button',{name:'联机对战',exact:true}).click();
  await host.locator('label:has([name="room-rule"][value="teams"])').click();
  await host.locator('#start').click();
  await host.waitForFunction(()=>BubbleNet.session?.code);
  const invite=origin+'/?room='+await host.evaluate(()=>BubbleNet.session.code);
  await partner.goto(invite);
  await host.waitForFunction(()=>BubbleNet.state.players[1].connected);
  await host.locator('#start').click();
  async function checkRound(viewers, humanCount) {
    for (const page of viewers) {
      await page.waitForFunction(()=>BubbleNet.state?.phase==='playing' && !BubbleNet.state.game.countdown);
      assert.deepEqual(await page.evaluate(()=>BubbleNet.state.game.players.map(p=>[p.team,p.bot])),
        [[0,false],[0,false],[1,humanCount===2],[1,humanCount===2]]);
      assert(await page.locator('#score-home').isVisible());
      assert(await page.locator('#score-away').isVisible());
      const names=await page.locator('#roster .player').evaluateAll(players=>players.map(p=>p.title));
      ['卷卷','一一','泡泡','嘿嘿'].forEach((name,seat)=>assert(names[seat].includes(name)));
    }
  }
  await checkRound([host,partner],2);
  await partner.locator('#board').focus();
  await partner.keyboard.press('Space');
  await host.waitForFunction(()=>BubbleNet.state.game.bombs.some(b=>b.owner===1));
  if (process.env.SCREENSHOT_DIR) {
    await host.screenshot({path:path.join(process.env.SCREENSHOT_DIR,engine.name()+'-teams-room.png')});
  }
  await host.locator('#field-pause').click();
  await host.locator('#back-lobby').click();
  await host.waitForFunction(()=>BubbleNet.state.phase==='lobby');
  await third.goto(invite);
  await host.waitForFunction(()=>BubbleNet.state.players[2].connected);
  await fourth.goto(invite);
  await host.waitForFunction(()=>BubbleNet.state.players[3].connected);
  if (!await host.locator('#room-panel').isVisible()) await host.locator('#settings-open').click();
  await host.locator('#start').click();
  await checkRound(pages,4);
  await fourth.locator('#board').focus();
  await fourth.keyboard.press('Space');
  await Promise.all(pages.map(page=>page.waitForFunction(()=>BubbleNet.state.game.bombs.some(b=>b.owner===3))));
}

async function run() {
  const engine = browsers[process.argv[2] || 'chromium'];
  const server = fork(path.resolve(__dirname,'../server.cjs'),[],{
    env:{...process.env,HOST:'127.0.0.1',PORT:'0',BUBBLE_LAN_HOST:'0'},silent:true,
  });
  const clients = [];
  try {
    const [{port}] = await Promise.race([once(server,'message'),once(server,'exit').then(()=>{
      throw Error('The room server exited before listening');
    })]);
    const origin = 'http://127.0.0.1:'+port;
    const pages = [];
    const errors = [];
    for (let i=0;i<3;i++) {
      const client=await engine.launch();
      clients.push(client);
      const page=await client.newPage(i===2?{viewport:{width:390,height:844},hasTouch:true,isMobile:true}:{});
      page.setDefaultTimeout(12000);
      page.on('pageerror',error=>errors.push(error.message));
      pages.push(page);
    }
    const [host,second,third]=pages;
    await host.goto(origin);
    await host.getByRole('button',{name:'联机对战',exact:true}).click();
    await host.locator('label:has([name="room-mode"][value="three"])').click();
    await host.locator('#start').click();
    await host.waitForFunction(()=>BubbleNet.session?.code);
    const url=origin+'/?room='+await host.evaluate(()=>BubbleNet.session.code);
    await second.goto(url);
    await second.waitForFunction(()=>BubbleNet.session?.seat===1);
    assert(await host.locator('#start').isDisabled());
    await third.goto(url);
    await host.locator('#start').click();
    await Promise.all(pages.map(page=>page.waitForFunction(()=>BubbleNet.state?.phase==='playing' &&
      !BubbleNet.state.game.countdown && document.body.dataset.phase==='playing')));
    for (const page of pages) {
      assert.deepEqual(await page.evaluate(()=>BubbleNet.state.game.players.map(p=>[p.id,p.bot])),
        [[0,false],[1,false],[2,false]]);
      assert.equal(await page.locator('.pickup-row').count(),3);
    }
    // P3 spawns in the top-right corner. Walk to the mirrored capacity item
    // with real keyboard input, then verify its counter and bubble on all screens.
    await third.locator('#board').focus();
    await third.keyboard.down('ArrowLeft');
    try {await third.waitForFunction(()=>BubbleNet.state.game.players[2].x<=BubbleNet.state.game.width-3.45);}
    finally {await third.keyboard.up('ArrowLeft');}
    await third.keyboard.down('ArrowDown');
    try {await third.waitForFunction(()=>BubbleNet.state.game.players[2].pickups.capacity===1);}
    finally {await third.keyboard.up('ArrowDown');}
    await third.keyboard.press('Space');
    await Promise.all(pages.map(page=>page.waitForFunction(()=>{
      const game=BubbleNet.state.game;
      return game.players[2].capacity===2 && game.bombs.some(b=>b.owner===2) &&
        document.querySelector('.pickup-row[data-seat="2"] [data-item="capacity"]')?.dataset.count==='1';
    })));
    if (process.env.SCREENSHOT_DIR) {
      await host.screenshot({path:path.join(process.env.SCREENSHOT_DIR,engine.name()+'-three-room.png')});
      await third.screenshot({path:path.join(process.env.SCREENSHOT_DIR,engine.name()+'-three-mobile.png')});
    }
    await host.evaluate(()=>BubbleNet.leave());
    // Reuse the browser processes with fresh contexts for the team room.
    // Keep the previous three-player match's seat tokens out of this round.
    const fourthClient=await engine.launch();
    clients.push(fourthClient);
    const teams=await Promise.all(clients.map(client=>client.newPage()));
    for (const page of teams) {
      page.setDefaultTimeout(12000);
      page.on('pageerror',error=>errors.push(error.message));
    }
    await checkTeams(teams,origin,engine);
    assert.deepEqual(errors,[]);
    console.log(engine.name()+': three-human pickups and input, two friends versus two bots, then a four-human 2v2 rematch');
  } finally {
    await Promise.allSettled(clients.map(client=>client.close()));
    server.kill();
  }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
