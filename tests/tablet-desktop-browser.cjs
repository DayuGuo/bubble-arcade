'use strict';

const assert = require('node:assert/strict');
const {fork} = require('node:child_process');
const {once} = require('node:events');
const {join} = require('node:path');
const browsers = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const tablet = [[600,960],[768,1024],[820,1180],[1024,768],[1180,820],[1366,1024],[620,650],[640,601],[503,780]];
const desktop = [[800,550],[640,720],[640,470],[625,415],[537,665],[1024,680],[1440,900]];

// Check the actual projected playfield, allowing the outer decorative scenery to crop.
function inspectLayout(phase) {
  const problems=[];
  function fits(rect,box) {
    return rect.left>=box.left-1 && rect.top>=box.top-1 && rect.right<=box.right+1 && rect.bottom<=box.bottom+1;
  }
  const viewport={left:0,top:0,right:innerWidth,bottom:innerHeight};
  const ids=phase==='ready'?'#map-open,#lan-open,#settings-open,#local-duo-open':
    '.player,.system-btn,.match-room,.match-pause,.clock,.pickup-row,.dpad button,#touch-drop';
  const displayed=[...document.querySelectorAll(ids)].filter(el=>el.getBoundingClientRect().width);
  for(const el of displayed) {
    if(!fits(el.getBoundingClientRect(),viewport))problems.push(el.id || el.className);
  }
  if(phase==='ready') {
    const desktop=matchMedia('(hover:hover) and (pointer:fine)').matches;
    if(displayed.length!==(desktop?4:3))problems.push('missing lobby or map controls');
    return problems;
  }
  if(document.documentElement.scrollHeight>innerHeight+1 || document.documentElement.scrollWidth>innerWidth+1)problems.push('page overflow');
  const board=document.getElementById('board').getBoundingClientRect();
  const clip=document.querySelector('.board-viewport').getBoundingClientRect();
  const map=WorldArt.layout(document.querySelector('.map-tile[aria-pressed="true"]').dataset.map);
  const sx=board.width/map.width, sy=board.height/map.height;
  const field={left:board.x+(map.left+map.tileWidth)*sx, top:board.y+(map.top+map.tileHeight)*sy,
    right:board.x+(map.left+(map.columns-1)*map.tileWidth)*sx, bottom:board.y+(map.top+(map.rows-1)*map.tileHeight)*sy};
  if(!fits(field,clip) || !fits(field,viewport))problems.push('clipped playfield');
  for(const el of displayed) {
    const r=el.getBoundingClientRect();
    if(r.left<field.right-1 && r.right>field.left+1 && r.top<field.bottom-1 && r.bottom>field.top+1)problems.push('covers field: '+(el.id||el.className));
  }
  const touch=matchMedia('(any-pointer:coarse)').matches;
  if(!!document.querySelector('.dpad').getBoundingClientRect().width!==touch)problems.push('wrong input layout');
  if(phase==='four' && document.querySelectorAll('.pickup-row').length!==4)problems.push('missing inventories');
  return problems;
}

async function sweep(browser, origin, touch) {
  const sizes=touch?tablet:desktop;
  for(const phase of ['ready','practice','four']) {
    const page=await browser.newPage({hasTouch:touch,isMobile:touch,viewport:{width:sizes[0][0],height:sizes[0][1]}});
    try {
      await page.goto(origin);
      await page.locator('#loading-art').waitFor({state:'hidden'});
      if(phase==='practice'){
        await page.locator('#lan-open').click();
        await page.locator('#practice-start').click();
      }
      if(phase==='four') {
        await page.locator('#settings-open').click();
        await page.locator('label:has([name="room-mode"][value="four"])').click();
        await page.locator('#room-map-open').click();
        await page.locator('.map-tile[data-map="garden"]').click();
        await page.locator('#start').click();
        for(let seat=1;seat<4;seat++) {
          await page.locator('button[data-bot-seat="'+seat+'"][data-bot="true"]').click();
          await page.waitForFunction(i=>BubbleNet.state.players[i].bot,seat);
        }
        await page.locator('#start').click();
      }
      if(phase!=='ready')await page.waitForFunction(()=>document.body.dataset.phase==='playing');
      for(const [width,height] of sizes) {
        await page.setViewportSize({width,height});
        await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
        assert.deepEqual(await page.evaluate(inspectLayout,phase),[],(touch?'Touch ':'Desktop ')+width+'×'+height+' '+phase);
        if(process.env.SCREENSHOT_DIR && phase==='four' && [600,1024,1440].includes(width)) {
          await page.screenshot({path:join(process.env.SCREENSHOT_DIR,browser.browserType().name()+'-'+width+'x'+height+'-four.png')});
        }
      }
    } finally { await page.close(); }
  }
}

(async()=>{
  const server=fork(join(__dirname,'../server.cjs'),[],{
    env:{...process.env,PORT:'0',HOST:'127.0.0.1',BUBBLE_LAN_HOST:'1'},stdio:['ignore','ignore','inherit','ipc'],
  });
  try {
    const [{port}]=await Promise.race([once(server,'message'),once(server,'exit').then(()=>{throw Error('Game server failed to start');})]);
    const origin='http://127.0.0.1:'+port;
    for(const name of process.argv[2]?[process.argv[2]]:['chromium','webkit']) {
      const browser=await browsers[name].launch();
      try {
        await sweep(browser,origin,true);
        await sweep(browser,origin,false);
      } finally { await browser.close(); }
      console.log(name+': lobby, practice and four-player field, controls and inventory fit '+(tablet.length+desktop.length)+' viewports');
    }
  } finally { server.kill(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
