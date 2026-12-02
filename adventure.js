/* Offline expedition rules. Positions and blasts use the same tile coordinates as the arena. */
(function (root) {
  'use strict';
  const WIDTH = 21, HEIGHT = 15;
  const habitats = Object.freeze({
    sakura: {name:'樱瓣兔', count:3, stone:.48},
    harbor: {name:'锚壳蟹', count:4, stone:.68},
    garden: {name:'薄荷蜗牛', count:4, stone:.37},
    market: {name:'灯笼貉', count:5, stone:.53},
    reef: {name:'珊瑚水母', count:4, stone:.45},
    snow: {name:'雪鸮', count:4, stone:.32},
    ruins: {name:'苔石守卫', count:3, stone:.76},
    orchard: {name:'桃叶刺猬', count:5, stone:.41},
    lava: {name:'熔炉蜥', count:5, stone:.62},
  });
  const steps = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  const maxHearts = 3;
  const heading = {up:[0,-1], down:[0,1], left:[-1,0], right:[1,0]};
  const chargeRange = 6;

  function makeField(random, map = 'sakura', final = false) {
    // The last battle has a clear central court so its tide patterns can be read and dodged.
    const tiles = Array.from({length:HEIGHT}, (_, y) => Array.from({length:WIDTH}, (_, x) => {
      if (!x || !y || x === WIDTH - 1 || y === HEIGHT - 1) return '#';
      if (final) return (x < 5 || x > WIDTH-6) && x % 3 === 0 && y % 4 === 0 ? '#' : '.';
      if (x < 6 && y < 4) return '.';
      if (x % 2 === 0 && y % 2 === 0) return random() < habitats[map].stone ? '#' : '+';
      return '.';
    }));
    if (final) return tiles;
    // Connect every odd-row lane through permanent open columns. Crates can
    // narrow a lane, but every floor tile can be reached even before a blast.
    for (let y = 3; y < HEIGHT - 2; y += 2) {
      for (let x = 2; x < WIDTH - 2; x += 2) {
        if (random() < .25 && !(x < 6 && y < 4)) tiles[y][x] = '+';
      }
    }
    return tiles;
  }

  function startEncounter(game, random, sound, canEnter, move, eliminate, loot, seedItems) {
    const {width, height, players} = game;
    const maps = Object.keys(habitats);
    const firstMap = maps.indexOf(game.map);
    const route = maps.slice(firstMap).concat(maps.slice(0,firstMap));
    const stageSize = map => habitats[map].count + players.length - 1 + (map === 'reef' ? 1 : 0);
    const fresh = !game.adventure;
    const run = game.adventure ||= {
      route, wave:1, totalWaves:route.length, final:false, kills:0, target:1+route.reduce((sum,map)=>sum+stageSize(map),0),
      waveKills:0, waveTarget:stageSize(game.map), spawned:0, nextId:0, spawnIn:0,
    };
    // Existing three-wave checkpoints finish with their original encounters and rewards.
    const legacy = !run.route;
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

    function spawnCell(boss) {
      if (run.final) return cell(Math.floor(width/2),Math.floor(height/2));
      const options = [];
      for (let k = 0; k < distances.length; k++) {
        if (boss ? distances[k] < 4 || distances[k] > 8 : distances[k] < 6 || distances[k] > 14) continue;
        const x = k % width, y = Math.floor(k / width);
        if (!canEnter(x, y) || game.blasts.some(b => b.x === x && b.y === y)) continue;
        if (game.monsters.some(m => Math.abs(m.x - x - .5) + Math.abs(m.y - y - .5) < 2)) continue;
        options.push(k);
      }
      return options.length ? options[Math.floor(random() * options.length)] : null;
    }

    function spawn() {
      const hermit = (legacy ? run.wave === run.totalWaves : !run.final && game.map === 'reef') &&
        run.spawned === run.waveTarget - 1;
      const boss = hermit || run.final;
      if (boss && game.monsters.length) return false;
      const k = spawnCell(boss);
      if (k === null) return false;
      const kind = run.final ? 'leviathan' : hermit ? 'hermit' : legacy ?
        (run.wave > 1 && run.spawned % 3 === 1 ? 'ember' : 'moss') : game.map;
      const monster = {id:run.nextId++, x:k % width + .5, y:Math.floor(k / width) + .5,
        kind, dir:'down', moving:false, target:null};
      if (hermit) {
        Object.assign(monster,{hp:3,maxHp:3,phase:'stalk',phaseTime:.45,trail:[]});
      } else if (run.final) {
        Object.assign(monster,{hp:6,maxHp:6,phase:'stalk',phaseTime:1.8,cycle:0,attackTiles:[],hitCooldown:0});
      } else if (kind === 'ruins') {
        monster.armored = true;
      }
      if (boss) run.bossId = monster.id;
      game.monsters.push(monster);
      run.spawned++;
      return true;
    }

    function pace(m,x,y) {
      const t = game.stats.elapsed + m.id * .37;
      const distance = distances[cell(x,y)];
      switch (m.kind) {
        case 'sakura': return t % 1 < .45 ? 2.5 : .66; // Hops, then lands.
        case 'harbor': return m.dir === 'left' || m.dir === 'right' ? 2.4 : 1.25;
        case 'garden': return m.lured ? 2.65 : .95;
        case 'market': return players.some(p => p.alive && (Math.floor(p.x)===x || Math.floor(p.y)===y)) ? 2.5 : 1.22;
        case 'reef': return 1.3; // Its tentacles extend during the pulse.
        case 'snow': return distance > 4 ? 2.65 : 1.18;
        case 'ruins': return m.armored ? 1.0 : 2.0;
        case 'orchard': return distance >= 0 && distance <= 3 ? 2.55 : 1.13;
        case 'lava': return t % 3.2 < .8 ? 3.05 : 1.05;
        case 'leviathan': return m.hp <= 2 ? 1.65 : 1.1;
        default: return (m.kind === 'ember' ? 1.85 : 1.24) + run.wave * .12;
      }
    }

    function chase(m, dt) {
      const x = Math.floor(m.x), y = Math.floor(m.y);
      const drawn = !m.maxHp && haveLures && lureDistances[cell(x,y)] >= 0;
      if (Boolean(m.lured) !== drawn) {
        m.lured = drawn;
        m.target = null;
      }
      const speed = pace(m,x,y);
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

    function tideWarning(dragon, secondPulse = false) {
      const living = players.filter(p=>p.alive);
      if (!living.length) return;
      if (!secondPulse) {
        const pattern = dragon.hp > 4 ? ['cross','ring'] : ['undertow','cross','ring'];
        dragon.attack = pattern[dragon.cycle % pattern.length];
        const sources = dragon.attack === 'ring' ? [dragon] : dragon.attack === 'undertow' ? living : [living[dragon.cycle % living.length]];
        dragon.anchors = sources.map(p=>({x:Math.floor(p.x),y:Math.floor(p.y)}));
        dragon.cycle++;
      }
      const cells = new Set();
      function mark(x,y) {
        if (game.tiles[y]?.[x] !== '.') return false;
        cells.add(cell(x,y));
        return true;
      }
      for (const {x,y} of dragon.anchors) {
        if (dragon.attack === 'ring') {
          const radius = secondPulse ? 3 : 2;
          for (let dy=-radius; dy<=radius; dy++) for (let dx=-radius; dx<=radius; dx++) {
            if (Math.max(Math.abs(dx),Math.abs(dy)) === radius) mark(x+dx,y+dy);
          }
        } else {
          const diagonal = dragon.attack === 'undertow' && !secondPulse;
          const rays = diagonal ? [[1,1],[1,-1],[-1,1],[-1,-1]] : steps;
          mark(x,y);
          for (const [dx,dy] of rays) for (let n=1; n<=(diagonal ? 2 : 3); n++) {
            if (!mark(x+dx*n,y+dy*n)) break;
          }
        }
      }
      Object.assign(dragon,{phase:'warn',phaseTime:dragon.hp <= 2 ? .85 : 1.25,
        secondPulse,attackTiles:[...cells].map(k=>({x:k%width,y:Math.floor(k/width)})),moving:false,target:null});
    }

    function advanceDragon(m,dt) {
      m.hitCooldown = Math.max(0,m.hitCooldown-dt);
      const blast = waterAt(m);
      if (blast && !m.hitCooldown) {
        m.hp--;
        if (!m.hp) return blast;
        m.hitCooldown = .7;
        sound('ko',blast.owner);
      }
      m.phaseTime = Math.max(0,m.phaseTime-dt);
      if (m.phase === 'stalk') {
        if (!m.phaseTime) tideWarning(m);
        else {
          chase(m,dt);
          for (const p of players) if (Math.hypot(p.x-m.x,p.y-m.y)<.62) hurt(p);
        }
      } else if (m.phase === 'warn') {
        if (!m.phaseTime) { m.phase='strike'; m.phaseTime=.4; }
      } else if (m.phase === 'recover' && !m.phaseTime) {
        m.phase = 'stalk';
        m.phaseTime = m.hp <= 2 ? 1.1 : 1.75;
      }
      if (m.phase === 'strike') {
        for (const p of players) {
          if (m.attackTiles.some(tile=>tile.x===Math.floor(p.x) && tile.y===Math.floor(p.y))) hurt(p);
        }
        if (!m.phaseTime) {
          if (!m.secondPulse && (m.attack === 'undertow' || m.attack === 'ring')) tideWarning(m,true);
          else Object.assign(m,{phase:'recover',phaseTime:1.1,attackTiles:[],anchors:[]});
        }
      }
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
      if (legacy) {
        run.wave++;
        run.waveTarget = [5,7,9][run.wave-1] + (players.length-1)*2;
      } else {
        if (run.wave === run.totalWaves) run.final = true;
        else {
          run.wave++;
          game.map = run.route[run.wave-1];
        }
        run.waveTarget = run.final ? 1 : stageSize(game.map);
        delete run.bossId;
        // Movement and water share this grid by reference.
        game.tiles.splice(0,height,...makeField(random,game.map,run.final));
        for (const group of [game.bombs,game.blasts,game.pushes,game.echoes,game.items]) group.length = 0;
        lastBlockers = null;
        if (!run.final) seedItems();
        for (const p of players) {
          p.x = (run.final ? 8 : 1) + p.id*2 + .5;
          p.y = run.final ? 11.5 : 1.5;
          p.hp = Math.min(maxHearts,p.hp+1);
          Object.assign(p,{target:null,push:null,dir:'down',moving:false,immune:2.5});
        }
      }
      run.waveKills = run.spawned = 0;
      run.spawnIn = run.final ? 0 : 1.2;
      for (const p of players) {
        if (p.alive) continue;
        p.alive = true;
        p.hp = 1;
        p.immune = 2.5;
        p.action = 'rescue';
        p.actionTime = .5;
      }
      if (run.final) spawn();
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
        else if (m.kind === 'leviathan') blast = advanceDragon(m,dt);
        else {
          if (m.shellTime > 0) m.shellTime = Math.max(0,m.shellTime-dt);
          blast = !m.shellTime && waterAt(m);
          if (!blast) { chase(m,dt); blast = !m.shellTime && waterAt(m); }
          if (blast && m.armored) {
            m.armored = false;
            m.shellTime = .7;
            sound('ko',blast.owner);
            blast = null;
          }
          if (m.kind === 'reef') m.extended = (game.stats.elapsed+m.id*.37)%2.2 < .7;
          const reach = m.extended ? .82 : .56;
          if (!blast) for (const p of players) if (Math.hypot(p.x-m.x,p.y-m.y)<reach) hurt(p);
        }
        if (blast) { defeat(m,blast); game.monsters.splice(i,1); }
      }
      if (!players.some(p=>p.alive)) {
        game.result = {outcome:'lose',winner:null};
      } else if (run.waveKills === run.waveTarget) {
        if (legacy ? run.wave < run.totalWaves : !run.final) {
          const pending = players.filter(p=>p.powers.length<3).map(p=>p.id);
          if (pending.length && (legacy || run.wave<=3)) run.draft = {wave:run.wave,pending};
          else nextWave();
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
      const limit = legacy ? run.wave + players.length + 1 : players.length+2;
      if (!run.spawnIn && run.spawned < run.waveTarget && game.monsters.length < limit) {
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

  const api = {makeField,startEncounter,maxHearts,habitats};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.BubbleAdventure = api;
})(typeof window !== 'undefined' ? window : globalThis);
