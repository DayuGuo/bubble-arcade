const test = require('node:test');
const assert = require('node:assert/strict');
const { createGame, outcomeFor, mapIds, WIDTH, HEIGHT } = require('../game');

const create = (seats = [0], seed = 17) => createGame({ mode:'adventure', seats, seed, countdown:0 });
const tick = 1 / 30;
const splash = (entity, owner = 0) => ({ x:Math.floor(entity.x), y:Math.floor(entity.y), owner, edges:0, ttl:.4 });

test('expeditions start together with three hearts and a connected seeded field larger than an arena', () => {
  for (let seed = 0; seed < 24; seed++) {
    const game = create([0, 1], seed);
    assert.ok(game.width > WIDTH && game.height > HEIGHT);
    const queue = [[1, 1]], seen = new Set(['1,1']);
    for (const [x, y] of queue) {
      for (const [nx, ny] of [[x+1,y],[x-1,y],[x,y+1],[x,y-1]]) {
        if (game.tiles[ny]?.[nx] !== '.' || seen.has([nx,ny].join())) continue;
        queue.push([nx,ny]);
        seen.add([nx,ny].join());
      }
    }
    assert.equal(seen.size, game.tiles.flat().filter(t => t === '.').length);
    assert.deepEqual(game.players.map(p => [p.hp,p.maxHp,p.bot,p.team]), [[3,3,false,0],[3,3,false,0]]);
    assert.equal(game.monsters.length, 2);
    for (const monster of game.monsters) {
      assert.ok(seen.has([Math.floor(monster.x), Math.floor(monster.y)].join()));
      assert.ok(game.players.every(p => Math.abs(monster.x-p.x) + Math.abs(monster.y-p.y) >= 5));
    }
  }
  assert.deepEqual(create([0], 3).tiles, create([0], 3).tiles);
  assert.deepEqual(create([0], 3).monsters, create([0], 3).monsters);
  assert.notDeepEqual(create([0], 3).tiles, create([0], 4).tiles);
  assert.equal(create().players.length, 1);
});

test('monsters pursue the player, deal one heart per hit and respect grace and shields', () => {
  const game = create();
  const p = game.players[0], m = game.monsters[0], start = [m.x,m.y];
  game.update(.4);
  assert.notDeepEqual([m.x,m.y], start);
  Object.assign(m, { x:p.x, y:p.y, target:null });
  game.update(tick);
  assert.equal(p.hp,2);
  game.update(.5);
  assert.equal(p.hp,2);
  p.shield = .3;
  p.immune = 0;
  game.update(tick);
  assert.equal(p.hp,2);
  p.shield = 0;
  game.update(tick);
  assert.equal(p.hp,1);
  p.immune = 0;
  game.update(tick);
  assert.equal(p.hp,0);
  assert.equal(outcomeFor(game,0),'lose');
});

test('a placed bubble defeats a monster in its water lane, stops at cover and spares its owner’s partner', () => {
  const game = create([0,1]);
  const [p1,p2] = game.players, [exposed, covered] = game.monsters;
  game.update(tick, {0:{drop:true}});
  assert.ok(game.bombs.some(b => b.owner === 0));
  game.bombs[0].power = 4;
  game.bombs[0].timer = .01;
  game.tiles[1][3] = '+';
  Object.assign(exposed,{x:2.5,y:1.5,target:null});
  Object.assign(covered,{x:4.5,y:1.5,target:null});
  p2.x = p1.x;
  game.update(tick);
  assert.equal(p1.hp,2);
  assert.equal(p2.hp,3);
  assert.equal(game.tiles[1][3],'.');
  assert.equal(game.monsters.includes(covered),true);
  assert.equal(game.monsters.includes(exposed),false);
  assert.equal(game.adventure.kills,1);
  assert.equal(p1.kos,1);
  game.update(tick);
  assert.equal(game.adventure.kills,1);
});

test('overlapping cooperative splashes apply each owner’s self damage for its actual duration', () => {
  for (const order of [[0,1],[1,0]]) {
    const game = create([0,1]);
    for (const p of game.players) p.x = 3.5;
    for (const id of order) game.bombs.push({x:id ? 4 : 2,y:1,owner:id,power:1,timer:0});
    game.update(tick);
    assert.deepEqual(game.players.map(p=>p.hp),[2,2]);
  }
  const game = create([0,1]);
  game.players[0].x = 3.5;
  game.blasts.push({...splash(game.players[0],0),ttl:.08});
  game.bombs.push({x:4,y:1,owner:1,power:1,timer:0});
  game.update(tick);
  assert.equal(game.players[0].hp,2);
  game.update(.12);
  game.players[0].immune = 0;
  game.update(tick);
  assert.ok(game.blasts.some(b=>b.x === 3 && b.y === 1 && b.owner === 1));
  assert.equal(game.players[0].hp,2);
});

test('the final bubble shows its splash and defeated sprite before a draft, map change or victory', () => {
  for (const outcome of ['draft', 'next', 'win']) {
    const game = createGame({mode:'adventure', map:outcome === 'win' ? 'leviathan' : 'sakura', seed:17, countdown:0});
    const run = game.adventure;
    const map = game.map;
    if (outcome === 'next') {
      run.wave = 4;
      run.route[3] = map;
    }
    run.spawned = run.waveTarget;
    run.waveKills = run.waveTarget - 1;
    game.monsters.length = 1;
    const monster = game.monsters[0];
    Object.assign(monster, {x:5.5,y:3.5,hp:1,hitCooldown:0});
    game.tiles[3][5] = '.';
    game.bombs.push({x:5,y:3,owner:0,timer:.01,power:1}, {x:12,y:5,owner:0,timer:.05,power:1});
    game.update(1);
    assert.equal(game.monsters.length,0);
    assert.equal(game.adventure.clear.monsters[0].id,monster.id);
    assert.ok(game.blasts.some(b=>b.x===5 && b.y===3));
    const elapsed = game.stats.elapsed;
    const position = [game.players[0].x,game.players[0].y];
    const full = run.clear.defeatLeft;
    const waiting = () => {
      assert.equal(game.map,map);
      assert.equal(run.draft,undefined);
      assert.equal(game.result,null);
    };
    for (let step=0; game.blasts.length && step<8; step++) {
      waiting();
      game.update(1,{0:{dx:1,drop:true}});
      assert.equal(run.clear.defeatLeft,full);
    }
    assert.equal(game.blasts.length,0);
    game.update(tick);
    waiting();
    assert.ok(run.clear.defeatLeft < full && run.clear.defeatLeft > 0);
    assert.deepEqual([game.players[0].x,game.players[0].y],position);
    assert.equal(game.stats.elapsed,elapsed);
    assert.equal(game.bombs.length,1);
    assert.equal(game.bombs[0].timer,.05-tick);
    assert.equal(game.players[0].kos,1);
    const resumed = createGame({snapshot:game});
    for (let step=0; run.clear && step<10; step++) {
      game.update(.08);
      resumed.update(.08);
    }
    assert.equal(run.clear,undefined);
    assert.deepEqual(JSON.parse(JSON.stringify(resumed)),JSON.parse(JSON.stringify(game)));
    if (outcome === 'draft') assert.equal(run.draft.wave,1);
    else if (outcome === 'next') assert.notEqual(game.map,map);
    else assert.equal(game.result.outcome,'win');
  }
});

test('a temporary bubble blockade delays reinforcement until an actual path from a player opens', () => {
  const game = create();
  game.monsters = [];
  game.adventure.spawnIn = 0;
  for (const [x,y] of [[2,1],[1,2]]) game.bombs.push({x,y,owner:0,power:1,timer:.6});
  game.update(tick);
  assert.equal(game.monsters.length,0);
  game.update(2.1);
  assert.equal(game.monsters.length,1);
  assert.ok(game.monsters[0].id >= 2);
});

test('monsters can reach a player standing off-center in an open tile', () => {
  const game = create();
  Object.assign(game.players[0],{x:3.03,y:2.96});
  Object.assign(game.monsters[0],{x:3.5,y:2.5});
  game.update(.3);
  assert.equal(game.players[0].hp,2);
});

test('the jellyfish reaches past its body only while its tentacles are visibly extended', () => {
  for (const [elapsed, pulsing] of [[0,true],[1,false]]) {
    const game = createGame({mode:'adventure',map:'reef',seed:17,countdown:0});
    const [player] = game.players, [jelly] = game.monsters;
    Object.assign(jelly,{x:3.5,y:1.5});
    Object.assign(player,{x:4.23,y:1.5});
    game.stats.elapsed = elapsed;
    game.update(tick);
    assert.equal(jelly.extended,pulsing);
    assert.equal(player.hp,pulsing ? 2 : 3);
  }
});

test('each route visits all nine habitats once, revives a partner and gates victory on the final dragon', () => {
  for (const seats of [[0],[0,1]]) {
    const map = seats.length===1 ? 'sakura' : 'lava';
    const game = createGame({mode:'adventure',seats,map,countdown:0,seed:17});
    const encountered = new Set(), kinds = new Set(), maps = new Set();
    const partner = game.players[1];
    if (partner) {
      partner.hp = 1;
      game.blasts = [splash(partner,1)];
      game.update(tick);
      assert.equal(partner.alive,false);
      assert.equal(game.result,null);
    }
    let revived = false;
    for (let t=0; !game.result && t<1800; t++) {
      if (game.adventure.draft) {
        const {wave,pending} = game.adventure.draft;
        for (const id of [...pending]) assert.ok(game.choosePower(id,['lure','echo','roll'][wave-1]));
        // This scenario exercises progression. Separate combat tests dodge
        // real charges and defeat the boss with actual player bubbles.
        game.players[0].shield = 180;
      }
      for (const m of game.monsters) {
        if (!m.summoned && !m.escort) {
          encountered.add(m.id);
          kinds.add(m.kind);
        }
        if (m.kind === 'leviathan') {
          assert.equal(maps.size,9);
          assert.equal(game.adventure.final,true);
        } else if (m.summoned) {
          assert.ok(game.adventure.final);
          assert.equal(m.maxHp,1);
          assert.ok(kinds.has(m.kind));
        } else if (m.kind === 'hermit') {
          assert.equal(game.map,'reef');
          Object.assign(m,{phase:'stunned',phaseTime:.5,hitThisCrash:false});
        } else if (m.maxHp === 3) {
          assert.equal(m.kind,game.map+'Boss');
          assert.ok(game.monsters.every(other=>other===m || other.escort));
          Object.assign(m,{phase:'recover',phaseTime:.5,hitThisOpening:false});
        } else assert.equal(m.kind,game.map);
        game.blasts.push(splash(m));
      }
      maps.add(game.map);
      game.update(.1);
      if (partner && !revived && game.adventure.wave === 2) {
        assert.ok(partner.alive && partner.immune > 0);
        assert.equal(partner.hp,1);
        revived = true;
      }
    }
    assert.equal(game.adventure.kills,seats.length === 1 ? 47 : 56);
    assert.equal(game.adventure.target,game.adventure.kills);
    assert.equal(encountered.size,game.adventure.kills);
    const first = mapIds.indexOf(map);
    assert.deepEqual([...maps],[...mapIds.slice(first),...mapIds.slice(0,first)]);
    assert.deepEqual(kinds,new Set([...mapIds,...mapIds.filter(id=>id!=='reef').map(id=>id+'Boss'),'hermit','leviathan']));
    assert.equal(outcomeFor(game,0),'win');
    if (partner) assert.equal(outcomeFor(game,1),'win');
  }
});

test('co-op loses only after the last heart of its last survivor; restarting creates a fresh run', () => {
  const game = create([0,1]);
  for (const p of game.players) {
    p.hp = 1;
    game.blasts.push(splash(p,p.id));
    game.update(tick);
    assert.equal(p.alive,false);
    assert.equal(outcomeFor(game,p.id),p.id === 0 ? null : 'lose');
  }
  const next = create([0,1],18);
  assert.equal(next.adventure.wave,1);
  assert.equal(next.adventure.kills,0);
  assert.deepEqual(next.players.map(p => p.hp),[3,3]);
});

test('offline free-for-all seats support a human with three bots and two independent keyboard players', () => {
  const solo = createGame({mode:'battle',seats:[0],botSeats:[1,2,3],countdown:0,seed:7});
  assert.deepEqual(solo.players.map(p => p.bot),[false,true,true,true]);
  assert.deepEqual(solo.players.map(p => p.team),[0,1,2,3]);
  const duo = createGame({mode:'battle',seats:[0,1],botSeats:[2,3],countdown:0,seed:7});
  assert.deepEqual(duo.players.map(p => p.bot),[false,false,true,true]);
  duo.update(tick,{0:{drop:true},1:{drop:true}});
  assert.deepEqual(duo.bombs.map(b => b.owner),[0,1]);
  duo.players[0].alive=false;
  duo.update(tick);
  assert.equal(duo.result,null);
  assert.equal(createGame({mode:'battle',seats:[0],botSeats:[]}).timeLeft,null);
});

test('after the last human is out, remaining computers decide the FFA or team result', () => {
  for (const mode of ['battle','teams']) {
    const game = createGame({mode,seats:[0],botSeats:[1,2,3],countdown:0,seed:8});
    game.players[0].alive = false;
    game.update(tick);
    assert.equal(game.result,null);
    game.players[2].alive = false;
    game.update(tick);
    assert.equal(game.result,null);
    game.players[3].alive = false;
    game.update(tick);
    assert.equal(game.result.winner,game.players[1].team);
    assert.equal(outcomeFor(game,0),mode === 'teams' ? 'win' : 'lose');
  }
});

test('chasing monsters take the same routes after restoring a moving-player checkpoint', () => {
  const game = createGame({mode:'adventure',countdown:0,seed:0});
  const input = frame => [{dx:frame%44>20 ? 1 : 0, dy:frame%44>20 ? 0 : 1, drop:frame%20===4}];
  for (let frame=0; frame<76; frame++) game.update(1/30,input(frame));
  const resumed = createGame({snapshot:game});
  for (let frame=76; frame<400; frame++) {
    game.update(1/30,input(frame));
    resumed.update(1/30,input(frame));
  }
  assert.deepEqual(resumed.monsters,game.monsters);
  assert.deepEqual(resumed.players,game.players);
  assert.deepEqual(resumed.adventure,game.adventure);
});
