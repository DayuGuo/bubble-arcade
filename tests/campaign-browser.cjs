'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const browsers = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function verify(browser, touch) {
  const page = await browser.newPage({
    offline:true, reducedMotion:'reduce', isMobile:touch, hasTouch:touch,
    viewport:touch ? {width:390,height:844} : {width:1280,height:800},
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const capture = async name => {
    if (process.env.SCREENSHOT_DIR) {
      await page.screenshot({path:path.join(process.env.SCREENSHOT_DIR, name + (touch ? '-phone' : '-desktop') + '.png')});
    }
  };
  try {
    await page.addInitScript(() => {
      let stamp = 0;
      window.requestAnimationFrame = callback => { window.campaignFrame = callback; return 1; };
      window.paintFrame = () => window.campaignFrame(stamp += 1000 / 60);
    });
    await page.goto(pathToFileURL(path.join(__dirname,'../泡泡大作战.html')).href);
    await page.locator('#loading-art').waitFor({state:'hidden'});
    await page.evaluate(() => {
      const create = BubbleGame.createGame;
      BubbleGame.createGame = options => (window.round = create({...options,seed:81}));
    });
    assert.deepEqual(await page.locator('[data-play-mode]').allTextContents(), ['自由混战','组队 2v2','冒险模式']);
    await capture('home');
    // Start at the second biome to exercise wrapping around the entire route.
    await page.locator('#map-open').click();
    assert(await page.locator('#map-gallery canvas').evaluateAll(canvases=>
      canvases.length===10 && canvases.every(c=>c.getContext('2d').getImageData(40,32,1,1).data[3])),
      'All ten offline previews are painted from the embedded postcard atlas');
    await page.locator('[data-map="harbor"]').click();
    await page.locator('[data-play-mode="adventure"]').click();
    if (!touch) await page.locator('label:has(input[name="play-humans"][value="2"])').click();
    await page.locator('#play-start').click();
    const route = ['harbor','garden','market','reef','snow','ruins','orchard','lava','sakura'];
    let clearedWithEscort=false;
    for (const [index, map] of route.entries()) {
      const entrance = await page.evaluate(key => {
        const run = round.adventure;
        if (round.map !== key || run.final) throw Error('Unexpected stage ' + round.map);
        const kinds = new Set();
        // Exercise the kill counter and reinforcement queue up to the real boss entrance.
        for (const p of round.players) p.immune=120;
        for (let i=0; i<1000; i++) {
          const boss=round.monsters.find(m=>m.maxHp);
          if (boss) {
            window.paintFrame();
            return {kind:boss.kind,hp:boss.hp,count:round.monsters.length,kinds:[...kinds],
              name:BubbleAdventure.bosses[boss.kind]?.name || '寄居蟹',left:run.waveTarget-run.waveKills};
          }
          for (const m of round.monsters) {
            kinds.add(m.kind);
            round.blasts.push({x:Math.floor(m.x),y:Math.floor(m.y),owner:0,edges:0,ttl:.09});
          }
          round.update(.1);
        }
        throw Error('Missing map boss on '+key);
      },map);
      assert.deepEqual(entrance.kinds,[map]);
      assert.equal(entrance.kind,map==='reef'?'hermit':map+'Boss');
      assert.deepEqual([entrance.hp,entrance.count,entrance.left],[3,1,1]);
      assert((await page.locator('#adventure-stage').innerText()).includes(entrance.name));
      assert.match(await page.locator('#wave-kills').innerText(),/3\s*\/\s*3/);
      if(index===0){
        const wave=await page.evaluate(()=>{
          round.update(7.5);
          const before=round.monsters.filter(m=>m.escort).length;
          round.update(.6);
          window.paintFrame();
          return {before,after:round.monsters.filter(m=>m.escort).map(m=>m.kind)};
        });
        assert.deepEqual(wave,{before:0,after:['harbor']});
        assert((await page.locator('#adventure-stage').innerText()).includes(entrance.name));
        await capture('harbor-reinforcement');
      }
      const visited = await page.evaluate(key => {
        const run=round.adventure;
        let escortAtFinisher=false;
        for(let i=0;i<1000 && !round.result;i++){
          const m=round.monsters.find(m=>m.id===run.bossId);
          if(m?.kind==='hermit')Object.assign(m,{phase:'stunned',phaseTime:1,hitThisCrash:false});
          if(m && (m.phase==='recover' || m.phase==='stunned')){
            round.blasts.push({x:Math.floor(m.x),y:Math.floor(m.y),owner:0,edges:0,ttl:.09});
          }
          const hasEscort=round.monsters.some(e=>e.escort);
          const kos=round.players.reduce((sum,p)=>sum+p.kos,0);
          round.update(.1);
          if(m && run.clear && hasEscort && round.players.reduce((sum,p)=>sum+p.kos,0)===kos+1)escortAtFinisher=true;
          if(run.final || run.draft || round.map!==key)break;
        }
        window.paintFrame();
        return {final:run.final,draft:!!run.draft,result:round.result,escortAtFinisher,escorts:round.monsters.filter(m=>m.escort).length};
      }, map);
      if(visited.escortAtFinisher)clearedWithEscort=true;
      assert.equal(visited.final, index === route.length-1);
      assert.equal(visited.result,null,'The adventure ended on '+map);
      assert.equal(visited.draft,index<3,'Unexpected reward state after '+map);
      assert.equal(visited.escorts,0,'Surviving escorts carried over from '+map);
      if (visited.draft) {
        for (let i=0; i<(touch ? 1 : 2); i++) {
          await page.locator('#power-dialog [data-power]:enabled').first().click();
        }
        await page.evaluate(() => window.paintFrame());
      }
      if (!visited.final) assert.match(await page.locator('#wave-number').innerText(), new RegExp((index+2) + '/9'));
    }

    assert.ok(clearedWithEscort,'Finishing a map boss should clear the stage with an escort still on another tile');
    assert.match(await page.locator('#wave-number').innerText(), /深潮龙王/);
    assert.match(await page.locator('#wave-kills').innerText(), /9\s*\/\s*9/);
    const stageKills=await page.evaluate(()=>round.players.reduce((sum,p)=>sum+p.kos,0));
    // Keep the test party alive while watching several full attack cycles.
    // Each hit is resolved by the normal water collision and boss cooldown.
    await page.evaluate(() => {
      for (const p of round.players) p.immune=120;
      window.watchTide = (attack, second = false) => {
        for (let i=0; i<1000; i++) {
          const boss = round.monsters.find(m=>m.id===round.adventure.bossId);
          if (boss?.phase === 'warn' && boss.attack === attack && boss.secondPulse === second && boss.attackTiles.length) {
            window.paintFrame(); return;
          }
          round.update(.05);
        }
        throw Error('Missing tide warning ' + attack);
      };
      window.hit = (m, owner=0) => {
        round.blasts.push({x:Math.floor(m.x),y:Math.floor(m.y),owner,edges:0,ttl:.08});
        round.update(.8); window.paintFrame();
      };
      window.hitDragon = () => window.hit(round.monsters.find(m=>m.id===round.adventure.bossId));
      window.dodgeTide = () => {
        // Step out after the warning locks. The tide stays at the original tiles.
        round.update(.35, {0:{dx:-1},1:{dx:1}});
        round.update(.35, {0:{dy:-1},1:{dy:1}});
        window.paintFrame();
      };
      window.watchTide('cross');
      window.dodgeTide();
    });
    await capture('dragon');
    const firstAlly = await page.evaluate(() => {
      window.watchTide('ring',true);
      for(let n=0;n<3;n++)window.hitDragon();
      return round.monsters.find(m=>m.summoned);
    });
    assert.equal(firstAlly.hp,1);
    assert.match(await page.locator('#wave-kills').innerText(), /6\s*\/\s*9/);
    await capture('dragon-reinforcement');
    const secondAlly = await page.evaluate(() => {
      window.hit(round.monsters.find(m=>m.summoned),round.players.at(-1).id);
      if (round.monsters.some(m=>m.summoned) || round.adventure.waveKills) throw Error('Summon counted towards victory');
      window.watchTide('undertow',true);
      window.dodgeTide();
      for(let n=0;n<3;n++)window.hitDragon();
      return round.monsters.find(m=>m.summoned);
    });
    assert.notEqual(secondAlly.kind, firstAlly.kind);
    assert.equal(secondAlly.maxHp,1);
    assert.match(await page.locator('#wave-kills').innerText(), /3\s*\/\s*9/);
    await capture('wounded-dragon');
    await page.evaluate(() => {
      window.hit(round.monsters.find(m=>m.summoned));
      for(let n=0;n<3 && !round.adventure.clear;n++)window.hitDragon();
      for (let frame=0; frame<60 && !round.result; frame++) window.paintFrame();
    });
    assert.equal(await page.locator('#overlay-title').innerText(), '冒险通关！');
    if(!touch)assert.equal(await page.evaluate(()=>round.players[1].kos),1);
    assert.equal(await page.locator('#overlay-text').innerText(),'最终决战 · 共击退 '+(stageKills+3)+' 只怪物');
    assert.deepEqual(errors,[]);
  } finally { await page.close(); }
}

(async () => {
  const browser = await browsers[process.argv[2] || 'chromium'].launch();
  try {
    await verify(browser,false);
    await verify(browser,true);
    console.log('Campaign verified offline on desktop and phone: nine map bosses, three drafts and the final dragon.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode=1; });
