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
  const bosses = Object.freeze({
    sakuraBoss:{name:'樱冠鹿',attack:'落樱跃',hint:'离开落点十字'},
    harborBoss:{name:'铁锚海獭',attack:'抛锚',hint:'上下避开锚链'},
    gardenBoss:{name:'铃兰蛙',attack:'铃兰花环',hint:'站在花环内外'},
    marketBoss:{name:'太鼓狸',attack:'鼓点阵',hint:'避开中心和四角'},
    snowBoss:{name:'霜角山羊',attack:'碎冰踏',hint:'离开脚下冰印'},
    ruinsBoss:{name:'符石龟',attack:'裂地印',hint:'避开十字裂纹'},
    orchardBoss:{name:'桃核野猪',attack:'飞核扇',hint:'站进扇形空隙'},
    lavaBoss:{name:'炉心蝾螈',attack:'双重炉火',hint:'侧移躲两道火线'},
  });
  const mapIds = Object.freeze(Object.keys(habitats));
  const bossKind = map => map === 'reef' ? 'hermit' : map+'Boss';
  const steps = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  const maxHearts = 3;
  const dragonHearts = 9;
  const escortInterval = 8;
  const summonKinds = [...Object.keys(bosses),'hermit'];
  const clearDefeatTime = .36;
  const heading = {up:[0,-1], down:[0,1], left:[-1,0], right:[1,0]};
  const chargeRange = 6;
  const skillMaps = new Set(['harbor','snow','garden']);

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

  function migrateCheckpoint(game) {
    // Older expeditions stocked needles for lethal hits. Redeem them once.
    for (const p of game.players) {
      delete p.spareNeedle;
      if (p.needles > 0) {
        if (p.alive) p.hp = Math.min(maxHearts,p.hp+p.needles);
        p.needles = 0;
      }
    }
    const run = game.adventure;
    if (!run?.route) return;
    // Nine-map saves used to reserve a boss slot only at the reef. Upgrade
    // unplayed stages once, respecting a reward a player has already earned.
    if (!run.mapBosses) {
      if (!run.final && !game.result) {
        const firstUncleared = run.wave - (run.draft ? 0 : 1);
        run.target += run.route.slice(firstUncleared).filter(map => map !== 'reef').length;
        if (!run.draft && game.map !== 'reef') run.waveTarget++;
      }
      run.mapBosses = true;
    }
    if (!run.final && run.bossId != null) {
      const boss = game.monsters?.find(m=>m.id === run.bossId);
      if (boss) boss.escortIn ??= escortInterval;
    }
  }

  function startEncounter(game, random, sound, canEnter, move, eliminate, loot, seedItems, directFinal = false) {
    const {width, height, players} = game;
    const firstMap = mapIds.indexOf(game.map);
    const route = mapIds.slice(firstMap).concat(mapIds.slice(0,firstMap));
    const stageSize = map => habitats[map].count + players.length; // One extra minion in co-op, then a boss.
    const fresh = !game.adventure;
    const run = game.adventure ||= {
      route, mapBosses:true, wave:directFinal ? route.length : 1, totalWaves:route.length, final:directFinal, direct:directFinal,
      kills:0, target:directFinal ? 1 : 1+route.reduce((sum,map)=>sum+stageSize(map),0),
      waveKills:0, waveTarget:directFinal ? 1 : stageSize(game.map), spawned:0, nextId:0, spawnIn:0,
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

    function spawn(escort = false) {
      const stageBoss = !escort && !run.final && run.spawned === run.waveTarget - 1 && (!legacy || run.wave === run.totalWaves);
      const boss = stageBoss || run.final;
      if (boss && game.monsters.length) return false;
      const k = run.final ? cell(Math.floor(width/2),Math.floor(height/2)) : spawnCell(boss);
      if (k === null) return false;
      let kind = game.map;
      if (run.final) kind = 'leviathan';
      else if (stageBoss) kind = legacy ? 'hermit' : bossKind(game.map);
      else if (legacy) kind = run.wave > 1 && run.spawned % 3 === 1 ? 'ember' : 'moss';
      const monster = {id:run.nextId++, x:k % width + .5, y:Math.floor(k / width) + .5,
        kind, dir:'down', moving:false, target:null};
      if (stageBoss) {
        Object.assign(monster,{hp:3,maxHp:3,phase:'stalk',phaseTime:1.15});
        if (!legacy) monster.escortIn = escortInterval;
        if (kind === 'hermit') Object.assign(monster,{phaseTime:.45,trail:[]});
        else monster.attackTiles = [];
        run.skill = null;
      } else if (run.final) {
        Object.assign(monster,{hp:dragonHearts,maxHp:dragonHearts,phase:'stalk',phaseTime:1.8,
          cycle:0,attackTiles:[],hitCooldown:0,summonsCalled:0});
      } else if (kind === 'ruins') {
        monster.armored = true;
      }
      if (boss) run.bossId = monster.id;
      if (escort) monster.escort = true;
      else run.spawned++;
      game.monsters.push(monster);
      return true;
    }

    function advanceEscorts(boss, dt) {
      boss.escortIn -= dt;
      if (boss.escortIn > 1e-8) return;
      boss.escortIn = escortInterval;
      const limit = 1 + players.filter(p=>p.alive).length;
      if (game.monsters.filter(m=>m.escort).length < limit) spawn(true);
    }

    function pace(m,x,y) {
      if (bosses[m.kind]) return 1.4;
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
        case 'leviathan': return m.hp <= m.maxHp/3 ? 1.65 : 1.1;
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
      p.hp--;
      if (!p.hp) { eliminate(p,null); return; }
      sound('trap',p.id);
      p.immune = 1.8;
      p.push = null;
    }

    function waterAt(m) {
      return game.blasts.find(b => b.x === Math.floor(m.x) && b.y === Math.floor(m.y));
    }

    const tileOf = p => ({x:Math.floor(p.x),y:Math.floor(p.y)});
    const containsPlayer = (tiles,p) => tiles.some(t=>t.x===Math.floor(p.x) && t.y===Math.floor(p.y));

    // Seats are ordered. Start after the last marked partner, wrapping past
    // anyone who is down or outside this caster's range.
    function markPlayer(origin, range, lastId = -1) {
      let first;
      for (const p of players) {
        if (!p.alive || Math.abs(origin.x-Math.floor(p.x))+Math.abs(origin.y-Math.floor(p.y)) > range) continue;
        first ||= p;
        if (p.id > lastId) return p;
      }
      return first;
    }

    function pincerTiles({x,y}) {
      const tiles = [];
      for (const dx of [-1,1]) for (let n=1; n<=2; n++) {
        const nx = x+dx*n;
        if (!canEnter(nx,y)) break;
        tiles.push({x:nx,y});
      }
      return tiles;
    }

    function warnSkill(m) {
      if (run.skill || (run.skillCooldown ?? 2) > 0) return;
      const origin = tileOf(m);
      if (haveLures && lureDistances[cell(origin.x,origin.y)] >= 0) return;
      let kind, tiles;
      if (m.kind === 'harbor') {
        kind = 'pincer';
        tiles = pincerTiles(origin);
        if (!players.some(p=>p.alive && containsPlayer(tiles,p))) return;
      } else if (m.kind === 'snow') {
        kind = 'feather';
        const target = markPlayer(origin,4,run.lastFeatherTarget);
        if (!target) return;
        run.lastFeatherTarget = target.id;
        tiles = [tileOf(target)];
      } else if (m.kind === 'garden') {
        kind = 'slime';
        const distance = distances[cell(origin.x,origin.y)];
        if (distance < 0 || distance > 4) return;
        tiles = [origin];
      } else return;
      run.skill = {kind,sourceId:m.id,tiles,phase:'warn',time:kind === 'slime' ? .55 : 1};
    }

    function advanceSkill(dt) {
      const skill = run.skill;
      if (!skill) {
        run.skillCooldown = Math.max(0,(run.skillCooldown ?? 2)-dt);
        return;
      }
      const slime = skill.kind === 'slime';
      skill.time -= dt;
      if (skill.time <= 0) {
        if (skill.phase === 'strike') {
          run.skill = null;
          run.skillCooldown = 3;
          return;
        }
        skill.phase = 'strike';
        skill.time = slime ? 2.6 : .27;
      }
      if (!slime && skill.phase === 'strike') {
        for (const p of players) if (containsPlayer(skill.tiles,p)) hurt(p);
      }
    }

    function movementScale(p) {
      const s = run.skill;
      return p.shield <= 0 && s?.kind === 'slime' && s.phase === 'strike' && containsPlayer(s.tiles,p) ? .6 : 1;
    }

    function openDirection(x,y,facing) {
      const open = dir => {
        const [dx,dy] = heading[dir];
        return game.tiles[y+dy]?.[x+dx] === '.';
      };
      return open(facing) ? facing : Object.keys(heading).find(open) || facing;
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
        const dir = dx ? (dx>0?'right':'left') : dy ? (dy>0?'down':'up') : openDirection(x,y,crab.dir);
        const [sx,sy] = heading[dir];
        const trail = [];
        for (let n=1; n<=chargeRange; n++) {
          const nx = x+sx*n, ny = y+sy*n;
          if (game.tiles[ny]?.[nx] !== '.') break;
          trail.push({x:nx,y:ny});
        }
        if (!trail.length || trail.length < distance) continue;
        // A player sharing the starting square can be hit on the first stride.
        if (!distance) trail.unshift({x,y});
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
        if (crab.phaseTime || (crab.summoned && otherBossCasting(crab)) || !warnHermit(crab)) chase(crab,dt);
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
      // The printed lane defines the width. Only the moving crab can deal damage.
      for (const p of players) {
        if (Math.abs(p[axis]-crab[axis]) < .64 && containsPlayer(crab.trail,p)) hurt(p);
      }
      if (distance < remaining) return null;
      const hitWall = game.tiles[end.y+dy]?.[end.x+dx] !== '.';
      Object.assign(crab,{phase:hitWall?'stunned':'stalk',phaseTime:hitWall?3.4:.7,
        hitThisCrash:false,trail:[],moving:false});
      return null;
    }

    function warnMapBoss(m, secondPulse = false) {
      const origin = tileOf(m);
      const reach = m.kind === 'gardenBoss' || m.kind === 'ruinsBoss' || m.kind === 'orchardBoss' ? 3 : 5;
      const target = secondPulse ? players.find(p=>p.alive && p.id === m.lastTarget) || markPlayer(origin,Infinity) :
        markPlayer(origin,reach,m.lastTarget);
      if (!target) return false;
      const aim = tileOf(target), dx = aim.x-origin.x, dy = aim.y-origin.y;
      const previousDir = m.dir;
      if (dx || dy) m.dir = Math.abs(dx)>=Math.abs(dy) ? (dx>0?'right':'left') : (dy>0?'down':'up');
      else m.dir = openDirection(origin.x,origin.y,m.dir);
      const [fx,fy] = heading[m.dir], cells = new Set();
      function mark(x,y) {
        if (game.tiles[y]?.[x] !== '.') return false;
        cells.add(cell(x,y));
        return true;
      }
      function ray(from, sx, sy, length) {
        for (let n=1; n<=length; n++) {
          const x=from.x+sx*n, y=from.y+sy*n;
          if (sx && sy && game.tiles[y-sy]?.[x] !== '.' && game.tiles[y]?.[x-sx] !== '.') break;
          if (!mark(x,y)) break;
        }
      }
      switch (m.kind) {
        case 'sakuraBoss':
          m.landing = aim;
          mark(aim.x,aim.y);
          for (const [sx,sy] of steps) ray(aim,sx,sy,1);
          break;
        case 'harborBoss':
          mark(aim.x,aim.y);
          ray(aim,-1,0,2);
          ray(aim,1,0,2);
          break;
        case 'gardenBoss':
          for (let y=-2; y<=2; y++) for (let x=-2; x<=2; x++) {
            if (Math.max(Math.abs(x),Math.abs(y))===2) mark(origin.x+x,origin.y+y);
          }
          break;
        case 'marketBoss':
          mark(aim.x,aim.y);
          for (const sx of [-1,1]) for (const sy of [-1,1]) mark(aim.x+sx,aim.y+sy);
          break;
        case 'snowBoss':
          for (const p of players) if (p.alive) mark(Math.floor(p.x),Math.floor(p.y));
          if (cells.size===1) {
            for (const [sx,sy] of [heading[target.dir],...steps]) if (mark(aim.x+sx,aim.y+sy)) break;
          }
          break;
        case 'ruinsBoss':
          mark(origin.x,origin.y);
          for (const [sx,sy] of steps) ray(origin,sx,sy,3);
          break;
        case 'orchardBoss':
          ray(origin,fx,fy,3);
          ray(origin,fx+fy,fy+fx,3);
          ray(origin,fx-fy,fy-fx,3);
          if (!cells.size && !dx && !dy) mark(origin.x,origin.y);
          break;
        case 'lavaBoss':
          ray(origin,fx,fy,5);
          // If the player has ducked behind a wall since the first blast,
          // finish the second shot along the original lane.
          if (secondPulse && !cells.size) {
            m.dir = previousDir;
            ray(origin,...heading[m.dir],5);
          }
          if (!cells.size && !dx && !dy) mark(origin.x,origin.y);
          break;
      }
      // A wall can obstruct a whole fan or fire lane. Chase to an open
      // angle instead of previewing an attack that has no target cells.
      if (!cells.size) return false;
      Object.assign(m,{phase:'warn',phaseTime:secondPulse ? 1 : 1.2,lastTarget:target.id,secondPulse,
        attackTiles:[...cells].map(k=>({x:k%width,y:Math.floor(k/width)})),target:null,moving:false});
      return true;
    }

    function advanceMapBoss(m,dt) {
      m.phaseTime = Math.max(0,m.phaseTime-dt);
      if (m.phase === 'recover') {
        const blast = waterAt(m);
        if (blast && !m.hitThisOpening) {
          m.hp--;
          if (!m.hp) return blast;
          m.hitThisOpening = true;
          sound('ko',blast.owner);
        }
        if (!m.phaseTime) Object.assign(m,{phase:'stalk',phaseTime:1.25});
      } else if (m.phase === 'stalk') {
        if (m.phaseTime || (m.summoned && otherBossCasting(m)) || !warnMapBoss(m)) {
          chase(m,dt);
          for (const p of players) if (Math.hypot(p.x-m.x,p.y-m.y)<.57) hurt(p);
        }
      } else if (m.phase === 'warn' && !m.phaseTime) {
        if (m.landing && game.tiles[m.landing.y]?.[m.landing.x] === '.') {
          m.x = m.landing.x+.5;
          m.y = m.landing.y+.5;
        }
        m.phase='strike';
        m.phaseTime=.32;
      }
      if (m.phase === 'strike') {
        for (const p of players) if (containsPlayer(m.attackTiles,p)) hurt(p);
        if (!m.phaseTime) {
          if (m.kind === 'lavaBoss' && !m.secondPulse && warnMapBoss(m,true)) return null;
          Object.assign(m,{phase:'recover',phaseTime:3.8,attackTiles:[],hitThisOpening:false});
        }
      }
      return null;
    }

    function otherBossCasting(caster) {
      return game.monsters.some(m=>m !== caster && (m.phase === 'warn' || m.phase === 'strike' || m.phase === 'charge'));
    }

    function callGuardian(dragon) {
      // A six-heart dragon from an older checkpoint finishes its existing fight.
      if (dragon.summonsCalled == null || dragon.summonsCalled >= 2) return;
      const threshold = dragon.summonsCalled === 0 ? 6 : 3;
      if (dragon.hp > threshold || game.monsters.some(m=>m.summoned)) return;
      const k = spawnCell(true);
      if (k === null) return;
      const choices = summonKinds.filter(kind=>kind !== dragon.lastSummonKind);
      const kind = choices[Math.floor(random()*choices.length)];
      const guardian = {kind,summoned:true,id:run.nextId++,hp:1,maxHp:1,
        x:k%width+.5,y:Math.floor(k/width)+.5,dir:'down',moving:false,target:null,
        phase:'stalk',phaseTime:1.25};
      if (kind === 'hermit') guardian.trail = [];
      else guardian.attackTiles = [];
      game.monsters.push(guardian);
      dragon.lastSummonKind = kind;
      dragon.summonsCalled++;
    }

    function tideWarning(dragon, secondPulse = false) {
      const living = players.filter(p=>p.alive);
      if (!living.length) return;
      if (!secondPulse) {
        const pattern = dragon.hp > dragon.maxHp*2/3 ? ['cross','ring'] : ['undertow','cross','ring','frostPincer'];
        dragon.attack = pattern[dragon.cycle % pattern.length];
        // Lock both rings' direction now, even if a hit changes phase mid-attack.
        dragon.inwardRing = dragon.attack === 'ring' && dragon.maxHp === dragonHearts && dragon.hp <= dragon.maxHp/3;
        if (dragon.attack === 'cross' || dragon.attack === 'frostPincer') {
          const last = dragon.lastTarget ||= {};
          const target = markPlayer(tileOf(dragon),Infinity,last[dragon.attack]);
          last[dragon.attack] = target.id;
          dragon.anchors = [tileOf(target)];
        } else dragon.anchors = (dragon.attack === 'ring' ? [dragon] : living).map(tileOf);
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
          const radius = Boolean(dragon.inwardRing) !== secondPulse ? 3 : 2;
          for (let dy=-radius; dy<=radius; dy++) for (let dx=-radius; dx<=radius; dx++) {
            if (Math.max(Math.abs(dx),Math.abs(dy)) === radius) mark(x+dx,y+dy);
          }
        } else if (dragon.attack === 'frostPincer') {
          if (secondPulse) for (const tile of pincerTiles({x,y})) mark(tile.x,tile.y);
          else mark(x,y);
        } else {
          const diagonal = dragon.attack === 'undertow' && !secondPulse;
          const rays = diagonal ? [[1,1],[1,-1],[-1,1],[-1,-1]] : steps;
          mark(x,y);
          const extended = dragon.maxHp === dragonHearts && dragon.hp <= dragon.maxHp*2/3;
          const length = (diagonal ? 2 : 3) + (extended ? 1 : 0);
          for (const [dx,dy] of rays) for (let n=1; n<=length; n++) {
            if (!mark(x+dx*n,y+dy*n)) break;
          }
        }
      }
      Object.assign(dragon,{phase:'warn',phaseTime:dragon.hp <= dragon.maxHp/3 ? .85 : 1.25,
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
      callGuardian(m);
      m.phaseTime = Math.max(0,m.phaseTime-dt);
      if (m.phase === 'stalk') {
        if (!m.phaseTime && !otherBossCasting(m)) tideWarning(m);
        else {
          chase(m,dt);
          for (const p of players) if (Math.hypot(p.x-m.x,p.y-m.y)<.62) hurt(p);
        }
      } else if (m.phase === 'warn') {
        if (!m.phaseTime) { m.phase='strike'; m.phaseTime=.4; }
      } else if (m.phase === 'recover' && !m.phaseTime) {
        m.phase = 'stalk';
        m.phaseTime = m.hp <= m.maxHp/3 ? 1.1 : 1.75;
      }
      if (m.phase === 'strike') {
        for (const p of players) {
          if (containsPlayer(m.attackTiles,p)) hurt(p);
        }
        if (!m.phaseTime) {
          if (!m.secondPulse && m.attack !== 'cross') tideWarning(m,true);
          else Object.assign(m,{phase:'recover',phaseTime:1.1,attackTiles:[],anchors:[]});
        }
      }
      return null;
    }

    function defeat(m, blast, boss) {
      const attacker = players.find(p=>p.id === blast.owner);
      if (attacker) {
        attacker.kos++;
        if (attacker.id === 0) game.stats.kos++;
      }
      sound('ko',attacker?.id);
      // Reinforcements count toward the player's KOs, but never toward stage targets or loot.
      if (m.summoned || m.escort) return;
      if (run.skill?.sourceId === m.id && (run.skill.kind !== 'slime' || run.skill.phase === 'warn')) {
        run.skill = null;
        run.skillCooldown = 3;
      }
      const x = Math.floor(m.x), y = Math.floor(m.y);
      run.waveKills++;
      run.kills++;
      if (!game.items.some(i => i.x === x && i.y === y) && random() < .35) {
        // Keep both seeded rolls for the next map. A boss kill freezes pickups immediately.
        const type = loot[Math.floor(random()*loot.length)];
        if (!boss) game.items.push({x,y,type});
      }
    }

    function placeAtEntry(p) {
      p.x = (run.final ? 8 : 1) + p.id*2 + .5;
      p.y = run.final ? 11.5 : 1.5;
      Object.assign(p,{target:null,push:null,dir:'down',moving:false,immune:2.5});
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
        run.skill = null;
        run.skillCooldown = 2;
        // Movement and water share this grid by reference.
        game.tiles.splice(0,height,...makeField(random,game.map,run.final));
        for (const group of [game.bombs,game.blasts,game.pushes,game.echoes,game.items]) group.length = 0;
        lastBlockers = null;
        if (!run.final) seedItems();
        for (const p of players) {
          placeAtEntry(p);
          p.hp = Math.min(maxHearts,p.hp+1);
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

    function hasNextWave() {
      return legacy ? run.wave < run.totalWaves : !run.final;
    }

    function finishWave() {
      if (hasNextWave()) {
        const pending = players.filter(p=>p.powers.length<3).map(p=>p.id);
        if (pending.length && (legacy || run.wave<=3)) run.draft = {wave:run.wave,pending};
        else nextWave();
      } else {
        game.result = {outcome:'win',winner:0};
        sound('end','win');
      }
    }

    function animateClear(dt) {
      run.clear.defeatLeft = Math.max(0,run.clear.defeatLeft-dt);
      if (run.clear.defeatLeft > 1e-8) return;
      delete run.clear;
      finishWave();
    }

    function update(dt) {
      routes();
      const biomeSkill = !legacy && !run.final && run.bossId == null && skillMaps.has(game.map);
      let defeated;
      for (let i=game.monsters.length-1; i>=0; i--) {
        const m = game.monsters[i];
        // Water remains lethal for its entire visible lifetime, including
        // a monster that enters an already bursting lane on this step.
        let blast;
        if (m.summoned) {
          const advanceGuardian = m.kind === 'hermit' ? advanceHermit : advanceMapBoss;
          blast = waterAt(m) || advanceGuardian(m,dt) || waterAt(m);
          if (blast) m.hp = 0;
        } else if (m.kind === 'hermit') blast = advanceHermit(m,dt);
        else if (m.kind === 'leviathan') blast = advanceDragon(m,dt);
        else if (bosses[m.kind]) blast = advanceMapBoss(m,dt);
        else {
          if (m.shellTime > 0) m.shellTime = Math.max(0,m.shellTime-dt);
          blast = !m.shellTime && waterAt(m);
          if (!blast) {
            if (biomeSkill) warnSkill(m);
            if (run.skill?.sourceId === m.id && run.skill.kind !== 'slime') m.moving = false;
            else chase(m,dt);
            blast = !m.shellTime && waterAt(m);
          }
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
        if (blast) {
          const boss = m.kind === 'leviathan' || (m.id != null && m.id === run.bossId);
          defeat(m,blast,boss);
          game.monsters.splice(i,1);
          if (!m.summoned && !m.escort) (defeated ||= []).push({...m,moving:false});
          if (boss) {
            game.monsters.length = 0;
            break;
          }
        }
      }
      if (biomeSkill) advanceSkill(dt);
      if (!players.some(p=>p.alive)) {
        game.result = {outcome:'lose',winner:null};
        sound('end','lose');
        return;
      } else if (run.waveKills === run.waveTarget) {
        if (hasNextWave() || run.bossId != null) {
          if (defeated) run.clear = {monsters:defeated,defeatLeft:clearDefeatTime};
          else finishWave();
          return;
        }
        // Older checkpoints can finish the last normal wave without a boss.
        run.waveTarget++;
        run.target++;
      }
      if (!legacy && !run.final && run.bossId != null) {
        const boss = game.monsters.find(m=>m.id === run.bossId);
        if (boss) advanceEscorts(boss,dt);
        return;
      }
      run.spawnIn = Math.max(0, run.spawnIn-dt);
      const limit = legacy ? run.wave + players.length + 1 : players.length+2;
      if (!run.spawnIn && run.spawned < run.waveTarget && game.monsters.length < limit) {
        spawn();
        run.spawnIn = 1.9;
      }
    }

    if (fresh) {
      run.skillCooldown = 2;
      if (run.final) players.forEach(placeAtEntry);
      routes();
      spawn();
      if (!run.final) spawn();
      run.spawnIn = 2;
    }
    return {update,hurt,nextWave,animateClear,movementScale,invalidateRoutes() { lastBlockers = null; }};
  }

  const api = {makeField,startEncounter,migrateCheckpoint,maxHearts,dragonHearts,mapIds,bossKind,habitats,bosses,clearDefeatTime};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.BubbleAdventure = api;
})(typeof window !== 'undefined' ? window : globalThis);
