const test = require('node:test');
const assert = require('node:assert/strict');
const {createGame,mapIds} = require('../game.js');
const {bosses,habitats} = require('../adventure.js');
const {snapshot} = require('./checkpoint.cjs');
const tick = 1/30;
const maps = mapIds.filter(id=>id!=='reef');
const xy = ({x,y})=>[Math.floor(x),Math.floor(y)];

function encounter(map, seats=[0], openCourt=true) {
  const game = createGame({mode:'adventure',map,seats,seed:43,countdown:0});
  const run = game.adventure;
  // Leave the last minion alive at the deadline for the first boss spawn.
  game.monsters.splice(1);
  Object.assign(run,{spawned:run.waveTarget-1,waveKills:run.waveTarget-2,kills:run.waveTarget-2,spawnIn:0});
  game.update(tick);
  assert.deepEqual(game.monsters.map(m=>m.kind),[map]);
  const [minion]=game.monsters;
  minion.armored=false;
  game.blasts.push({x:Math.floor(minion.x),y:Math.floor(minion.y),owner:0,ttl:.15});
  until(game,()=>run.bossId!=null);
  assert.equal(game.monsters.length,1);
  const [boss]=game.monsters;
  assert.equal(boss.kind,map==='reef'?'hermit':map+'Boss');
  assert.equal(boss.hp,3);
  assert.equal(boss.id,run.bossId);
  assert.equal(run.spawned,run.waveTarget);
  // A shared open courtyard allows each attack's unoccluded footprint to be checked.
  if (openCourt) for (const row of game.tiles.slice(1,-1)) row.fill('.',1,-1);
  game.items.length=0;
  return {game,boss};
}

function until(game,condition,inputs) {
  for(let i=0;i<360 && !condition() && !game.result;i++) game.update(tick,inputs?.());
  assert.ok(condition());
}

function steer(p,[x,y]) {
  const dx=x+.5-p.x, dy=y+.5-p.y;
  if (Math.abs(dx)>.1) return {dx:Math.sign(dx)};
  if (Math.abs(dy)>.1) return {dy:Math.sign(dy)};
  return {};
}

test('ordinary loot still drops but a guardian or dragon never leaves an unreachable item on clear',()=>{
  for (const map of [null,...mapIds,'leviathan']) {
    const original=map && map!=='leviathan' ? encounter(map).game :
      createGame({mode:'adventure',map:map || 'sakura',seed:43,countdown:0});
    let rolls=0;
    const game=createGame({snapshot:original,random:()=>{ rolls++; return 0; }});
    const [target]=game.monsters, [x,y]=xy(target);
    if (map) Object.assign(target,{hp:1,phase:map==='reef'?'stunned':'recover',phaseTime:1});
    game.items.length=0;
    game.blasts.push({x,y,owner:0,ttl:.2});
    game.update(tick);
    assert.equal(rolls,2,'preserve the seeded drop and item rolls for the next map');
    assert.deepEqual(game.items,map ? [] : [{x,y,type:'capacity'}],map);
    assert.equal(!!game.adventure.clear,!!map);
  }
});

test('all nine map guardians call a native escort after eight seconds',()=>{
  for (const map of mapIds) {
    const {game,boss}=encounter(map,[0],false);
    const run=game.adventure;
    game.players[0].shield=30;
    game.update(7.9);
    assert.deepEqual(game.monsters,[boss],map);
    game.update(.2);
    assert.equal(game.monsters.length,2,map);
    const [,escort]=game.monsters;
    assert.ok(escort.escort);
    assert.equal(escort.kind,map);
    assert.equal(game.tiles[Math.floor(escort.y)][Math.floor(escort.x)],'.');
    assert.ok(Math.abs(escort.x-game.players[0].x)+Math.abs(escort.y-game.players[0].y)>4);
    if (map==='ruins') assert.equal(escort.armored,true);
    assert.equal(run.waveKills,run.waveTarget-1);
    assert.equal(run.spawned,run.waveTarget);
    assert.equal(run.bossId,boss.id);
  }
});

test('the party size bounds escorts and missed spawn windows do not accumulate',()=>{
  for (const seats of [[0],[0,1]]) {
    const {game,boss}=encounter('garden',seats,false);
    const cap=seats.length+1, run=game.adventure;
    for (const p of game.players) p.shield=120;
    for (let n=1;n<=5;n++) {
      game.update(8);
      // Allow the substep that crosses the eight-second boundary.
      if (n===1) game.update(.25);
      assert.equal(game.monsters.filter(m=>m.escort).length,Math.min(n,cap));
      assert.ok(!run.skill,'escorts keep the guardian’s attack readable');
    }
    const goals=[run.kills,run.waveKills,run.spawned];
    const fighter=game.players.at(-1), previousKOs=fighter.kos;
    // Separate the target from the other escorts, which have had time to
    // converge on the party, and kill it through normal water contact.
    const target=game.monsters.find(m=>m.escort);
    Object.assign(target,{x:8.5,y:7.5,target:null});
    game.blasts.push({x:8,y:7,owner:fighter.id,ttl:.12});
    game.update(tick);
    assert.equal(fighter.kos,previousKOs+1);
    assert.deepEqual([run.kills,run.waveKills,run.spawned],goals);
    assert.equal(game.items.length,0);
    game.update(3);
    assert.equal(game.monsters.length,cap);
    const restored=createGame({snapshot:snapshot(game)});
    for (const round of [game,restored]) {
      round.update(4.3);
      assert.equal(round.monsters.length,cap);
      round.update(1);
      assert.equal(round.monsters.length,cap+1);
      assert.equal(round.adventure.bossId,boss.id);
    }
    assert.deepEqual(snapshot(game),snapshot(restored));
    if (seats.length===2) {
      game.players[1].alive=false;
      const escort=game.monsters.find(m=>m.escort);
      Object.assign(escort,{x:8.5,y:7.5,target:null});
      game.blasts.push({x:8,y:7,owner:0,ttl:.12});
      game.update(8);
      assert.equal(game.monsters.filter(m=>m.escort).length,2,'one survivor faces the solo limit');
    }
  }
});

test('an older checkpoint starts its in-progress guardian on a fresh escort timer',()=>{
  const {game,boss}=encounter('reef');
  game.players[0].shield=60;
  game.update(5);
  const saved=snapshot(game);
  delete saved.monsters.find(m=>m.id===boss.id).escortIn;
  const restored=createGame({snapshot:saved});
  restored.update(7.9);
  assert.equal(restored.monsters.length,1);
  restored.update(.2);
  assert.equal(restored.monsters.length,2);
  assert.equal(restored.monsters[1].kind,'reef');
  assert.ok(restored.monsters[1].escort);
});

test('a guardian’s last hit clears surviving escorts and the next map starts with ordinary monsters',()=>{
  const {game,boss}=encounter('sakura',[0,1]);
  const run=game.adventure;
  for (const p of game.players) p.shield=40;
  game.update(16.1);
  assert.equal(game.monsters.filter(m=>m.escort).length,2);
  const totals=game.players.map(p=>p.kos);
  Object.assign(boss,{x:8.5,y:7.5,hp:1,phase:'recover',phaseTime:1,hitThisOpening:false});
  game.bombs.push({x:8,y:7,owner:1,power:1,timer:0});
  game.update(tick);
  assert.equal(game.monsters.length,0);
  assert.deepEqual(run.clear.monsters.map(m=>m.id),[boss.id]);
  assert.equal(run.waveKills,run.waveTarget);
  assert.deepEqual(game.players.map(p=>p.kos),[totals[0],totals[1]+1]);
  assert.ok(game.blasts.length);
  until(game,()=>run.draft);
  for (const id of [...run.draft.pending]) assert.ok(game.choosePower(id,'echo'));
  game.update(3);
  assert.equal(game.map,'harbor');
  assert.ok(game.monsters.length && game.monsters.every(m=>m.kind==='harbor' && !m.escort));
});

test('one player can beat the courtyard from countdown through two escort spawns with ordinary inputs',()=>{
  const game=createGame({mode:'adventure',map:'sakura',seed:136});
  const player=game.players[0], escorts=new Set();
  const path=[[5.5,1.5],[5.5,3.5],[1.5,3.5],[1.5,1.5]];
  let next=0;
  for (let frame=0;frame<90*30 && !game.adventure.clear && !game.result;frame++) {
    for (const m of game.monsters) if (m.escort) escorts.add(m.id);
    const boss=game.monsters.find(m=>m.id===game.adventure.bossId);
    let [x,y]=path[next];
    if (Math.abs(x-player.x)<.16 && Math.abs(y-player.y)<.16) {
      next=(next+1)%path.length;
      [x,y]=path[next];
    }
    const dir=Math.abs(x-player.x)>.15 ? {dx:Math.sign(x-player.x)} : {dy:Math.sign(y-player.y)};
    const drop=!game.bombs.length && (boss ? boss.phase==='warn' : frame%80===0);
    game.update(tick,{0:{...dir,drop}});
  }
  assert.equal(escorts.size,2);
  assert.deepEqual(game.adventure.clear?.monsters.map(m=>m.kind),['sakuraBoss']);
  assert.ok(player.alive);
  until(game,()=>game.adventure.draft);
});

test('eight guardians each warn and resolve their own footprint; partners and checkpoints preserve the lock',()=>{
  const results=new Set();
  for (const map of maps) {
    const {game,boss} = encounter(map,[0,1]);
    const [p,q]=game.players;
    Object.assign(boss,{x:8.5,y:7.5,target:null,phaseTime:0});
    Object.assign(p,{x:10.5,y:7.5});
    Object.assign(q,{x:6.5,y:6.5});
    game.update(tick);
    assert.equal(boss.phase,'warn',map);
    const cells=structuredClone(boss.attackTiles);
    results.add(cells.map(({x,y})=>x+','+y).sort().join('|'));
    if (map==='snow') assert.deepEqual(cells,[{x:10,y:7},{x:6,y:6}]);
    if (map==='sakura') assert.deepEqual(boss.landing,{x:10,y:7});
    assert.ok(cells.length>0 && cells.every(t=>game.tiles[t.y][t.x]==='.'));
    // Everyone can leave the mark. A partner who steps onto it later is hit.
    Object.assign(p,{x:4.5,y:4.5});
    Object.assign(q,{x:cells[0].x+.5,y:cells[0].y+.5,immune:0});
    game.update(.45);
    assert.deepEqual(boss.attackTiles,cells);
    assert.equal(q.hp,3);
    const restored=createGame({snapshot:snapshot(game)});
    until(game,()=>boss.phase==='strike');
    until(restored,()=>restored.monsters[0].phase==='strike');
    assert.deepEqual(snapshot(game),snapshot(restored));
    assert.deepEqual([p.hp,q.hp],[3,2],map);
    if (map==='sakura') assert.deepEqual(xy(boss),[10,7]);
    if (map==='lava') {
      until(game,()=>boss.phase==='warn' && boss.secondPulse);
      assert.notDeepEqual(boss.attackTiles,cells,'second fire lane independently locks the new heading');
    }
  }
  assert.equal(results.size,8);
});

test('each guardian can be defeated with three timed player bubbles, including in local co-op',()=>{
  for (const seats of [[0],[0,1]]) for (const map of maps) {
    const {game,boss} = encounter(map,seats);
    // Isolate the guardian's openings so the scripted route can test each dodge.
    boss.escortIn=120;
    for(let turn=0;turn<3;turn++) {
      // Stage an approach in the open lane. All warning, attack, opening,
      // movement, bubble fuse and water damage transitions run normally.
      Object.assign(boss,{x:8.5,y:7.5,target:null});
      const attacker=game.players[turn%seats.length];
      for(const p of game.players) Object.assign(p,{x:14.5,y:11.5});
      Object.assign(attacker,{x:11.5,y:7.5});
      if (boss.phase==='recover') until(game,()=>boss.phase==='stalk');
      until(game,()=>boss.phase==='warn');
      // Dodge to a safe tile close to the place where the boss will rest.
      until(game,()=>boss.phase==='recover',()=>{
        const [x,y]=boss.landing ? [boss.landing.x,boss.landing.y] : xy(boss);
        const options=[[x+1,y],[x,y+1],[x+1,y+1],[x-1,y],[x,y-1],[x-1,y-1]];
        const safe=options.find(([tx,ty])=>!boss.attackTiles.some(t=>t.x===tx && t.y===ty));
        return {[attacker.id]:steer(attacker,safe)};
      });
      const [x,y]=xy(boss);
      const [px,py]=xy(attacker);
      const dropAt=[px===x ? x : px>x ? x+1 : x-1, px===x && py!==y ? (py>y ? y+1 : y-1) : y];
      until(game,()=>xy(attacker).every((v,i)=>v===dropAt[i]),()=>({[attacker.id]:steer(attacker,dropAt)}));
      game.update(tick,{[attacker.id]:{drop:true}});
      assert.ok(game.bombs.some(b=>b.owner===attacker.id),map);
      const escape=[dropAt[0]+1,dropAt[1]+1];
      until(game,()=>boss.hp===2-turn,()=>({[attacker.id]:steer(attacker,escape)}));
      assert.ok(attacker.alive,map);
    }
    assert.equal(game.monsters.length,0);
    until(game,()=>game.adventure.draft);
    assert.equal(game.adventure.draft.wave,1);
    assert.ok(game.players.every(p=>p.alive),map);
  }
});

test('stone blocks a fire lane and overlapping co-op splashes cost at most one heart per opening',()=>{
  const {game,boss}=encounter('lava',[0,1]);
  Object.assign(boss,{x:8.5,y:7.5,target:null,phaseTime:0});
  Object.assign(game.players[0],{x:10.5,y:7.5,shield:20});
  Object.assign(game.players[1],{x:10.5,y:9.5,shield:20});
  game.tiles[7][11]='#';
  game.update(tick);
  assert.deepEqual(boss.attackTiles,[{x:9,y:7},{x:10,y:7}]);
  const hit=owner=>game.blasts.push({x:8,y:7,owner,ttl:.2,edges:0});
  hit(1);
  game.update(.35);
  assert.equal(boss.hp,3);
  until(game,()=>boss.phase==='recover');
  assert.equal(game.players[0].hp,3);
  hit(0);
  game.update(.3);
  assert.equal(boss.hp,2);
  const resumed=createGame({snapshot:snapshot(game)});
  hit(1);
  resumed.blasts.push({x:8,y:7,owner:1,ttl:.2,edges:0});
  resumed.update(.3);
  game.update(.3);
  assert.equal(boss.hp,2);
  assert.deepEqual(snapshot(resumed),snapshot(game));
});

test('fan and fire turn into an open lane when they catch a player in a corner',()=>{
  for (const map of ['orchard','lava']) {
    const {game,boss}=encounter(map);
    const [p]=game.players;
    Object.assign(boss,{x:1.84,y:1.5,dir:'left',target:null,phaseTime:0});
    Object.assign(p,{x:1.5,y:1.5});
    game.update(tick);
    assert.equal(boss.phase,'warn');
    assert.ok(boss.attackTiles.length);
    assert.ok(boss.attackTiles.every(t=>game.tiles[t.y][t.x]==='.'));
    until(game,()=>boss.phase==='recover');
    assert.ok(p.alive);

    // A wall between two distinct tiles still makes the boss go around.
    Object.assign(boss,{x:3.5,y:7.5,dir:'left',phase:'stalk',phaseTime:0,target:null});
    for (const y of [6,7,8]) game.tiles[y][2]='#';
    Object.assign(p,{x:1.5,y:7.5});
    game.update(tick);
    assert.equal(boss.phase,'stalk');
  }
});

test('an in-flight nine-map save adds only outstanding boss slots and never reopens an earned draft',()=>{
  function oldSave(map,wave) {
    const saved=snapshot(createGame({mode:'adventure',map,seed:13,countdown:0}));
    delete saved.adventure.mapBosses;
    Object.assign(saved.adventure,{wave,route:mapIds,target:39,waveTarget:habitats[map].count});
    return saved;
  }
  const old=oldSave('snow',6);
  Object.assign(old.adventure,{waveKills:3,spawned:4,spawnIn:0,kills:24});
  old.monsters.splice(1);
  const game=createGame({snapshot:old});
  assert.equal(game.adventure.waveTarget,5);
  assert.equal(game.adventure.target,43); // Snow, ruins, orchard and lava remain.
  game.update(tick);
  assert.deepEqual(game.monsters.map(m=>m.kind),['snow']);
  const [m]=game.monsters;
  game.blasts.push({x:Math.floor(m.x),y:Math.floor(m.y),owner:0,ttl:.2});
  game.update(2);
  assert.deepEqual(game.monsters.map(m=>m.kind),['snowBoss']);
  assert.deepEqual(snapshot(createGame({snapshot:snapshot(game)})),snapshot(game));

  const earned=oldSave('sakura',1);
  earned.monsters=[];
  Object.assign(earned.adventure,{draft:{wave:1,pending:[0]},waveKills:3,spawned:3,kills:3});
  const draft=createGame({snapshot:earned});
  assert.equal(draft.adventure.waveTarget,3);
  assert.equal(draft.adventure.target,46);
  assert.ok(draft.choosePower(0,'echo'));
  assert.equal(draft.map,'harbor');
  assert.equal(draft.adventure.waveTarget,5);
  assert.deepEqual(Object.keys(bosses),maps.map(map=>map+'Boss'));
});
