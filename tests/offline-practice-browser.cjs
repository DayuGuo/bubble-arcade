// Optional browser regression. Build the offline HTML with package_game.py first.
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function run() {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({offline:true,viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const seatNames=['卷卷','一一','泡泡','嘿嘿'];
    async function checkNames(count) {
      const expected=seatNames.slice(0,count);
      assert.deepEqual(await page.locator('#roster .player small').allInnerTexts(),expected);
      assert.deepEqual(await page.locator('.pickup-owner small').allInnerTexts(),expected);
      const cards=page.locator('#roster .player');
      for (const [seat,name] of expected.entries()) {
        assert((await cards.nth(seat).getAttribute('aria-label')).includes('P'+(seat+1)+' '+name));
      }
    }
    await page.addInitScript(() => {
      window.requestAnimationFrame = callback => { window.advanceGameFrame = callback; return 1; };
    });
    await page.goto(pathToFileURL(path.resolve(__dirname, '../泡泡大作战.html')).href);
    await page.waitForFunction(() => document.getElementById('loading-art').hidden);
    const toolbarIcons=await page.locator('.system-buttons .system-btn canvas').evaluateAll(canvases=>
      canvases.map(canvas=>{
        const pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
        return pixels.some((value,i)=>i%4===3 && value>0) ? canvas.toDataURL() : '';
      }));
    assert(toolbarIcons.length===3 && toolbarIcons.every(Boolean) && new Set(toolbarIcons).size===3,
      'Offline toolbar renders three distinct symbols');
    // Seed a single needle; the bubble, blast and rescue all use the real practice rules.
    await page.evaluate(()=>{
      const create=BubbleGame.createGame;
      BubbleGame.createGame=options=>{
        const game=create(options);
        game.players[0].needles=1;
        window.practiceRound=game;
        return game;
      };
    });
    await page.locator('[data-play-mode="battle"]').click();
    await page.locator('#play-bots').selectOption('0');
    await page.locator('#play-start').click();
    await checkNames(1);
    for (const selector of ['#field-inventory [data-item=power] .pickup-name', '#inventory [data-item=power] span']) {
      assert.equal(await page.locator(selector).textContent(), '炸弹');
    }
    assert.equal(await page.locator('#guide-items').getByText('炸弹', {exact: true}).count(), 1);
    const start = await page.evaluate(() => {
      const stamp = performance.now();
      window.advanceGameFrame(stamp);
      return stamp;
    });
    const action=page.locator('#touch-drop .drop-art');
    assert(await action.evaluate(async el=>{
      const image=new Image();
      image.src=getComputedStyle(el).backgroundImage.slice(5,-2);
      if(!image.src.startsWith('data:image/png;'))return false;
      await image.decode();
      return image.naturalWidth>0;
    }), 'The offline action artwork is embedded and decodes');
    const bubbleIcon=await action.screenshot();
    await page.getByRole('button',{name:'放水泡',exact:true}).tap();
    await page.evaluate(stamp => {
      for (let i = 1; i <= 20; i++) window.advanceGameFrame(stamp + i * 100);
    }, start);
    assert.equal(await page.locator('#clock').textContent(), '00:02', 'Clock at 10 FPS');
    await page.evaluate(stamp => {
      for (let i = 21; i <= 27; i++) window.advanceGameFrame(stamp + i * 100);
    }, start);
    assert(await page.evaluate(()=>practiceRound.players[0].trapped>0), 'Bubble fuse at 10 FPS');
    await checkNames(1);
    const rescue=page.getByRole('button',{name:'用自救针',exact:true});
    assert(await rescue.isVisible());
    assert(!bubbleIcon.equals(await action.screenshot()), 'The rescue symbol differs from the bubble');
    await rescue.tap();
    await page.evaluate(stamp=>window.advanceGameFrame(stamp+2800),start);
    assert.deepEqual(await page.evaluate(()=>{
      const {trapped,needles}=practiceRound.players[0];
      return [trapped,needles,practiceRound.bombs.length];
    }),[0,0,0], 'A tap uses one needle without placing a bubble');
    assert(await page.getByRole('button',{name:'放水泡',exact:true}).isVisible());
    assert(bubbleIcon.equals(await action.screenshot()), 'The bubble symbol returns after rescue');
    await page.locator('#field-pause').click();
    await page.locator('#practice-restart').click();
    const counts = await page.evaluate(stamp => {
      const draw = BubbleArt.drawBoard;
      let paints = 0;
      BubbleArt.drawBoard = (...args) => { paints++; draw(...args); };
      return [75, 90, 144].map(hz => {
        paints = 0;
        for (let i = 0; i < hz; i++) window.advanceGameFrame(stamp += 1000 / hz);
        return paints;
      });
    }, start + 2800);
    for (const count of counts) assert.ok(Math.abs(count - 60) <= 1, 'High refresh paint count: ' + count);
    for (const count of [1,2,3]) {
      await page.locator('#field-pause').click();
      await page.locator('#back-lobby').click();
      await page.getByRole('button',{name:'自由混战',exact:true}).click();
      await page.locator('#play-bots').selectOption(String(count));
      await page.locator('#play-start').click();
      assert.deepEqual(await page.evaluate(()=>practiceRound.players.map(p=>p.bot)),
        [false,...Array(count).fill(true)]);
      await checkNames(count+1);
      assert.equal(await page.locator('.pickup-row').count(),count+1);
      assert.equal(await page.evaluate(()=>typeof window.BubbleNet),'undefined');
    }
    await page.evaluate(stamp=>{
      practiceRound.countdown=0;
      for(const p of practiceRound.players)p.alive=p.id===3;
      window.advanceGameFrame(stamp+9000);
    },start);
    const winner=await page.locator('#overlay-title').innerText();
    assert(winner.includes('P4') && winner.includes('嘿嘿'));
    await page.locator('#back-lobby').click();
    await page.getByRole('button',{name:'组队 2v2',exact:true}).click();
    assert(await page.locator('#play-bots').isHidden());
    await page.locator('#play-start').click();
    assert.deepEqual(await page.evaluate(()=>practiceRound.players.map(p=>[p.team,p.bot])),
      [[0,false],[0,true],[1,true],[1,true]]);
    assert.equal(await page.evaluate(()=>typeof window.BubbleNet),'undefined');
    await checkNames(4);
    // Finish the tied round through the match timer and check both teams' score lines.
    await page.evaluate(stamp=>{
      practiceRound.countdown=0;
      practiceRound.timeLeft=.01;
      window.advanceGameFrame(stamp+10000);
    },start);
    assert.equal(await page.locator('#overlay-title').innerText(),'平局！');
    const scores=await page.locator('#overlay-text').innerText();
    for(const [seat,name] of seatNames.entries())assert(scores.includes('P'+(seat+1)+' '+name));
  } finally {
    await browser.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
