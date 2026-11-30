'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const vm = require('node:vm');
const rules = require('../game.js');
const source = readFileSync(require.resolve('../draw.js'),'utf8');

test('network smoothing clears a corner with the full footprint and stops at the impact frame',()=>{
  const window={BubbleGame:rules,WorldArt:{},HudArt:{},ActorArt:{},BubbleObjects:{}};
  vm.runInNewContext(source,{window});
  const tiles=['.....','.....','..#..','.....'];
  const player=(x,y)=>({id:0,alive:true,x,y});
  const blend=(from,to)=>window.BubbleArt.playerBlendOrigin(from,to,tiles);
  const from=player(2.08,1.70);
  assert.equal(blend(from,player(1.65,2.14)),null,'the interpolated foot would enter the stone corner');
  assert.ok(blend(player(1.82,1.60),player(1.60,1.82)),'passing outside the corner remains smooth');
  assert.ok(blend(player(1.78,2.3),player(1.78,2.8)),'walking against the side remains smooth');
  assert.equal(blend(from,{...player(2.18,1.70),trapped:4}),null);
  assert.equal(blend(from,{...player(2.18,1.70),alive:false}),null);
});

function drawScene(tile, player, pushes=[]) {
  const records=[];
  const window={
    BubbleGame:rules, HudArt:{},
    WorldArt:{layout:()=>({left:112,top:74,width:1024,height:684,tileWidth:64,tileHeight:54}),drawBackground(){}},
    ActorArt:{draw(_ctx,_id,_direction,stride,pose){records.push({name:'actor',stride,pose});}},
    BubbleObjects:{
      prop(_ctx,name){records.push({name});},
      actorShadow(_ctx,_id,x,y){records.push({name:'feet',x,y});},
      shell(_ctx,x,y){records.push({name:'shell',x,y});},
    },
  };
  vm.runInNewContext(source,{window});
  const tiles=Array.from({length:7},()=>Array(7).fill('.'));
  tiles[3][3]=tile;
  const canvas={getContext:()=>({save(){},restore(){}})};
  const p={id:0,alive:true,team:0,dir:'down',x:3-rules.PLAYER_RADIUS,y:3.5,...player};
  window.BubbleArt.drawBoard(canvas,{width:7,height:7,map:'sakura',tiles,players:[p],pushes,
    bombs:[],blasts:[],items:[],stats:{elapsed:1}},{time:1});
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
