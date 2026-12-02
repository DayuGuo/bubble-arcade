/* Offline expedition rules. Positions and blasts use the same tile coordinates as the arena. */
(function (root) {
  'use strict';
  const WIDTH = 21, HEIGHT = 15;
  const stages = [5, 7, 9];
  const steps = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  const maxHearts = 3;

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
    const queue = new Uint16Array(width * height);
    let routeIn = 0;

    // One distance field serves every monster and both players. Rebuild at
    // most five times per second as players move and obstacles change.
    function routes() {
      distances.fill(-1);
      let head = 0, tail = 0;
      for (const player of players) {
        if (!player.alive) continue;
        const k = cell(Math.floor(player.x), Math.floor(player.y));
        if (distances[k] !== -1) continue;
        distances[k] = 0;
        queue[tail++] = k;
      }
      while (head < tail) {
        const k = queue[head++], x = k % width, y = Math.floor(k / width);
        for (const [dx, dy] of steps) {
          const nx = x + dx, ny = y + dy, next = cell(nx, ny);
          if (distances[next] !== -1 || !canEnter(nx, ny)) continue;
          distances[next] = distances[k] + 1;
          queue[tail++] = next;
        }
      }
      routeIn = .2;
    }

    function spawn() {
      const options = [];
      for (let k = 0; k < distances.length; k++) {
        if (distances[k] < 6 || distances[k] > 14) continue;
        const x = k % width, y = Math.floor(k / width);
        if (!canEnter(x, y) || game.blasts.some(b => b.x === x && b.y === y)) continue;
        if (game.monsters.some(m => Math.abs(m.x - x - .5) + Math.abs(m.y - y - .5) < 2)) continue;
        options.push(k);
      }
      if (!options.length) return false;
      const k = options[Math.floor(random() * options.length)];
      const kind = run.wave > 1 && run.spawned % 3 === 1 ? 'ember' : 'moss';
      game.monsters.push({id:run.nextId++, x:k % width + .5, y:Math.floor(k / width) + .5,
        kind, dir:'down', moving:false, target:null});
      run.spawned++;
      return true;
    }

    function chase(m, dt) {
      const x = Math.floor(m.x), y = Math.floor(m.y);
      const speed = (m.kind === 'ember' ? 1.85 : 1.24) + run.wave * .12;
      const nearby = players.find(p=>p.alive && Math.floor(p.x) === x && Math.floor(p.y) === y);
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
        const here = distances[cell(x,y)];
        for (let i=0; i<steps.length; i++) {
          const [dx,dy] = steps[(i + m.id) % steps.length];
          const nx = x + dx, ny = y + dy;
          const distance = distances[cell(nx,ny)];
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

    function wetMonster(m) {
      const x = Math.floor(m.x), y = Math.floor(m.y);
      const blast = game.blasts.find(b => b.x === x && b.y === y);
      if (!blast) return false;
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
      return true;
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
      if ((routeIn -= dt) <= 0) routes();
      for (let i=game.monsters.length-1; i>=0; i--) {
        const m = game.monsters[i];
        // Water remains lethal for its entire visible lifetime, including
        // a monster that enters an already bursting lane on this step.
        let defeated = wetMonster(m);
        if (!defeated) { chase(m,dt); defeated = wetMonster(m); }
        if (defeated) { game.monsters.splice(i,1); continue; }
        for (const p of players) if (Math.hypot(p.x-m.x,p.y-m.y)<.56) hurt(p);
      }
      if (!players.some(p=>p.alive)) {
        game.result = {outcome:'lose',winner:null};
      } else if (run.waveKills === run.waveTarget) {
        if (run.wave === run.totalWaves) game.result = {outcome:'win',winner:0};
        else nextWave();
      }
      if (game.result) { sound('end',game.result.outcome); return; }
      run.spawnIn = Math.max(0, run.spawnIn-dt);
      if (!run.spawnIn && run.spawned < run.waveTarget && game.monsters.length < run.wave + players.length + 1) {
        // Verify the live route even if bubbles have closed a passage since
        // the last movement search. A blocked spawn can retry after they pop.
        routes();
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
    return {update,hurt};
  }

  const api = {makeField,startEncounter,maxHearts};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.BubbleAdventure = api;
})(typeof window !== 'undefined' ? window : globalThis);
