'use strict';

// Exercise the actual keyboard handlers, Canvas sprites, and obstacle depth.
// Set MODEL_SCREENSHOTS to retain before/after pictures of every local scene.
const assert = require('node:assert/strict');
const {fork} = require('node:child_process');
const {once} = require('node:events');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium,webkit} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(process.env.MODEL_TEST_ROOT || path.join(__dirname,'..'));
const output = process.env.MODEL_SCREENSHOTS;

async function prepare(page, origin) {
  await page.addInitScript(()=>{
    window.requestAnimationFrame = callback=>{ window.nextGameFrame=callback; return 1; };
  });
  await page.goto(origin);
  await page.waitForFunction(()=>document.getElementById('loading-art').hidden,undefined,{polling:30});
  await page.evaluate(()=>{
    const board=document.getElementById('board');
    const context=board.getContext('2d');
    const drawImage=context.drawImage.bind(context), prop=BubbleObjects.prop, draw=BubbleArt.drawBoard;
    const cast=['cast','stride'].map(name=>BubbleAssets.sheet(name).image);
    let calls=[];
    context.drawImage=(image,...parts)=>{
      if (cast.includes(image)) {
        calls.push({name:'actor',image,parts,transform:context.getTransform()});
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
    BubbleArt.drawBoard=(canvas,game,options)=>{
      if (canvas!==board) return draw(canvas,game,options);
      calls=[];
      draw(canvas,game,options);
      const p=game.players[0];
      window.lastScene={p:{x:p.x,y:p.y,trapped:p.trapped},layout:WorldArt.layout(game)};
    };
    window.readScene=(tileX,tileY)=>{
      const {layout,p}=lastScene;
      const actorIndex=calls.findIndex(o=>o.name==='actor');
      const shell=calls.find(o=>o.name==='shell');
      const layerIndex=calls.findIndex(o=>['stone','crate'].includes(o.name) &&
        Math.abs(o.x-layout.left-(tileX+.5)*layout.tileWidth)<3 &&
        Math.abs(o.bottom-layout.top-(tileY+1)*layout.tileHeight)<12);
      // Replay all layers, including mirrored poses, with their real transforms.
      const sample=document.createElement('canvas');sample.width=board.width;sample.height=board.height;
      const ctx=sample.getContext('2d');ctx.imageSmoothingQuality='medium';
      for(const call of calls)if(call.name==='actor'){
        ctx.setTransform(call.transform);
        ctx.drawImage(call.image,...call.parts);
      }
      const pixels=ctx.getImageData(0,0,sample.width,sample.height).data;
      let left=sample.width,top=sample.height,right=0,bottom=0;
      for(let i=0;i<pixels.length/4;i++)if(pixels[i*4+3]>=128){
        const x=i%sample.width,y=Math.floor(i/sample.width);
        left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x+1);bottom=y+1;
      }
      if(!bottom)throw Error('Player is missing from the field');
      return {...p,box:[left,top,right-left,bottom-top],shell:shell?.box??null,bootBottom:bottom*layout.height/board.height,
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
  await prepare(page,origin);
  await page.locator('[data-play-mode="battle"]').click();
  await page.locator('#play-bots').selectOption('0');
  await page.locator('#play-start').click();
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

async function main() {
  if(output)await fs.mkdir(output,{recursive:true});
  const server=fork(path.join(root,'server.cjs'),[],{env:{...process.env,HOST:'127.0.0.1',PORT:'0'},stdio:['ignore','ignore','inherit','ipc']});
  const browsers=[];
  try {
    const [{port}]=await Promise.race([once(server,'message'),once(server,'exit').then(()=>{throw Error('Static server failed to start');})]);
    const engine=process.argv[2]==='webkit'?webkit:chromium;
    browsers.push(await engine.launch());
    const origin='http://127.0.0.1:'+port;
    const {depth,wall,freeze}=await practiceChecks(browsers[0],origin);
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
  } finally {await Promise.allSettled(browsers.map(browser=>browser.close()));server.kill();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
