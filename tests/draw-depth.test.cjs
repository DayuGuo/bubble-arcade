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
});

function drawScene(tile, player, pushes=[], monsters=[], effects={}) {
  const records=[];
  const window={
    BubbleGame:rules, HudArt:{},
    WorldArt:{layout:()=>({left:112,top:74,width:1024,height:684,tileWidth:64,tileHeight:54}),drawBackground(){}},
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
      bubble(_ctx,b,x,y){records.push({name:'bubble',x,y});},
    },
  };
  vm.runInNewContext(source,{window});
  const tiles=Array.from({length:7},()=>Array(7).fill('.'));
  tiles[3][3]=tile;
  const canvas={getContext:()=>({save(){},restore(){},fillRect(x,y,w,h){records.push({name:'gauge',color:this.fillStyle,x,y,w,h});}})};
  const p={id:0,alive:true,team:0,dir:'down',x:3-rules.PLAYER_RADIUS,y:3.5,...player};
  window.BubbleArt.drawBoard(canvas,{width:7,height:7,map:'sakura',tiles,players:[p],pushes,monsters,
    bombs:[],blasts:[],items:[],stats:{elapsed:1},...effects},{time:1});
  return records;
}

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
