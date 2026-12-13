// Optional browser regression. Build the offline HTML with package_game.py first.
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const engines = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function run() {
  const browser = await engines[process.argv[2] || 'chromium'].launch();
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
    // The simulated game clock above does not run until a match starts.
    await page.locator('#loading-art').waitFor({state:'hidden'});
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
    assert.equal(await page.locator('#play-bots option[value="0"]').textContent(),'单人练习');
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
      if(!image.src.startsWith('data:image/svg+xml,'))return false;
      await image.decode();
      return image.naturalWidth>0;
    }), 'The offline action artwork is embedded and decodes');
    const bubbleIcon=await action.screenshot();
    async function checkAvailable(capacity,needle) {
      const values=await page.locator('.rack,.pickup-row').evaluateAll(rows=>
        rows.map(row=>['capacity','needle'].map(type=>{
          const slot=row.querySelector('[data-item="'+type+'"]');
          return [slot.dataset.count,slot.querySelector('b').textContent];
        })));
      const expected=[capacity,needle].map(n=>[String(n),String(n)]);
      assert.deepEqual(values,[expected,expected],'Available bubble slots and needles on phone and desktop');
    }
    await checkAvailable(1,1);
    await page.getByRole('button',{name:'放水泡',exact:true}).tap();
    await page.evaluate(stamp => {
      for (let i = 1; i <= 20; i++) window.advanceGameFrame(stamp + i * 100);
    }, start);
    assert.equal(await page.locator('#clock').textContent(), '00:02', 'Clock at 10 FPS');
    await checkAvailable(0,1);
    await page.evaluate(stamp => {
      for (let i = 21; i <= 27; i++) window.advanceGameFrame(stamp + i * 100);
    }, start);
    assert(await page.evaluate(()=>practiceRound.players[0].trapped>0), 'Bubble fuse at 10 FPS');
    await checkAvailable(1,1);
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
    await checkAvailable(1,0);
    assert(await page.getByRole('button',{name:'放水泡',exact:true}).isVisible());
    assert(bubbleIcon.equals(await action.screenshot()), 'The bubble symbol returns after rescue');
    // Let the immunity expire, then trap the player again with a second bubble.
    await page.evaluate(stamp=>{
      practiceRound.update(1.2);
      window.advanceGameFrame(stamp+2900);
    },start);
    await page.locator('#touch-drop').tap();
    await page.evaluate(stamp=>{
      window.advanceGameFrame(stamp+3000);
      practiceRound.update(2.6);
      window.advanceGameFrame(stamp+3100);
    },start);
    assert(await page.evaluate(()=>practiceRound.players[0].trapped>0));
    await page.locator('#touch-drop').tap();
    await page.evaluate(stamp=>window.advanceGameFrame(stamp+3200),start);
    assert(await page.evaluate(()=>practiceRound.players[0].trapped>0),'An empty inventory cannot free the player');
    await checkAvailable(1,0);
    await page.locator('#roster .player').tap();
    assert.equal(await page.locator('#inventory [data-item="needle"] b').textContent(),'0');
    assert.equal(await page.locator('#inventory [data-item="capacity"] b').textContent(),'1');
    await page.locator('[data-close="bag-dialog"]').tap();
    await page.locator('body[data-phase="playing"]').waitFor();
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
    }, start + 3200);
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
    // The match continues after the last human is eliminated. Neither a trap
    // nor a pause counts as an elimination.
    await page.evaluate(stamp=>{
      practiceRound.countdown=0;
      practiceRound.players[0].trapped=2;
      window.advanceGameFrame(stamp+7000);
    },start);
    const prompt=page.locator('#spectate');
    assert(await prompt.isHidden());
    await page.evaluate(stamp=>{
      practiceRound.players[0].alive=false;
      window.advanceGameFrame(stamp+7100);
    },start);
    assert(await prompt.isVisible());
    await page.locator('#spectate-restart').tap();
    await checkNames(4);
    assert(await page.evaluate(()=>practiceRound.players.every(p=>p.alive)));
    await page.evaluate(stamp=>{
      practiceRound.countdown=0;
      practiceRound.players[0].alive=false;
      window.advanceGameFrame(stamp+7200);
    },start);
    await page.locator('#spectate-watch').tap();
    const elapsed=await page.evaluate(()=>practiceRound.stats.elapsed);
    await page.evaluate(stamp=>window.advanceGameFrame(stamp+7500),start);
    assert(await prompt.isHidden());
    assert(await page.evaluate(()=>practiceRound.stats.elapsed)>elapsed);
    await page.evaluate(stamp=>{
      practiceRound.countdown=0;
      for(const p of practiceRound.players)p.alive=p.id===3;
      window.advanceGameFrame(stamp+9000);
    },start);
    const winner=await page.locator('#overlay-title').innerText();
    assert(winner.includes('P4') && winner.includes('嘿嘿'));
    const idlePaints=stamp=>page.evaluate(t=>{
      let paints=0;
      const draw=BubbleArt.drawBoard;
      BubbleArt.drawBoard=(...args)=>{paints++;draw(...args);};
      for(let i=1;i<=180;i++)window.advanceGameFrame(t+i*1000/60);
      BubbleArt.drawBoard=draw;
      return paints;
    },stamp);
    assert.equal(await idlePaints(start+9000),0,'Static result should not redraw');
    await page.locator('#back-lobby').click();
    await page.locator('#preferences').click();
    await page.locator('#reduce-motion').check();
    await page.locator('[data-close="pref-dialog"]').click();
    assert.equal(await idlePaints(start+12000),0,'Reduced-motion lobby should not redraw');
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
      window.advanceGameFrame(stamp+16000);
    },start);
    assert.equal(await page.locator('#overlay-title').innerText(),'平局！');
    const scores=await page.locator('#overlay-text').innerText();
    for(const [seat,name] of seatNames.entries())assert(scores.includes('P'+(seat+1)+' '+name));
  } finally {
    await browser.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
