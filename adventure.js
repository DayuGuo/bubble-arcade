/* Offline expedition rules. Positions and blasts use the same tile coordinates as the arena. */
(function (root) {
  'use strict';
  const WIDTH = 21, HEIGHT = 15;
  const stages = [5, 7, 9];
  const steps = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  const maxHearts = 3;
  const heading = {up:[0,-1], down:[0,1], left:[-1,0], right:[1,0]};
  const chargeRange = 6;

  function makeField(random) {
    const tiles = Array.from({length:HEIGHT}, (_, y) => Array.from({length:WIDTH}, (_, x) => {
      if (!x || !y || x === WIDTH - 1 || y === HEIGHT - 1) return '#';
      if (x < 6 && y < 4) return '.';
      if (x % 2 === 0 && y % 2 === 0) return random() < .61 ? '#' : '+';
      return '.';
    }));
    // Connect every odd-row lane through permanent open columns. Crates can
    // narrow a lane, but every floor tile can be reached even before a blast.
    for (let y = 3; y < HEIGHT - 2; y += 2) {
      for (let x = 2; x < WIDTH - 2; x += 2) {
        if (random() < .25 && !(x < 6 && y < 4)) tiles[y][x] = '+';
      }
    }
    return tiles;
  }

  function startEncounter(game, random, sound, canEnter, move, eliminate, loot) {
    const {width, height, players} = game;
    const waveSizes = stages.map(count => count + (players.length - 1) * 2);
    const fresh = !game.adventure;
    const run = game.adventure ||= {
      wave:1, totalWaves:waveSizes.length, kills:0, target:waveSizes.reduce((sum,n)=>sum+n,0),
      waveKills:0, waveTarget:waveSizes[0], spawned:0, nextId:0, spawnIn:0,
    };
    game.monsters ||= [];
    const cell = (x, y) => y * width + x;
    const distances = new Int16Array(width * height);
    const lureDistances = new Int16Array(width * height);
    const queue = new Uint16Array(width * height);
    let firstCell, secondCell, lastBlockers;
    let haveLures = false;

    function spread(field, tail, limit) {
      let head = 0;
      while (head < tail) {
        const k = queue[head++], x = k % width, y = Math.floor(k / width);
        if (field[k] >= limit) continue;
        for (const [dx, dy] of steps) {
          const nx = x + dx, ny = y + dy, next = cell(nx, ny);
          if (field[next] !== -1 || !canEnter(nx, ny)) continue;
          field[next] = field[k] + 1;
          queue[tail++] = next;
        }
      }
    }

    // Spawn paths always lead to a player. Ordinary monsters also smell
    // leaves up to four passable tiles away, including around a corner.
    function routes() {
      // Use the same paths for the same board even immediately after restoring
      // a checkpoint. Only tile changes affect these fields, not sub-tile motion.
      const first = playerCell(players[0]), second = playerCell(players[1]);
      let blockers = '';
      for (const b of game.bombs) {
        blockers += (b.lure ? 'L' : 'B') + cell(b.x,b.y);
        if (b.motion) blockers += ':' + cell(b.motion.fromX,b.motion.fromY) + ':' + cell(b.motion.toX,b.motion.toY);
      }
      for (const s of game.pushes) blockers += 'X' + cell(s.fromX,s.fromY);
      if (first === firstCell && second === secondCell && blockers === lastBlockers) return;
      firstCell = first;
      secondCell = second;
      lastBlockers = blockers;
      distances.fill(-1);
      let count = 0;
      if (first >= 0) { queue[count++] = first; distances[first] = 0; }
      if (second >= 0 && second !== first) { queue[count++] = second; distances[second] = 0; }
      spread(distances, count, Infinity);
      count = 0;
      for (const b of game.bombs) {
        if (!b.lure) continue;
        if (!count) lureDistances.fill(-1);
        const k = cell(b.x,b.y);
        queue[count++] = k;
        lureDistances[k] = 0;
      }
      haveLures = count > 0;
      if (haveLures) spread(lureDistances, count, 4);
    }

    function playerCell(player) {
      return player?.alive ? cell(Math.floor(player.x),Math.floor(player.y)) : -1;
    }

    function spawn() {
      const boss = run.wave === run.totalWaves && run.spawned === run.waveTarget - 1;
      if (boss && game.monsters.length) return false;
      const options = [];
      for (let k = 0; k < distances.length; k++) {
        if (boss ? distances[k] < 4 || distances[k] > 8 : distances[k] < 6 || distances[k] > 14) continue;
        const x = k % width, y = Math.floor(k / width);
        if (!canEnter(x, y) || game.blasts.some(b => b.x === x && b.y === y)) continue;
        if (game.monsters.some(m => Math.abs(m.x - x - .5) + Math.abs(m.y - y - .5) < 2)) continue;
        options.push(k);
      }
      if (!options.length) return false;
      const k = options[Math.floor(random() * options.length)];
      const kind = boss ? 'hermit' : run.wave > 1 && run.spawned % 3 === 1 ? 'ember' : 'moss';
      const monster = {id:run.nextId++, x:k % width + .5, y:Math.floor(k / width) + .5,
        kind, dir:'down', moving:false, target:null};
      if (boss) {
        Object.assign(monster,{hp:3,maxHp:3,phase:'stalk',phaseTime:.45,trail:[]});
        run.bossId = monster.id;
      }
      game.monsters.push(monster);
      run.spawned++;
      return true;
    }

    function chase(m, dt) {
      const x = Math.floor(m.x), y = Math.floor(m.y);
      const speed = (m.kind === 'ember' ? 1.85 : 1.24) + run.wave * .12;
      const drawn = m.kind !== 'hermit' && haveLures && lureDistances[cell(x,y)] >= 0;
      if (Boolean(m.lured) !== drawn) {
        m.lured = drawn;
        m.target = null;
      }
      const field = drawn ? lureDistances : distances;
      const nearby = !drawn && players.find(p=>p.alive && Math.floor(p.x) === x && Math.floor(p.y) === y);
      if (nearby) {
        // Follow the player inside the final tile, including its open corners.
        const dx = nearby.x - m.x, dy = nearby.y - m.y, distance = Math.hypot(dx,dy);
        const stride = Math.min(Math.max(0,distance - .34),speed * dt);
        m.target = null;
        m.moving = stride > 0;
        if (m.moving) {
          m.x += dx / distance * stride;
          m.y += dy / distance * stride;
          m.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
        }
        return;
      }
      if (!m.target) {
        const here = field[cell(x,y)];
        for (let i=0; i<steps.length; i++) {
          const [dx,dy] = steps[(i + m.id) % steps.length];
          const nx = x + dx, ny = y + dy;
          const distance = field[cell(nx,ny)];
          if (distance < 0 || (here >= 0 && distance >= here) || !canEnter(nx,ny)) continue;
          if (game.monsters.some(other => other !== m && other.target?.x === nx && other.target.y === ny)) continue;
          m.target = {x:nx,y:ny};
          break;
        }
      }
      m.moving = false;
      if (!m.target) return;
      const dx = m.target.x + .5 - m.x, dy = m.target.y + .5 - m.y;
      const horizontal = Math.abs(dx) >= Math.abs(dy);
      const distance = Math.min(speed * dt, Math.abs(dx) + Math.abs(dy));
      m.moving = move(m, horizontal ? dx : 0, horizontal ? 0 : dy, distance);
      if (!m.moving || Math.abs(m.target.x + .5 - m.x) + Math.abs(m.target.y + .5 - m.y) < .005) m.target = null;
    }

    function hurt(p) {
      if (!p.alive || p.immune > 0 || p.shield > 0) return;
      if (p.hp === 1 && p.needles > 0) {
        p.needles--;
        sound('rescue',p.id);
      } else {
        p.hp--;
        if (!p.hp) { eliminate(p,null); return; }
        sound('trap',p.id);
      }
      p.immune = 1.8;
      p.push = null;
    }

    function waterAt(m) {
      return game.blasts.find(b => b.x === Math.floor(m.x) && b.y === Math.floor(m.y));
    }

    function warnHermit(crab) {
      const x = Math.floor(crab.x), y = Math.floor(crab.y);
      let aim = null, nearest = Infinity;
      for (const p of players) {
        if (!p.alive) continue;
        const dx = Math.floor(p.x)-x, dy = Math.floor(p.y)-y;
        if (dx && dy) continue;
        const distance = Math.abs(dx)+Math.abs(dy);
        if (distance > chargeRange || distance >= nearest) continue;
        const dir = dx ? (dx>0?'right':'left') : dy ? (dy>0?'down':'up') : crab.dir;
        const [sx,sy] = heading[dir];
        const trail = [];
        for (let n=1; n<=chargeRange; n++) {
          const nx = x+sx*n, ny = y+sy*n;
          if (game.tiles[ny]?.[nx] !== '.') break;
          trail.push({x:nx,y:ny});
        }
        if (trail.length < distance) continue;
        aim = {dir,trail};
        nearest = distance;
      }
      if (!aim) return false;
      Object.assign(crab,aim,{phase:'warn',phaseTime:1.1,target:null,moving:false});
      return true;
    }

    function advanceHermit(crab,dt) {
      crab.phaseTime = Math.max(0,crab.phaseTime-dt);
      if (crab.phase === 'stunned') {
        const blast = waterAt(crab);
        if (blast && !crab.hitThisCrash) {
          crab.hp--;
          if (!crab.hp) return blast;
          crab.hitThisCrash = true;
          crab.phaseTime = Math.min(crab.phaseTime,.6);
          sound('ko',blast.owner);
        }
        if (!crab.phaseTime) { crab.phase = 'stalk'; crab.phaseTime = .7; }
        return null;
      }
      if (crab.phase === 'stalk') {
        if (crab.phaseTime || !warnHermit(crab)) chase(crab,dt);
        return null;
      }
      if (crab.phase === 'warn') {
        // Ease to the printed lane's center before charging. The attack never
        // turns to follow a player who has already stepped off the claw marks.
        const cross = heading[crab.dir][0] ? 'y' : 'x';
        const offset = Math.floor(crab[cross])+.5-crab[cross];
        crab[cross] += Math.sign(offset)*Math.min(Math.abs(offset),dt*2);
        if (!crab.phaseTime) crab.phase='charge';
        return null;
      }
      const [dx,dy] = heading[crab.dir];
      const end = crab.trail.at(-1) || {x:Math.floor(crab.x),y:Math.floor(crab.y)};
      const axis = dx ? 'x' : 'y', sign = dx || dy;
      // The crab tramples bubbles so a bubble planted by a wall can catch it
      // on impact. The locked trail ends at six tiles even if a wall opens.
      const remaining = Math.max(0,(end[axis]+.5-crab[axis])*sign);
      const distance = Math.min(remaining,dt*6.5);
      crab[axis] += sign*distance;
      crab.moving = distance>0;
      for (const p of players) if (Math.hypot(p.x-crab.x,p.y-crab.y)<.64) hurt(p);
      if (distance < remaining) return null;
      const hitWall = game.tiles[end.y+dy]?.[end.x+dx] !== '.';
      Object.assign(crab,{phase:hitWall?'stunned':'stalk',phaseTime:hitWall?3.4:.7,
        hitThisCrash:false,trail:[],moving:false});
      return null;
    }

    function defeat(m, blast) {
      const x = Math.floor(m.x), y = Math.floor(m.y);
      run.waveKills++;
      run.kills++;
      const attacker = players.find(p=>p.id === blast.owner);
      if (attacker) {
        attacker.kos++;
        if (attacker.id === 0) game.stats.kos++;
      }
      if (!game.items.some(i => i.x === x && i.y === y) && random() < .35) {
        game.items.push({x,y,type:loot[Math.floor(random()*loot.length)]});
      }
      sound('ko',attacker?.id);
    }

    function nextWave() {
      run.wave++;
      run.waveTarget = waveSizes[run.wave-1];
      run.waveKills = run.spawned = 0;
      run.spawnIn = 2;
      for (const p of players) {
        if (p.alive) continue;
        p.alive = true;
        p.hp = 1;
        p.immune = 2.5;
        p.action = 'rescue';
        p.actionTime = .5;
      }
      sound('rescue');
    }

    function update(dt) {
      routes();
      for (let i=game.monsters.length-1; i>=0; i--) {
        const m = game.monsters[i];
        // Water remains lethal for its entire visible lifetime, including
        // a monster that enters an already bursting lane on this step.
        let blast;
        if (m.kind === 'hermit') blast = advanceHermit(m,dt);
        else {
          blast = waterAt(m);
          if (!blast) { chase(m,dt); blast = waterAt(m); }
          if (!blast) for (const p of players) if (Math.hypot(p.x-m.x,p.y-m.y)<.56) hurt(p);
        }
        if (blast) { defeat(m,blast); game.monsters.splice(i,1); }
      }
      if (!players.some(p=>p.alive)) {
        game.result = {outcome:'lose',winner:null};
      } else if (run.waveKills === run.waveTarget) {
        if (run.wave < run.totalWaves) {
          run.draft = {wave:run.wave,pending:players.map(p=>p.id)};
          return;
        }
        if (run.bossId != null) game.result = {outcome:'win',winner:0};
        else {
          // A checkpoint from the previous edition may have already spawned
          // every regular monster in wave three. Give it one final boss slot.
          run.waveTarget++;
          run.target++;
        }
      }
      if (game.result) { sound('end',game.result.outcome); return; }
      run.spawnIn = Math.max(0, run.spawnIn-dt);
      if (!run.spawnIn && run.spawned < run.waveTarget && game.monsters.length < run.wave + players.length + 1) {
        spawn();
        run.spawnIn = 1.9;
      }
    }

    if (fresh) {
      routes();
      spawn();
      spawn();
      run.spawnIn = 2;
    }
    return {update,hurt,nextWave,invalidateRoutes() { lastBlockers = null; }};
  }

  const api = {makeField,startEncounter,maxHearts};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.BubbleAdventure = api;
})(typeof window !== 'undefined' ? window : globalThis);
