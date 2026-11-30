'use strict';

// Exercise the actual keyboard handlers, Canvas sprites, and LAN room stream.
// Set MODEL_SCREENSHOTS to retain before/after pictures of every local scene.
const assert = require('node:assert/strict');
const {fork} = require('node:child_process');
const {once} = require('node:events');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium,webkit} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(process.env.MODEL_TEST_ROOT || path.join(__dirname,'..'));
const output = process.env.MODEL_SCREENSHOTS;

async function prepare(page, origin, manual) {
  if (manual) await page.addInitScript(()=>{
    window.requestAnimationFrame = callback=>{ window.nextGameFrame=callback; return 1; };
  });
  await page.goto(origin);
  await page.waitForFunction(()=>document.getElementById('loading-art').hidden,undefined,{polling:30});
  await page.evaluate(()=>{
    const board=document.getElementById('board');
    const context=board.getContext('2d');
    const drawImage=context.drawImage.bind(context), prop=BubbleObjects.prop, draw=BubbleArt.drawBoard;
    let calls=[];
    context.drawImage=(image,...parts)=>{
      if (image.src && new URL(image.src).pathname.endsWith('/actors.png') && parts[1]===0) {
        calls.push({name:'actor',image,parts});
      }
      return drawImage(image,...parts);
    };
    BubbleObjects.prop=(ctx,name,x,y,size,...args)=>{
      if (ctx===context) calls.push({name,x:x+size/2,bottom:y+size});
      return prop(ctx,name,x,y,size,...args);
    };
    const shell=BubbleObjects.shell;
    BubbleObjects.shell=(ctx,x,y,w,h)=>{
      if (ctx===context) calls.push({name:'shell',box:[x,y,w,h]});
      return shell(ctx,x,y,w,h);
    };
    window.frozenFrames=[];
    BubbleArt.drawBoard=(canvas,game,options)=>{
      if (canvas!==board) return draw(canvas,game,options);
      calls=[];
      draw(canvas,game,options);
      const p=game.players[0], authoritative=BubbleNet.state?.game?.players[0];
      window.lastScene={p:{x:p.x,y:p.y,trapped:p.trapped},layout:WorldArt.layout(game),
        live:BubbleNet.state?.phase==='playing' && !game.countdown && calls.some(call=>call.name==='actor')};
      if (p.trapped && authoritative?.trapped) {
        frozenFrames.push({x:p.x,y:p.y,serverX:authoritative.x,serverY:authoritative.y});
      }
    };
    window.readScene=(tileX,tileY)=>{
      const {layout,p}=lastScene;
      const actor=calls.find(o=>o.name==='actor');
      const actorIndex=calls.indexOf(actor);
      const shell=calls.find(o=>o.name==='shell');
      const box=actor.parts.slice(4);
      const layerIndex=calls.findIndex(o=>['stone','crate'].includes(o.name) &&
        Math.abs(o.x-layout.left-(tileX+.5)*layout.tileWidth)<3 &&
        Math.abs(o.bottom-layout.top-(tileY+1)*layout.tileHeight)<12);
      const sample=document.createElement('canvas');sample.width=box[2];sample.height=box[3];
      const ctx=sample.getContext('2d');ctx.imageSmoothingEnabled=false;
      ctx.drawImage(actor.image,...actor.parts.slice(0,4),0,0,sample.width,sample.height);
      const pixels=ctx.getImageData(0,0,sample.width,sample.height).data;
      let bottom=0;
      for (let i=3;i<pixels.length;i+=4) if(pixels[i]>=128)bottom=Math.floor((i-3)/4/sample.width)+1;
      return {...p,box,shell:shell?.box??null,bootBottom:box[1]+bottom,
        wallTop:Math.round(layout.top+tileY*layout.tileHeight),
        actorIndex,layerIndex};
    };
  });
}

async function screenshot(page,name) {
  if (output) await page.locator('#board').screenshot({path:path.join(output,name+'.png')});
}
async function practiceChecks(browser,origin) {
  const page=await browser.newPage({viewport:{width:1280,height:850},reducedMotion:'reduce'});
  await prepare(page,origin,true);
  await page.locator('#lan-open').click();
  await page.locator('#practice-start').click();
  async function steps(n) {
    await page.evaluate(n=>{
      window.gameClock ??= performance.now();
      for(let i=0;i<n;i++) nextGameFrame(window.gameClock+=1000/60);
    }, n);
  }
  async function walk(key,n) {
    await page.keyboard.down(key);
    try {await steps(n);} finally {await page.keyboard.up(key);}
    await steps(2);
  }
  async function restart() {
    await page.locator('#field-pause').click();
    await page.locator('#practice-restart').click();
    await steps(1);
  }
  const read=(x,y)=>page.evaluate(([x,y])=>readScene(x,y),[x,y]);
  await steps(1);
  const depth=[];
  for(const [name,row,x,walkX,walkY,side] of [
    ['stone-front',2,2,0,19,'ArrowRight'],['stone-back',2,2,0,15,'ArrowRight'],
    ['crate-front',3,2,34,36,'ArrowLeft'],['crate-back',3,2,34,32,'ArrowLeft'],
  ]) {
    if (walkX) await walk('ArrowRight',walkX);
    await walk('ArrowDown',walkY);
    await walk(side,12);
    const scene=await read(x,row);
    depth.push({name,front:scene.y>row+.5,observed:scene.actorIndex>scene.layerIndex,
      found:scene.actorIndex>=0 && scene.layerIndex>=0,x:scene.x,y:scene.y});
    await screenshot(page,name);
    await restart();
  }
  await walk('ArrowRight',17);
  await walk('ArrowDown',20);
  const wall=await read(2,2);
  await screenshot(page,'boots-above-stone');
  await restart();
  await page.keyboard.press('Space');
  await steps(165);
  const frozen=await read(2,2);
  await screenshot(page,'trapped');
  await walk('ArrowDown',32);
  const down=await read(2,2);
  await screenshot(page,'trapped-down');
  await walk('ArrowUp',48);
  const up=await read(2,2);
  await screenshot(page,'trapped-up');
  await page.close();
  return {depth,wall,freeze:[frozen,down,up]};
}

async function roomChecks(browsers,origin) {
  const pages=await Promise.all(browsers.map(browser=>browser.newPage({reducedMotion:'reduce'})));
  const [host,guest]=pages;
  try {
    await prepare(host,origin,false);
    await host.locator('#settings-open').click();
    await host.locator('#start').click();
    await host.waitForFunction(()=>BubbleNet.session?.code);
    const code=await host.evaluate(()=>BubbleNet.session.code);
    await prepare(guest,origin+'/?room='+code,false);
    await host.waitForFunction(()=>BubbleNet.state?.players.every(p=>p.connected));
    await host.locator('#start').click();
    await Promise.all(pages.map(page=>page.waitForFunction(()=>window.lastScene?.live &&
      document.body.dataset.phase==='playing' && !document.hidden &&
      document.getElementById('loading-art').hidden && BubbleNet.state?.lanHosted)));
    await host.locator('#board').focus();
    await host.keyboard.press('Space');
    // Cross the bomb's own row when the splash appears, so both observers
    // have a recent moving frame to interpolate from at the instant of capture.
    await host.waitForFunction(()=>BubbleNet.state.game.bombs.some(b=>b.owner===0 && b.timer<.36));
    await host.keyboard.down('ArrowRight');
    try {await Promise.all(pages.map(p=>p.waitForFunction(()=>frozenFrames.length>=4)));}
    finally {await host.keyboard.up('ArrowRight');}
    await host.keyboard.down('ArrowDown');
    try {await Promise.all(pages.map(p=>p.waitForFunction(()=>frozenFrames.length>=15)));}
    finally {await host.keyboard.up('ArrowDown');}
    return await Promise.all(pages.map(p=>p.evaluate(()=>{
      const first=frozenFrames[0];
      const err=f=>Math.hypot(f.x-f.serverX,f.y-f.serverY);
      return {frames:frozenFrames.length,firstError:err(first),
        maxError:Math.max(...frozenFrames.map(err)),
        traveled:Math.max(...frozenFrames.map(f=>Math.hypot(f.x-first.serverX,f.y-first.serverY)))};
    })));
  } finally {await Promise.all(pages.map(p=>p.close()));}
}

async function main() {
  if(output)await fs.mkdir(output,{recursive:true});
  const server=fork(path.join(root,'server.cjs'),[],{env:{...process.env,HOST:'127.0.0.1',PORT:'0',BUBBLE_LAN_HOST:'1'},stdio:['ignore','ignore','inherit','ipc']});
  const browsers=[];
  try {
    const [{port}]=await Promise.race([once(server,'message'),once(server,'exit').then(()=>{throw Error('Room server failed to start');})]);
    const engine=process.argv[2]==='webkit'?webkit:chromium;
    browsers.push(await engine.launch());
    const origin='http://127.0.0.1:'+port;
    const {depth,wall,freeze}=await practiceChecks(browsers[0],origin);
    browsers.push(await engine.launch());
    const room=await roomChecks(browsers,origin);
    console.log(JSON.stringify({depth,wall,freeze,room}));
    for(const sample of depth) {
      assert(sample.found,sample.name+': both actor and obstacle should be drawn');
      assert.equal(sample.front,sample.name.endsWith('front'));
      assert.equal(sample.observed,sample.front,sample.name+': wrong occlusion at contact');
    }
    assert(wall.bootBottom<=wall.wallTop+1,'Boot pixels extend into the wall');
    for(const p of freeze) {
      assert(p.trapped>0 && p.shell,'The actor remains in a visible bubble');
      for(const key of ['x','y','box','shell'])assert.deepEqual(p[key],freeze[0][key],key+' drifted while trapped');
    }
    for(const view of room)assert(view.maxError<1e-6 && view.traveled<1e-6,'Trapped network rendering drifted');
  } finally {await Promise.allSettled(browsers.map(browser=>browser.close()));server.kill();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
