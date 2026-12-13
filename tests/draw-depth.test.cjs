'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const vm = require('node:vm');
const rules = require('../game.js');
const source = readFileSync(require.resolve('../draw.js'),'utf8');

test('adventure camera follows a solo player, fits separated partners and preserves both sprite anchors',()=>{
  const media = {matches:false};
  const window={matchMedia:()=>media};
  vm.runInNewContext(readFileSync(require.resolve('../world-art.js'),'utf8'),{window,Image:class {}});
  const positions=[[1.25,1.25],[19.75,1.25],[1.25,13.75],[19.75,13.75],[10.5,7.5]];
  const field=window.WorldArt.layout({map:'sakura',width:21,height:15});
  const party = points=>points.map(([x,y])=>({x,y,alive:true}));
  function check(players) {
    const view=window.WorldArt.adventureView({players},field);
    for(const p of players) {
      const px=field.left+p.x*field.tileWidth;
      const feet=field.top+(p.y+rules.PLAYER_RADIUS)*field.tileHeight;
      assert.ok((px-view.x-36)*view.scale>=0 && (px-view.x+36)*view.scale<=view.width);
      assert.ok((feet-view.y-91)*view.scale>=0 && (feet-view.y+1)*view.scale<=view.height);
    }
    return view;
  }
  for(const pos of positions) {
    assert.equal(check(party([pos])).scale,1);
    for(const other of positions) check(party([pos,other]));
  }
  assert.ok(check(party([positions[0],positions[3]])).scale<.8);
  media.matches=true;
  const phone=check(party([positions[3]]));
  assert.equal(phone.width,phone.height);
  const [defeated] = party([positions[0]]);
  const view = window.WorldArt.adventureView({players:party([positions[3]]),adventure:{clear:{monsters:[defeated]}}},field);
  const x = (field.left + defeated.x * field.tileWidth - view.x) * view.scale;
  const y = (field.top + defeated.y * field.tileHeight - view.y) * view.scale;
  assert.ok(x >= 48 && x <= view.width - 48);
  assert.ok(y >= 78 && y <= view.height - 24);
});

function drawScene(tile, player, pushes=[], monsters=[], effects={}, options={}) {
  const records=[];
  const window={
    BubbleGame:rules, HudArt:{},
    WorldArt:{layout:()=>({left:112,top:74,width:1024,height:684,tileWidth:64,tileHeight:54}),adventureView:()=>null,drawBackground(){}},
    ActorArt:{
      draw(_ctx,_id,_direction,stride,pose){records.push({name:'actor',stride,pose});},
      drawMonster(_ctx,m,x,feet){records.push({name:'monster',id:m.id,x,feet});},
    },
    BubbleObjects:{
      item(_ctx,type){records.push({name:'item',type});},
      prop(_ctx,name){records.push({name});},
      actorShadow(_ctx,_id,x,y){records.push({name:'feet',x,y});},
      shell(_ctx,x,y){records.push({name:'shell',x,y});},
      blast(_ctx,cell,x,y,w,h,time,opacity=1){records.push({name:'water',edges:cell.edges,x,y,w,h,time,opacity});},
      clawPrint(_ctx,dir,x,y){records.push({name:'track',dir,x,y});},
      tideTile(_ctx,phase,x,y){records.push({name:'tide',phase,x,y});},
      skillTile(_ctx,kind,phase,x,y,w,h){records.push({name:'skill',kind,phase,x,y,w,h});},
      bubble(_ctx,b,x,y){records.push({name:'bubble',x,y});},
    },
  };
  vm.runInNewContext(source,{window});
  const tiles=Array.from({length:7},()=>Array(7).fill('.'));
  tiles[3][3]=tile;
  const canvas={getContext:()=>({setTransform(){},save(){},restore(){},fillRect(x,y,w,h){records.push({name:'gauge',color:this.fillStyle,x,y,w,h});}})};
  const p={id:0,alive:true,team:0,dir:'down',x:3-rules.PLAYER_RADIUS,y:3.5,...player};
  window.BubbleArt.drawBoard(canvas,{width:7,height:7,map:'sakura',tiles,players:[p],pushes,monsters,
    bombs:[],blasts:[],items:[],stats:{elapsed:1},...effects},{time:1,...options});
  return records;
}

test('only adventure paints a heart for the shared needle pickup on the ground',()=>{
  const items=[{type:'needle',x:1,y:1},{type:'shield',x:2,y:1}];
  for(const mode of ['adventure','battle','teams']) {
    const icons=drawScene('.',{},[],[],{mode,items}).filter(r=>r.name==='item').map(r=>r.type);
    assert.deepEqual(icons,[mode==='adventure'?'heart':'needle','shield']);
    assert.equal(items[0].type,'needle');
  }
});

test('the dragon cannot hide a nearby player or their locked tile, even with motion reduced',()=>{
  const boss={id:6,kind:'leviathan',x:3.5,y:4.1,phase:'warn',attack:'cross',phaseTime:.4,
    attackTiles:[{x:3,y:3},{x:4,y:3}],anchors:[{x:3,y:3}]};
  for(const reducedMotion of [false,true]){
    const order=x=>drawScene('.',{x,y:3.5},[],[boss],{},{reducedMotion})
      .filter(r=>r.name!=='feet').map(r=>r.name==='tide'?r.x:r.name);
    assert.deepEqual(order(3.5),[368,'monster','actor',304]);
    assert.deepEqual(order(1.5),[368,'actor','monster',304]);
  }
});

test('actors beside cover stay visible at its centerline, and walk behind its far side',()=>{
  for(const tile of ['#','+','X']) {
    for(const x of [3-rules.PLAYER_RADIUS,4+rules.PLAYER_RADIUS]) {
      for(const [y,behind] of [[3.45,true],[3.5,false],[3.55,false]]) {
        const paint=drawScene(tile,{x,y}).filter(r=>r.name!=='feet');
        assert.equal(paint[0].name==='actor',behind,`${tile} from (${x},${y})`);
      }
    }
  }
  const slide=[{x:3,y:3,fromX:3,fromY:2,ttl:.09,duration:.18}];
  assert.equal(drawScene('X',{y:3.1},slide).at(-1).name,'actor','use the moving footprint during a slide');
});

test('a trapped sprite and shell share the foot anchor at the edge of the collision footprint',()=>{
  const x=3.5, y=3-rules.PLAYER_RADIUS;
  const records=drawScene('#',{x,y,moving:true,trapped:1});
  assert.deepEqual(records.find(r=>r.name==='feet'),{name:'feet',x:336,y:236});
  assert.deepEqual(records.find(r=>r.name==='actor'),{name:'actor',stride:0,pose:'trapped'});
  assert.deepEqual(records.find(r=>r.name==='shell'),{name:'shell',x:336-39,y:236-93});
  assert.equal(records.at(-1).name,'stone');
});

test('monsters use player ground coordinates and walk in front of or behind the same cover',()=>{
  for(const y of [3.4,3.6]) {
    const m={id:2,kind:'moss',x:3.5,y};
    const records=drawScene('#',{x:1.5,y:1.5},[],[m]);
    const creature=records.find(r=>r.name==='monster');
    assert.deepEqual(creature,{name:'monster',id:2,x:336,feet:Math.round(74+(y+rules.PLAYER_RADIUS)*54)});
    assert.equal(records.indexOf(creature)>records.findIndex(r=>r.name==='stone'),y>3.5);
  }
});

test('echo lanes and crab tracks paint the affected tiles under actors, and omit passed charge tiles',()=>{
  const m={id:4,kind:'hermit',x:2.8,y:3.5,phase:'charge',phaseTime:.3,dir:'right',
    trail:[{x:2,y:3},{x:3,y:3},{x:4,y:3}]};
  const cells=[{x:4,y:3,edges:4}];
  const duringSplash=drawScene('.', {}, [], [], {echoes:[{delay:.51,cells}]});
  assert.ok(!duringSplash.some(entry=>entry.name==='water'));
  const paint=drawScene('.', {}, [], [m], {items:[{type:'shield',x:4,y:3}],echoes:[{delay:.5,cells}]});
  assert.deepEqual(paint.slice(0,4),[
    {name:'item',type:'shield'},
    {name:'water',edges:4,x:368,y:236,w:64,h:54,time:0,opacity:.32},
    {name:'track',dir:'right',x:304,y:236},
    {name:'track',dir:'right',x:368,y:236},
  ]);
  m.phase='stunned';
  assert.ok(!drawScene('.',{},[],[m]).some(r=>r.name==='track'));

  // With both characters in the starting tile, its warning must remain
  // visible even when the crab is already past that tile's midpoint.
  Object.assign(m,{phase:'warn',x:2.8});
  const warning=drawScene('.',{x:2.6,y:3.5},[],[m]);
  const start=warning.findIndex(r=>r.name==='track' && r.x===240 && r.y===236);
  assert.ok(start>warning.findIndex(r=>r.name==='monster'));
  assert.ok(start>warning.findIndex(r=>r.name==='actor'));
});

test('overlapping echoes paint one faint water silhouette and give way to a live blast',()=>{
  const horizontal={x:4,y:3,edges:5}, vertical={x:4,y:3,edges:10};
  const echoes=[{delay:.4,cells:[horizontal]},{delay:.2,cells:[vertical]}];
  const water=blasts=>drawScene('.',{},[],[],{echoes,blasts}).filter(r=>r.name==='water');
  const ghosts=water([]);
  assert.equal(ghosts.length,1);
  const [ghost]=ghosts;
  assert.equal(ghost.edges,15);
  assert.ok(ghost.opacity>0 && ghost.opacity<.5);
  assert.deepEqual([horizontal.edges,vertical.edges],[5,10]);
  const live=water([{...horizontal,ttl:.4}]);
  assert.deepEqual(live,[{...ghost,edges:5,time:1,opacity:1}]);
});

test('rolling bubble visuals and depth follow their interpolated location',()=>{
  const bomb={x:3,y:2,motion:{fromX:3,fromY:2,toX:3,toY:3,duration:.14,remaining:.07}};
  const records=drawScene('.', {x:3.5,y:3.2}, [], [], {bombs:[bomb]});
  assert.deepEqual(records[0],{name:'bubble',x:308,y:203});
});

test('dragon danger markers match the locked tiles and its health gauge stays above cover',()=>{
  const boss={id:6,kind:'leviathan',x:3.5,y:3.3,hp:2,maxHp:6,phaseTime:.3,
    attackTiles:[{x:2,y:4},{x:3,y:4}]};
  for(const phase of ['warn','strike','recover']){
    const marks=drawScene('#',{},[],[{...boss,phase}]);
    const tiles=marks.filter(mark=>mark.name==='tide');
    assert.deepEqual(tiles,phase==='recover'?[]:[
      {name:'tide',phase,x:240,y:290},{name:'tide',phase,x:304,y:290}
    ]);
    assert.ok(marks.findIndex(mark=>mark.name==='gauge')>marks.findIndex(mark=>mark.name==='stone'));
    assert.equal(marks.find(mark=>mark.color==='#e5485e').w,24);
  }
});

test('one-heart summoned guardians have a smaller, unsegmented health bar',()=>{
  const guardian={kind:'snowBoss',x:3.5,y:3.5,phase:'stalk',hp:1,maxHp:1,summoned:true};
  const gauges=drawScene('.',{},[],[guardian]).filter(mark=>mark.name==='gauge');
  assert.equal(gauges.find(mark=>mark.color==='#e97367').w,32);
  assert.ok(!gauges.some(mark=>mark.color==='#493440'));
});

test('stage and dragon skills paint each locked tile at foot level, including under the targeted player',()=>{
  const tiles=[{x:3,y:3},{x:4,y:3}];
  function verify(records,kind,phase) {
    const marks=records.filter(record=>record.name==='skill');
    assert.deepEqual(marks,tiles.map(({x,y})=>({name:'skill',kind,phase,x:112+x*64,y:74+y*54,w:64,h:54})));
    assert.ok(records.indexOf(marks[0])>records.findIndex(record=>record.name==='actor'));
    assert.ok(!records.some(record=>record.name==='tide'));
  }
  for (const phase of ['warn','strike']) {
    for (const kind of ['pincer','feather','slime']) {
      verify(drawScene('.',{x:3.5,y:3.99},[],[],{adventure:{skill:{kind,phase,tiles,time:.2}}}),kind,phase);
    }
    for (const secondPulse of [false,true]) {
      const boss={kind:'leviathan',x:2,y:2,hp:6,maxHp:6,attack:'frostPincer',phase,
        secondPulse,attackTiles:tiles,phaseTime:.2};
      verify(drawScene('.',{x:3.5,y:3.5},[],[boss]),secondPulse?'pincer':'feather',phase);
    }
  }
});

test('map bosses mark only locked ground during a cast and keep three health segments visible behind cover',()=>{
  const boss={kind:'sakuraBoss',x:3.5,y:3.25,hp:1,maxHp:3,phaseTime:.3,
    attackTiles:[{x:2,y:3},{x:4,y:3}]};
  for(const phase of ['warn','strike','recover','stalk']){
    const paint=drawScene('#',{x:2.5,y:3.98},[],[{...boss,phase}]);
    const marks=paint.filter(entry=>entry.name==='skill');
    const expected=phase==='warn'||phase==='strike' ? boss.attackTiles : [];
    assert.deepEqual(marks,expected.map(({x,y})=>({
      name:'skill',kind:boss.kind,phase,x:112+x*64,y:74+y*54,w:64,h:54,
    })));
    if(marks.length) assert.ok(paint.indexOf(marks[0])>paint.findIndex(entry=>entry.name==='actor'));
    assert.ok(paint.findIndex(entry=>entry.name==='gauge')>paint.findIndex(entry=>entry.name==='stone'));
    assert.equal(paint.filter(entry=>entry.color==='#493440').length,2);
  }
});

test('a leaping deer keeps its shadow on the floor and its health bar above the sprite',()=>{
  const deer={id:2,kind:'sakuraBoss',x:1.5,y:2.5,hp:3,maxHp:3,phase:'warn',phaseTime:.175,
    attackTiles:[{x:3,y:4}],landing:{x:3,y:4}};
  for (const reducedMotion of [false,true]) {
    const paint=drawScene('.',{x:1,y:1},[],[deer],{},{reducedMotion});
    const groundX=reducedMotion ? 1.5 : 2.5, groundY=reducedMotion ? 2.5 : 3.5;
    const x=112+groundX*64, feet=Math.round(74+(groundY+rules.PLAYER_RADIUS)*54);
    const shadow=paint.filter(entry=>entry.name==='feet').at(-1);
    const sprite=paint.find(entry=>entry.name==='monster');
    assert.deepEqual([shadow.x,shadow.y],[x,feet]);
    assert.deepEqual([sprite.x,sprite.feet],[x,feet-(reducedMotion?0:30)]);
    const fill=paint.find(entry=>entry.color==='#e97367');
    assert.deepEqual([fill.x,fill.y],[x-25,sprite.feet-99]);
  }
});

test('each map boss has a distinct warning and impact that fit the locked tile with reduced motion',()=>{
  const window={
    BubbleAssets:{
      objects(){},
      sheet:name=>({image:{src:'assets/art/'+name+'.webp',naturalWidth:1254}}),
    },
  };
  const sheet=readFileSync(require.resolve('../object-art.js'),'utf8');
  vm.runInNewContext(sheet,{window});
  const kinds=['sakuraBoss','harborBoss','gardenBoss','marketBoss','snowBoss','ruinsBoss','orchardBoss','lavaBoss',
    'pincer','feather','slime','tide'];
  for(const [index,kind] of kinds.entries()) for(const phase of ['warn','strike']){
    const draws=[],rings=[];
    const ctx={save(){},restore(){},globalAlpha:1,drawImage(...args){draws.push(args)},
      beginPath(){},fill(){},ellipse(...args){rings.push(args)},stroke(){this.strokeWidth=Math.max(this.strokeWidth||0,this.lineWidth);}};
    window.BubbleObjects.skillTile(ctx,kind,phase,100,80,64,54,.1,true);
    assert.equal(draws.length,1);
    const [atlas,sx,sy,sw,sh,dx,dy,dw,dh]=draws[0];
    assert.equal(atlas.src,'assets/art/boss-skills.webp');
    const column=index%4,row=Math.floor(index/4);
    const edge=n=>Math.round(n*atlas.naturalWidth/4);
    assert.deepEqual([sx,sy,sx+sw,sy+sh],[edge(column),edge(row),edge(column+1),edge(row+1)]);
    assert.ok(dx>=100&&dx+dw<=164&&dy>=80&&dy+dh<=134);
    assert.equal(rings.length, phase==='warn'?1:0);
    if(phase==='warn'){
      const [cx,cy,rx,ry]=rings[0];
      assert.deepEqual([cx,cy],[132,107]);
      assert.ok(rx>dw/2&&ry>dh/2, 'Warning ring should remain visible around the emblem');
      assert.ok(rx+ctx.strokeWidth/2<=32&&ry+ctx.strokeWidth/2<=27);
    } else assert.ok(dw>=48&&dh>=48, 'Strike fills the marked tile');
    const staticAlpha=ctx.globalAlpha;
    ctx.globalAlpha=1;
    window.BubbleObjects.skillTile(ctx,kind,phase,100,80,64,54,.7,true);
    assert.equal(ctx.globalAlpha,staticAlpha);
  }
  const rings=[],ticks=[],draws=[];
  const ctx={save(){},restore(){},globalAlpha:1,drawImage(...args){draws.push(args)},
    beginPath(){},fill(){},stroke(){},moveTo(){},lineTo(...args){ticks.push(args)},ellipse(...args){rings.push(args)}};
  window.BubbleObjects.tideTile(ctx,'warn',100,80,64,54,.5,true,true);
  assert.equal(rings.length,1);
  assert.equal(ticks.length,4);
  assert.equal(draws.length,0,'A locked warning keeps the player visible');
  window.BubbleObjects.tideTile(ctx,'strike',100,80,64,54,.5,true,true);
  assert.equal(draws.length,1,'The locked tile is still struck');
});
