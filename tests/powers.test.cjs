const test = require('node:test');
const assert = require('node:assert/strict');
const {createGame} = require('../game');
const {snapshot} = require('./checkpoint.cjs');
const step = 1/30;

function arena(seats = [0]) {
  const game = createGame({mode:'adventure',seats,countdown:0,seed:83});
  for (let y=1; y<game.height-1; y++) game.tiles[y].fill('.',1,game.width-1);
  game.monsters.length = game.items.length = 0;
  game.adventure.spawnIn = 999;
  return game;
}

function finishWave(game) {
  game.monsters.length = 0;
  game.adventure.waveKills = game.adventure.waveTarget;
  game.update(1.2);
}

test('a cleared wave freezes the entire engine until each player learns one distinct power', () => {
  const game = arena([0,1]);
  assert.equal(game.choosePower(0,'roll'),false);
  game.players[1].alive = false;
  game.players[1].hp = 0;
  game.update(step,{0:{drop:true}});
  finishWave(game);
  assert.deepEqual(game.adventure.draft,{wave:1,pending:[0,1]});
  const stopped = snapshot(game);
  game.update(1,{0:{drop:true,dx:1}});
  assert.deepEqual(snapshot(game),stopped);
  for (const [id,power] of [[3,'lure'],[0,'bogus'],['0','echo']]) assert.equal(game.choosePower(id,power),false);
  assert.equal(game.choosePower(1,'echo'),true);
  assert.equal(game.choosePower(1,'roll'),false);
  assert.deepEqual(game.adventure.draft.pending,[0]);
  const restored = createGame({snapshot:snapshot(game)});
  assert.equal(restored.choosePower(0,'lure'),true);
  assert.equal(restored.adventure.wave,2);
  assert.equal(restored.players[1].hp,1);
  assert.deepEqual(restored.players.map(p=>p.powers),[['lure'],['echo']]);
  finishWave(restored);
  assert.equal(restored.choosePower(0,'lure'),false);
  assert.equal(restored.choosePower(0,'echo'),true);
  assert.equal(restored.choosePower(1,'roll'),true);
  assert.equal(restored.adventure.wave,3);
  assert.deepEqual(restored.players.map(p=>p.powers),[['lure','echo'],['echo','roll']]);
  assert.deepEqual(arena().players[0].powers,[]);
  assert.equal(typeof createGame({mode:'battle'}).choosePower,'undefined');
});

test('planting in lingering adventure water gives the new bubble its full fuse in solo and co-op', () => {
  for (const seats of [[0],[0,1]]) {
    const game = arena(seats), owner = game.players[0], planter = game.players.at(-1);
    Object.assign(owner,{x:4.5,y:4.5});
    if (planter !== owner) Object.assign(planter,{x:5.5,y:4.5});
    game.update(step,{0:{drop:true}});
    const fuse = game.bombs[0].timer;
    game.update(fuse + step);
    assert.ok(game.blasts.some(b=>b.x===Math.floor(planter.x) && b.y===4));
    assert.equal(planter.hp,planter === owner ? 2 : 3);

    game.update(step,{[planter.id]:{drop:true}});
    assert.equal(game.bombs[0].timer,fuse);
    game.update(fuse - .1);
    assert.equal(game.blasts.length,0);
    assert.equal(game.bombs.length,1);
    assert.equal(planter.hp,planter === owner ? 2 : 3);
    game.update(.12);
    assert.equal(game.bombs.length,0);
    assert.equal(planter.hp,planter === owner ? 1 : 2);
  }
});

test('a fresh adventure wave still chains, and active battle water still ignites a new bubble', () => {
  for (const mode of ['adventure','battle']) {
    const game = mode === 'adventure' ? arena([0,1]) : createGame({mode,seats:[0,1],countdown:0});
    const [p1,p2] = game.players;
    game.tiles[1].fill('.',3,6);
    Object.assign(p1,{x:3.5,y:1.5,shield:5});
    Object.assign(p2,{x:4.5,y:1.5,shield:5});
    game.update(step,{0:{drop:true}});
    const fuse = game.bombs[0].timer;
    game.update(mode === 'adventure' ? fuse - .1 : fuse + step);
    game.update(step,{1:{drop:true}});
    assert.equal(game.bombs.find(b=>b.owner===1).timer,mode === 'adventure' ? fuse : 0);
    game.update(.15);
    assert.equal(game.bombs.length,0);
    assert.ok(game.blasts.some(b=>b.x===4 && b.y===2),'the second bubble produced its own burst');
  }
});

test('echo repeats the original footprint after its warning, and can chain a newly placed water bubble', () => {
  const game = arena([0,1]), [owner,partner] = game.players;
  owner.powers.push('echo','lure');
  Object.assign(owner,{x:4.5,y:4.5,power:4});
  Object.assign(partner,{x:4.5,y:5.5});
  game.tiles[4][6] = '+';
  game.update(step,{0:{drop:true}});
  const b = game.bombs[0];
  assert.ok(b.echo && b.lure);
  b.timer = 0;
  game.update(step);
  assert.equal(owner.hp,2);
  assert.equal(partner.hp,3);
  assert.equal(game.echoes.length,1);
  const original = game.echoes[0].cells.map(c=>[c.x,c.y]);
  assert.ok(original.some(([x,y])=>x===6 && y===4));
  assert.ok(!original.some(([x,y])=>x===7 && y===4));
  game.update(.50);
  assert.equal(game.blasts.length,0);
  assert.equal(game.echoes.length,1);
  game.update(step,{1:{drop:true}});
  const copy = createGame({snapshot:snapshot(game)});
  for (const current of [game,copy]) {
    current.players[0].immune=0;
    current.update(.32);
    assert.equal(current.blasts.length,0);
    current.update(.13);
    assert.equal(current.echoes.length,0);
    assert.equal(current.bombs.length,0,'echo triggers the later bubble');
    assert.ok(current.blasts.some(c=>c.x===6 && c.y===4));
    assert.ok(!current.blasts.some(c=>c.x===7 && c.y===4),'cleared crate does not extend echo');
    assert.equal(current.players[0].hp,1);
    assert.equal(current.players[1].hp,2,'partner takes their own chained bubble');
  }
  assert.deepEqual(snapshot(game),snapshot(copy));
});

test('rolling requires the owner to exit and approach, slides until cover, keeps its fuse and respects both players', () => {
  const game = arena([0,1]), [p1,p2] = game.players;
  p1.powers = ['roll'];
  Object.assign(p1,{x:4.5,y:4.5});
  Object.assign(p2,{x:6.5,y:4.5});
  game.update(step,{0:{drop:true}});
  const b = game.bombs[0];
  game.update(.38,{0:{dx:-1},1:{dx:-1}});
  assert.equal(b.x,4);
  assert.equal(b.motion,undefined,'walking off the bubble or a partner approaching it does not kick it');
  game.update(.45,{0:{dx:1}});
  assert.equal(b.x,4,'partner blocks the tile beyond the bubble');
  p2.y=6.5;
  game.tiles[4][8] = '#';
  game.update(.1,{0:{dx:1}});
  assert.ok(b.motion);
  const restored = createGame({snapshot:snapshot(game)});
  for (const current of [game,restored]) {
    current.update(.58);
    assert.deepEqual([current.bombs[0].x,current.bombs[0].y],[7,4]);
    assert.equal(current.bombs[0].motion,undefined);
    assert.ok(current.bombs[0].timer<1);
    current.update(1);
    assert.equal(current.bombs.length,0);
    assert.ok(current.blasts.some(blast=>blast.x===7 && blast.y===4));
  }
  assert.deepEqual(snapshot(game),snapshot(restored));
});

test('rolling into active water explodes in its occupied tile before the fuse runs down', () => {
  const game=arena(), p=game.players[0];
  Object.assign(p,{x:1.77,y:1.5,powers:['roll']});
  game.bombs.push({x:2,y:1,owner:0,power:1,timer:2,roll:true});
  game.blasts.push({x:3,y:1,owner:0,ttl:.7,edges:0});
  game.update(.15,{0:{dx:1}});
  assert.equal(game.bombs.length,0);
  assert.ok(game.blasts.some(c=>c.x===4 && c.y===1));
});

test('nearby ordinary monsters follow a lure around corners but distant or walled-off lures do not draw them', () => {
  function chase(bubble, obstacles) {
    const game = arena();
    const monster={id:33,kind:'moss',x:4.5,y:3.5,target:null};
    game.monsters.push(monster);
    Object.assign(game.players[0],{x:1.5,y:3.5});
    if (obstacles) obstacles(game.tiles);
    game.bombs.push({y:3,...bubble,timer:2,owner:0,power:1});
    game.update(.6);
    return monster;
  }
  assert(chase({x:7,lure:true}).x>4.5);
  assert(chase({x:7,lure:false}).x<4.5);
  assert(chase({x:10,lure:true}).x<4.5);
  assert(chase({x:7,lure:true}, tiles=>{for (const row of tiles) row[6]='#';}).x<4.5);
  // The direct step to the east is blocked. The three-step path passes south first.
  assert(chase({x:6,y:4,lure:true}, tiles=>{tiles[3][5]='#';}).y>3.5);
});
