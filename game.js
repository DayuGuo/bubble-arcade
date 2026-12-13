(function (root) {
  'use strict';

  const adventureRules = root.BubbleAdventure || require('./adventure.js');
  const ROUND_TIME = 120;
  const FUSE = 2.45;
  const SPLASH_TIME = 0.43;
  const ECHO_WARNING_TIME = 0.5;
  const ECHO_DELAY = SPLASH_TIME + ECHO_WARNING_TIME;
  const ROLL_STEP = 0.16;
  const POWERS = Object.freeze(['lure', 'echo', 'roll']);
  const RADIUS = 0.22;
  const PUSH_HOLD = 0.40;
  const PUSH_SLIDE = 0.18;
  const FIRST_DROP = 30;
  const DIRECTIONS = [
    { x: 1, y: 0, name: 'right' },
    { x: 0, y: 1, name: 'down' },
    { x: -1, y: 0, name: 'left' },
    { x: 0, y: -1, name: 'up' },
  ];
  const ITEM_TYPES = Object.freeze(['capacity', 'power', 'speed', 'shield', 'needle']);
  const SHIELD_TIME = 6;
  const BASE_POWER = 2, BASE_SPEED = 3.55, SPEED_STEP = .42;
  const TRAP_TIME = 4.5;

  // Each row describes the left half, including the centre. Mirror it so both
  // teams have the same routes, power-ups and cover at the start of a round.
  const MAP_HALVES = {
    sakura: [
      '#######', '#...X+.', '#.#.+.#', '#++.#..', '#.#.++.',
      '#+.....', '#+.#..+', '#+..+..', '#.#.+#.', '#...X+.', '#######',
    ],
    harbor: [
      '########', '#...X..+', '#.#.#+#.', '#...+...', '#+#+#.#.',
      '#.+..+..', '#.#+#.#.', '#...+..+', '#.#.#+#.', '#...X...', '########',
    ],
    garden: [
      '########', '#...+.+.', '#.#..+.#', '#..X#...', '#+..#.+.',
      '#.#...#.', '#+..#..+', '#..X#...', '#.#..+.#', '#...+.+.', '########',
    ],
    market: [
      '########', '#...++..', '#.#...#.', '#..X.+..', '#+##.#+.',
      '#...+..+', '#.##.#+.', '#..X.+..', '#.#...#.', '#...++..', '########',
    ],
    // Three pools around a stone reef. Break through the thin crate
    // partitions to cross behind someone holding the middle channel.
    reef: [
      '########', '#...X...', '#..##..+', '#+....#.', '#..#+..#',
      '#.+#....', '#..#+..#', '#+....#.', '#..##..+', '#...X...', '########',
    ],
    // Long sightlines across the rink, with pockets behind the side walls
    // and two lines of breakable cover on the approach.
    snow: [
      '########', '#...X..+', '#.#...#.', '#..++...', '#.###..+',
      '#.......', '#.###..+', '#..++...', '#.#...#.', '#...X..+', '########',
    ],
    // Twin galleries and a central chamber. Opening any gallery door
    // creates a short flank around the paired pillars.
    ruins: [
      '########', '#...++..', '#..#..#.', '#.##+.#.', '#..X....',
      '#+.#.##+', '#..X....', '#.##+.#.', '#..#..#.', '#...++..', '########',
    ],
    // Regular orchard rows make long north/south lanes. The staggered
    // hedges interrupt movement from side to side until cleared.
    orchard: [
      '########', '#....+..', '#.#X#.#+', '#.+...+.', '#.#.#.#.',
      '#..+.+..', '#.#.#.#.', '#...+..+', '#.#X#.#+', '#....+..', '########',
    ],
    // The solid central ridge has three crossings. Their crate gates
    // control how soon players can switch sides or cover a second bridge.
    lava: [
      '########', '#...++.#', '#.#..#..', '#..#X..#', '#+....##',
      '#.##.+.+', '#+....##', '#..#X..#', '#.#..#..', '#...++.#', '########',
    ],
  };
  const at = p => ({ x: Math.floor(p.x), y: Math.floor(p.y) });
  const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  const isCrate = tile => tile === '+' || tile === 'X';

  function availableBubbles(game, player) {
    if (!player.alive) return 0;
    let free = player.capacity;
    for (const bubble of game.bombs) if (bubble.owner === player.id) free--;
    return Math.max(0, free);
  }

  function restoreSnapshot(snapshot) {
    // Make a restored round independent of its original checkpoint.
    const saved = JSON.parse(JSON.stringify(snapshot));
    saved.tiles = saved.tiles.map(row => typeof row === 'string' ? [...row] : row);
    saved.items = saved.items.filter(item => item.type !== 'lightning');
    for (const p of saved.players) {
      if (p.trapped) p.moving = false;
      delete p.boost;
      const removed = p.pickups?.lightning || 0;
      if (removed) {
        p.items -= removed;
        if (p.id === 0) saved.stats.items -= removed;
      }
    }
    if (saved.mode === 'adventure') adventureRules.migrateCheckpoint(saved);
    return saved;
  }

  function createGame(options = {}) {
    const saved = options.snapshot ? restoreSnapshot(options.snapshot) : null;
    const config = saved || options;
    const mode = ['adventure', 'teams'].includes(config.mode) ? config.mode : 'battle';
    const directFinal = mode === 'adventure' && config.map === 'leviathan';
    const map = directFinal ? 'reef' : Object.hasOwn(MAP_HALVES, config.map) ? config.map : 'sakura';
    const sound = typeof options.sound === 'function' ? options.sound : () => {};
    const adventure = mode === 'adventure' ? adventureRules : null;
    const botSeats = Array.isArray(options.botSeats) ? options.botSeats : [];
    const humanSeats = options.seats || [0];
    let seats;
    if (saved) seats = saved.players.map(p => p.id);
    else if (adventure) seats = humanSeats.includes(1) ? [0,1] : [0];
    else seats = [0,1,2,3].filter(id => mode === 'teams' || id === 0 || humanSeats.includes(id) || botSeats.includes(id));
    const practice = !adventure && seats.length === 1;
    const dropInterval = practice ? 10 : 5;
    const freeForAll = mode === 'battle';
    const game = {
      countdown: practice || options.countdown === 0 ? 0 : 3,
      timeLeft: practice || adventure ? null : ROUND_TIME, result: null, bombs: [], blasts: [], items: [], pushes: [],
      stats: { elapsed: 0, kos: 0, rescues: 0, crates: 0, items: 0 },
      ...saved, mode, map, update, rushAt: practice || adventure ? 60 : FIRST_DROP,
      randomState: (saved?.randomState ?? options.seed ?? Math.floor(Math.random() * 0x100000000)) >>> 0,
    };
    // Mulberry32 uses one serializable uint32. Every subsequent bot decision
    // and crate drop is reproducible from a checkpoint and the same inputs.
    const random = options.random || (() => {
      let t = game.randomState = (game.randomState + 0x6D2B79F5) >>> 0;
      t = Math.imul(t ^ t >>> 15, t | 1);
      t ^= t + Math.imul(t ^ t >>> 7, t | 61);
      return ((t ^ t >>> 14) >>> 0) / 0x100000000;
    });
    const tiles = saved ? saved.tiles : adventure ? adventure.makeField(random,map,directFinal) :
      MAP_HALVES[map].map(half => [...half, ...half.slice(0, -1).split('').reverse()]);
    const height = tiles.length, width = tiles[0].length;
    Object.assign(game, {width,height,tiles});
    const key = (x, y) => y * width + x;
    const corners = [[1, 1], [1, height - 2], [width - 2, 1], [width - 2, height - 2]];
    if (adventure) corners[1] = [3,1];
    else if (freeForAll && seats.length === 2) corners[1] = [width - 2,1];
    const players = seats.map((id, index) => {
      const [x, y] = corners[id];
      const previous = saved?.players[index];
      return {
        id, x: x + 0.5, y: y + 0.5, dir: 'down',
        team: freeForAll ? id : Math.floor(id / 2),
        bot: !adventure && id > 0 && (botSeats.includes(id) || (mode === 'teams' && !humanSeats.includes(id))),
        ...(adventure ? {hp:adventure.maxHearts, maxHp:adventure.maxHearts, powers:directFinal ? [...POWERS] : []} : {}),
        alive: true, trapped: 0, immune: 0, speed: BASE_SPEED, power: BASE_POWER, capacity: 1,
        shield: 0, needles: 0, action: null, actionTime: 0,
        target: null, think: saved ? 0 : 0.20 + random() * 0.35, cooldown: 0,
        moving: false, push: null, trappedBy: null, kos: 0, rescues: 0, crates: 0, items: 0,
        ...previous,
        pickups: Object.fromEntries(ITEM_TYPES.map(type => [type, previous?.pickups?.[type] || 0])),
      };
    });
    const bySeat = new Map(players.map(p => [p.id, p]));
    game.players = players;
    function seedItems() {
      const landmarks = [[3, 2, 'capacity'], [5, 5, 'power'], [3, height - 3, 'speed']];
      if (game.map === 'sakura') {
        const center = (width - 1) / 2;
        landmarks.push([center, 5, 'needle'], [center, 7, 'shield']);
      }
      for (const [left, y, type] of landmarks) {
        for (const x of new Set([left, width - 1 - left])) {
          if (tiles[y][x] === '.') game.items.push({ x, y, type });
        }
      }
    }
    if (!saved && !directFinal) seedItems();

    const bombAt = (x, y) => game.bombs.find(b => b.x === x && b.y === y);
    const bombBlocks = (x, y) => game.bombs.some(b =>
      b.x === x && b.y === y || b.motion && (b.motion.fromX === x && b.motion.fromY === y ||
        b.motion.toX === x && b.motion.toY === y));
    const open = (x, y) => tiles[y] && tiles[y][x] === '.';
    // A sliding crate occupies its destination immediately and still covers
    // its old square until the slide finishes. Reserve both for all movers.
    const canEnter = (x, y) => open(x, y) && !bombBlocks(x, y) &&
      !game.pushes.some(s => s.fromX === x && s.fromY === y);
    const encounter = adventure?.startEncounter(game,random,sound,canEnter,move,eliminate,ITEM_TYPES,seedItems,directFinal);
    if (encounter) {
      game.echoes ||= [];
      game.choosePower = (seat, power) => {
        const draft = game.adventure.draft;
        const player = bySeat.get(seat);
        if (!draft?.pending.includes(seat) || !POWERS.includes(power) || player.powers.includes(power)) return false;
        player.powers.push(power);
        draft.pending = draft.pending.filter(id => id !== seat);
        if (!draft.pending.length) {
          delete game.adventure.draft;
          encounter.nextWave();
        }
        return true;
      };
    }

    function placeBomb(p) {
      const { x, y } = at(p);
      if (p.trapped || bombBlocks(x, y) || !availableBubbles(game, p)) return false;
      // Adventure chains bubbles when a wave arrives. Its lingering water can
      // still hurt players, but it has already passed a newly planted bubble.
      const instant = !encounter && game.blasts.some(b => b.x === x && b.y === y);
      const bomb = { x, y, owner:p.id, power:p.power, timer:instant ? 0 : FUSE };
      for (const power of p.powers || []) bomb[power] = true;
      game.bombs.push(bomb);
      p.action = 'place';
      p.actionTime = 0.24;
      sound('drop', p.id);
      return true;
    }

    function footprint(bomb) {
      const center = { x: bomb.x, y: bomb.y, edges: 0 };
      const cells = [center];
      for (let direction = 0; direction < DIRECTIONS.length; direction++) {
        const d = DIRECTIONS[direction];
        let previous = center;
        for (let n = 1; n <= bomb.power; n++) {
          const x = bomb.x + d.x * n;
          const y = bomb.y + d.y * n;
          if (!tiles[y] || tiles[y][x] === '#') break;
          // Only join hit tiles that belong to this ray. Separate bursts in
          // adjacent lanes can touch visually without flowing into each other.
          previous.edges |= 1 << direction;
          const cell = { x, y, edges: 1 << ((direction + 2) % 4) };
          cells.push(cell);
          previous = cell;
          if (isCrate(tiles[y][x]) || bombAt(x, y)) break;
        }
      }
      return cells;
    }

    // A co-op player is safe in their partner's water, but still takes damage
    // from their own overlapping ray until that particular ray has vanished.
    function mergeExposure(blast, owner, ttl, extra) {
      if (!encounter || blast.owner == null) return;
      for (const p of players) {
        if (blast.owner === p.id) continue;
        const until = owner == null || owner === p.id ? game.stats.elapsed + ttl : extra?.[p.id];
        if (until > game.stats.elapsed) {
          blast.alsoHurts ||= {};
          blast.alsoHurts[p.id] = Math.max(blast.alsoHurts[p.id] || 0, until);
        }
      }
    }

    function detonate() {
      const pending = game.bombs.filter(b => b.timer <= 0);
      const echoes = game.echoes?.filter(e => e.delay <= 0);
      if (!pending.length && !echoes?.length) return;
      const exploded = new Set(pending);
      const covered = new Map();
      function splash(cells, owner) {
        for (const cell of cells) {
          const k = key(cell.x, cell.y);
          const overlap = covered.get(k);
          if (overlap) {
            overlap.edges |= cell.edges;
            mergeExposure(overlap,owner,SPLASH_TIME);
          } else covered.set(k, { ...cell, owner, ttl:SPLASH_TIME });
          const next = bombAt(cell.x, cell.y);
          if (next && !exploded.has(next)) {
            exploded.add(next);
            pending.push(next);
          }
        }
      }
      if (echoes?.length) {
        game.echoes = game.echoes.filter(e => e.delay > 0);
        for (const echo of echoes) splash(echo.cells, echo.owner);
      }
      for (let i = 0; i < pending.length; i++) {
        const bomb = pending[i], cells = footprint(bomb);
        if (bomb.echo) game.echoes.push({owner:bomb.owner, cells, delay:ECHO_DELAY});
        splash(cells, bomb.owner);
      }
      game.bombs = game.bombs.filter(b => !exploded.has(b));
      game.blasts = game.blasts.filter(b => {
        const overlap = covered.get(key(b.x,b.y));
        if (overlap) mergeExposure(overlap,b.owner,b.ttl,b.alsoHurts);
        return !overlap;
      });
      game.items = game.items.filter(item => !covered.has(key(item.x, item.y)));
      for (const blast of covered.values()) {
        game.blasts.push(blast);
        if (!isCrate(tiles[blast.y][blast.x])) continue;
        blast.broken = tiles[blast.y][blast.x];
        tiles[blast.y][blast.x] = '.';
        encounter?.invalidateRoutes();
        if (blast.owner != null) bySeat.get(blast.owner).crates++;
        if (blast.owner === 0) game.stats.crates++;
        if (random() < 0.52) {
          const type = ITEM_TYPES[Math.floor(random() * ITEM_TYPES.length)];
          game.items.push({ x: blast.x, y: blast.y, type });
        }
      }
      if (game.pushes.length) game.pushes = game.pushes.filter(s => tiles[s.y][s.x] === 'X');
      sound('burst');
    }

    function rollOneTile(b, dx, dy) {
      const x = b.x + dx, y = b.y + dy;
      const overlaps = entity => Math.abs(entity.x - x - .5) < .5 + RADIUS &&
        Math.abs(entity.y - y - .5) < .5 + RADIUS;
      if (!canEnter(x,y) || players.some(p => p.alive && overlaps(p)) || game.monsters.some(overlaps)) return false;
      b.motion = {fromX:b.x, fromY:b.y, toX:x, toY:y, dx, dy, remaining:ROLL_STEP, duration:ROLL_STEP};
      return true;
    }

    function advanceRoll(b, dt) {
      // The drawn center and explosion both cross into the next cell halfway
      // through the slide. Reserve both tiles until the centre arrives.
      while (b.motion && dt > 0) {
        const motion = b.motion;
        const elapsed = Math.min(dt, motion.remaining);
        motion.remaining -= elapsed;
        dt -= elapsed;
        if (motion.remaining <= ROLL_STEP / 2) {
          b.x = motion.toX; b.y = motion.toY;
          if (game.blasts.some(cell => cell.x === b.x && cell.y === b.y)) {
            b.timer = 0;
            return;
          }
        }
        if (motion.remaining > 0) break;
        delete b.motion;
        rollOneTile(b, motion.dx, motion.dy);
      }
    }

    function move(p, dx, dy, distance) {
      if (!dx && !dy) return false;
      dx = Math.sign(dx);
      dy = dx ? 0 : Math.sign(dy);
      p.dir = dx ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
      const start = at(p);
      const offAxis = dx ? 'y' : 'x';
      const axis = dx ? 'x' : 'y';
      const sign = dx || dy;
      const centerOffset = start[offAxis] + 0.5 - p[offAxis];
      // Center into an open lane, or onto the face of a pushable crate. A
      // solid neighbor still allows the actor to approach its face off-center.
      const nextTile = tiles[start.y + dy][start.x + dx];
      const adjacent = p.powers?.includes('roll') && bombAt(start.x + dx, start.y + dy);
      const kick = adjacent?.roll && adjacent.owner === p.id && !adjacent.motion;
      const align = centerOffset !== 0 && (kick || nextTile === 'X' || canEnter(start.x + dx, start.y + dy));
      const correction = align ? Math.min(Math.abs(centerOffset), distance) : 0;
      p[offAxis] += Math.sign(centerOffset) * correction;
      distance -= correction;
      const before = p[axis];
      const forward = before + sign * (distance + RADIUS);
      const nextX = dx ? Math.floor(forward) : start.x;
      const nextY = dy ? Math.floor(forward) : start.y;
      if ((nextX !== start.x || nextY !== start.y) && !canEnter(nextX, nextY)) {
        p[axis] = sign > 0 ? start[axis] + 1 - RADIUS : start[axis] + RADIUS;
        if (kick && Math.abs(p[offAxis] - start[offAxis] - .5) < .02 &&
            rollOneTile(adjacent,dx,dy)) sound('push',p.id);
      } else {
        p[axis] += sign * distance;
      }
      return Math.abs(p[axis] - before) + correction > 0.0001;
    }

    function vacant(x, y) {
      if (!canEnter(x, y)) return false;
      if (game.items.some(i => i.x === x && i.y === y) ||
          game.blasts.some(b => b.x === x && b.y === y)) return false;
      return !players.some(p => p.alive &&
        Math.abs(p.x - (x + 0.5)) < 0.5 + RADIUS - 1e-6 &&
        Math.abs(p.y - (y + 0.5)) < 0.5 + RADIUS - 1e-6);
    }

    function dropSupplies(landedAt) {
      const free = [];
      for (let y = 1; y < height - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
          if (vacant(x, y)) free.push({ x, y, landedAt });
        }
      }
      const count = Math.min(free.length, 3 + Math.floor(random() * 2));
      const bombs = count > 1 ? 1 + Math.floor(random() * (count - 1)) : 0;
      for (let i = 0; i < count; i++) {
        const [cell] = free.splice(Math.floor(random() * free.length), 1);
        if (i < bombs) game.bombs.push({ ...cell, owner: null, power: 2, timer: FUSE });
        else game.items.push({ ...cell, type: ITEM_TYPES[Math.floor(random() * ITEM_TYPES.length)] });
      }
      if (count) sound('airdrop');
    }

    function pressCrate(p, input, dt) {
      const dx = Math.sign(input.dx || 0);
      const dy = dx ? 0 : Math.sign(input.dy || 0);
      const current = at(p);
      const x = current.x + dx, y = current.y + dy;
      // The player must be physically against the face; a held direction in
      // the adjacent square, or a turn from another lane, isn't a push yet.
      const contactX = p.x + dx * RADIUS;
      const contactY = p.y + dy * RADIUS;
      const onFace = Math.abs(contactX - (x + 0.5 - dx * 0.5)) < 0.015 &&
                     Math.abs(contactY - (y + 0.5 - dy * 0.5)) < 0.015;
      if (tiles[y][x] !== 'X' || !onFace || !vacant(x + dx, y + dy)) {
        p.push = null;
        return;
      }
      if (!p.push || p.push.x !== x || p.push.y !== y || p.push.dx !== dx || p.push.dy !== dy) {
        p.push = { x, y, dx, dy, held: 0 };
      }
      p.push.held += dt;
      if (p.push.held + 1e-8 < PUSH_HOLD) return;
      tiles[y][x] = '.';
      tiles[y + dy][x + dx] = 'X';
      game.pushes.push({ fromX: x, fromY: y, x: x + dx, y: y + dy,
                         ttl: PUSH_SLIDE, duration: PUSH_SLIDE });
      p.push = null;
      sound('push', p.id);
    }

    // Earliest arrival of water in each square. Propagate ignition time through
    // linked balloons as well, so a bot can spot a short fuse in the next lane.
    function threatMap(extra) {
      const bombs = extra ? [...game.bombs, extra] : game.bombs;
      const risks = new Map();
      const timers = bombs.map(b => b.timer);
      const zones = bombs.map(footprint);
      const indexes = new Map(bombs.map((b, i) => [key(b.x, b.y), i]));
      for (let pass = 0; pass < bombs.length; pass++) {
        let changed = false;
        for (let i = 0; i < bombs.length; i++) {
          for (const cell of zones[i]) {
            const j = indexes.get(key(cell.x, cell.y));
            if (j !== undefined && timers[i] < timers[j]) {
              timers[j] = timers[i];
              changed = true;
            }
          }
        }
        if (!changed) break;
      }
      zones.forEach((zone, i) => zone.forEach(cell => {
        const k = key(cell.x, cell.y);
        risks.set(k, Math.min(risks.get(k) ?? Infinity, timers[i]));
      }));
      game.blasts.forEach(b => risks.set(key(b.x, b.y), 0));
      return risks;
    }

    // Breadth-first order makes the first safe tile the nearest reachable exit.
    const visited = new Uint8Array(width * height);
    function searchRoutes(p, risks, rotation, visit) {
      const start = at(p);
      const nodes = [{ ...start, depth: 0, first: null }];
      visited.fill(0);
      visited[key(start.x, start.y)] = 1;
      for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i];
        if (visit(node)) return node.first;
        for (let n = 0; n < 4; n++) {
          const d = DIRECTIONS[(n + rotation) % 4];
          const x = node.x + d.x, y = node.y + d.y, k = key(x, y);
          if (visited[k] || !canEnter(x, y)) continue;
          const depth = node.depth + 1;
          const danger = risks.get(k);
          if (danger !== undefined && danger < (depth + 0.45) / p.speed) continue;
          visited[k] = 1;
          nodes.push({ x, y, depth, first: node.first || { x, y } });
        }
      }
      return null;
    }

    function escapeStep(p, risks, rotation) {
      return searchRoutes(p, risks, rotation, node => !risks.has(key(node.x, node.y)));
    }

    function nearbyCrate(node) {
      return DIRECTIONS.some(d => isCrate(tiles[node.y + d.y][node.x + d.x]));
    }

    function inRange(node, dest, power) {
      if (node.x !== dest.x && node.y !== dest.y) return false;
      const distance = manhattan(node, dest);
      if (distance > power) return false;
      const dx = Math.sign(dest.x - node.x), dy = Math.sign(dest.y - node.y);
      for (let n = 1; n < distance; n++) {
        if (!open(node.x + dx * n, node.y + dy * n)) return false;
      }
      return true;
    }

    function chooseStep(p) {
      const current = at(p);
      const risks = threatMap();
      // Draw the movement search order before evaluating a hypothetical bomb.
      // Only an escape uses the second draw, preserving replay determinism.
      const rotation = Math.floor(random() * 4);
      if (risks.has(key(current.x, current.y))) return escapeStep(p, risks, rotation);
      const enemies = players.filter(other => other.team !== p.team && other.alive)
        .map(other => ({...at(other), trapped: other.trapped}));
      const trapped = players.filter(other => other.id !== p.id && other.alive && other.trapped)
        .map(other => ({...at(other), team: other.team}));
      const canPlace = !p.cooldown && availableBubbles(game, p) > 0;
      const enemyInRange = enemies.some(other => !other.trapped && inRange(current, other, p.power));
      if (canPlace && (enemyInRange || nearbyCrate(current)) && !trapped.some(t => manhattan(current, t) <= 2)) {
        const future = threatMap({ ...current, power: p.power, timer: FUSE });
        const escape = escapeStep(p, future, Math.floor(random() * 4));
        if (escape && placeBomb(p)) {
          p.cooldown = 0.9 + random() * 0.7;
          return escape;
        }
      }
      let best = Infinity, step = null;
      searchRoutes(p, risks, rotation, n => {
        if (!n.first || risks.has(key(n.x, n.y))) return;
        let value = 30;
        if (game.items.some(item => item.x === n.x && item.y === n.y)) value = -2;
        if (nearbyCrate(n)) value = Math.min(value, 2);
        for (const other of enemies) {
          if (inRange(n, other, p.power)) value = Math.min(value, 0);
          value = Math.min(value, 4 + manhattan(n, other));
        }
        for (const other of trapped) {
          if (!manhattan(n, other)) value = other.team === p.team ? -11 : -8;
        }
        const score = value + n.depth + random() * 0.85;
        if (score < best) { best = score; step = n.first; }
      });
      return step;
    }

    function moveBot(p, dt) {
      if (!p.target) {
        p.think -= dt;
        if (p.think > 0) return;
        p.target = chooseStep(p);
        p.think = 0.035 + random() * 0.09;
        if (!p.target) return;
      }
      const tx = p.target.x + 0.5, ty = p.target.y + 0.5;
      const dx = tx - p.x, dy = ty - p.y;
      const distance = Math.abs(dx) + Math.abs(dy);
      if (distance < 0.005) { p.target = null; return; }
      const horizontal = Math.abs(dx) >= Math.abs(dy);
      p.moving = move(p, horizontal ? dx : 0, horizontal ? 0 : dy, Math.min(p.speed * dt, distance));
      if (!p.moving || Math.abs(tx - p.x) + Math.abs(ty - p.y) < 0.005) p.target = null;
    }

    function eliminate(p, owner) {
      p.alive = false;
      p.trapped = 0;
      p.target = null;
      p.push = null;
      p.moving = false;
      p.action = 'defeat';
      p.actionTime = 0.55;
      const attacker = bySeat.get(owner);
      if (attacker && attacker.team !== p.team) {
        attacker.kos++;
        if (owner === 0) game.stats.kos++;
      }
      sound('ko', p.id);
    }

    function release(p) {
      p.trapped = 0;
      p.trappedBy = null;
      p.immune = 1.05;
      p.action = 'rescue';
      p.actionTime = 0.48;
      sound('rescue', p.id);
    }

    function collect(p, type) {
      switch (type) {
        case 'capacity': p.capacity = Math.min(5, p.capacity + 1); break;
        case 'power': p.power = Math.min(8, p.power + 1); break;
        case 'speed': p.speed = Math.min(5.6, p.speed + SPEED_STEP); break;
        case 'shield': p.shield = SHIELD_TIME; break;
        case 'needle':
          if (encounter) p.hp = Math.min(p.maxHp, p.hp + 1);
          else p.needles++;
          break;
        default: return;
      }
      p.pickups[type]++;
      p.items++;
      if (p.id === 0) game.stats.items++;
      sound('item', p.id);
    }

    function resolveContacts() {
      for (const p of players) {
        if (!p.alive) continue;
        const pos = at(p);
        if (!p.trapped && !p.immune && !p.shield) {
          const hit = game.blasts.find(b => b.x === pos.x && b.y === pos.y &&
            (!encounter || b.owner === p.id || b.owner == null || b.alsoHurts?.[p.id] > game.stats.elapsed));
          if (hit) {
            if (encounter) { encounter.hurt(p); continue; }
            p.trapped = TRAP_TIME;
            p.trappedBy = hit.owner;
            p.moving = false;
            p.target = null;
            p.push = null;
            sound('trap', p.id);
          }
        }
      }
      for (const p of players) {
        if (!p.alive) continue;
        if (p.trapped) {
          const contact = players.find(other => other.id !== p.id && other.alive && !other.trapped &&
            Math.hypot(other.x - p.x, other.y - p.y) < 0.58);
          if (!contact) continue;
          if (contact.team !== p.team) {
            eliminate(p, contact.id);
          } else {
            release(p);
            contact.rescues++;
            if (contact.id === 0) game.stats.rescues++;
          }
        } else {
          const pos = at(p);
          const index = game.items.findIndex(item => item.x === pos.x && item.y === pos.y);
          if (index < 0) continue;
          if (encounter && game.items[index].type === 'needle' && p.hp >= p.maxHp) {
            // On a shared tile the injured partner gets first choice, regardless of seat order.
            if (players.some(other => other.alive && other.hp < other.maxHp &&
              Math.floor(other.x) === pos.x && Math.floor(other.y) === pos.y)) continue;
          }
          const { type } = game.items.splice(index, 1)[0];
          collect(p, type);
        }
      }
    }

    function finishRound() {
      if (practice) {
        if (!players[0].alive) {
          game.result = { outcome: 'lose', winner: null };
          sound('end', 'lose');
        }
        return;
      }
      const teams = [...new Set(players.map(p => p.team))];
      const living = teams.map(team => players.filter(p => p.team === team && p.alive).length);
      const aliveTeams = teams.filter((_, i) => living[i] > 0);
      if (game.timeLeft > 0 && aliveTeams.length > 1) return;
      const max = Math.max(...living);
      const leaders = teams.filter((_, i) => living[i] === max);
      const winner = max && leaders.length === 1 ? leaders[0] : null;
      const outcome = winner === players[0].team ? 'win' :
        (winner !== null || (freeForAll && !players[0].alive && max > 0)) ? 'lose' : 'draw';
      game.result = { outcome, winner };
      sound('end', outcome);
    }

    function ageBlasts(dt) {
      for (const blast of game.blasts) blast.ttl -= dt;
      game.blasts = game.blasts.filter(blast => blast.ttl > 0);
    }

    function tick(dt, inputs, first) {
      const previousElapsed = game.stats.elapsed;
      if (practice || encounter) game.stats.elapsed += dt;
      else {
        // Stop fuses, trap timers and movement at the actual match deadline.
        dt = Math.min(dt, game.timeLeft);
        game.timeLeft = Math.max(0, game.timeLeft - dt);
        game.stats.elapsed = ROUND_TIME - game.timeLeft;
      }
      ageBlasts(dt);
      for (const push of game.pushes) push.ttl -= dt;
      game.pushes = game.pushes.filter(push => push.ttl > 0);
      for (const e of game.echoes || []) e.delay -= dt;
      for (const b of game.bombs) {
        if (b.motion) advanceRoll(b, Math.min(dt, Math.max(0,b.timer)));
        b.timer -= dt;
      }
      detonate();
      // Existing splashes affect someone who starts a movement step on the tile.
      resolveContacts();
      for (const p of players) {
        p.moving = false;
        p.actionTime = Math.max(0, p.actionTime - dt);
        if (!p.actionTime) p.action = null;
        if (!p.alive) continue;
        p.shield = Math.max(0, p.shield - dt);
        p.cooldown = Math.max(0, p.cooldown - dt);
        p.immune = Math.max(0, p.immune - dt);
        const input = inputs[p.id] || {};
        const use = first && input.drop;
        const useNeedle = p.trapped && p.needles > 0 && (p.bot ? p.trapped < TRAP_TIME - 0.55 : use);
        if (useNeedle) {
          p.needles--;
          release(p);
        }
        if (p.trapped) {
          p.trapped = Math.max(0, p.trapped - dt);
          if (!p.trapped) eliminate(p, p.trappedBy);
          continue;
        }
        if (p.bot) {
          moveBot(p, dt);
        } else {
          if (use && !useNeedle) placeBomb(p);
          const speed = p.speed * (encounter ? encounter.movementScale(p) : 1);
          p.moving = move(p, input.dx || 0, input.dy || 0, dt * speed);
          pressCrate(p, input, dt);
        }
      }
      resolveContacts();
      if (encounter) { encounter.update(dt); return; }
      finishRound();
      const landedAt = Math.floor((game.stats.elapsed + 1e-8) / dropInterval) * dropInterval;
      if (!game.result && landedAt >= game.rushAt && previousElapsed + 1e-8 < landedAt &&
          (practice || landedAt < ROUND_TIME)) dropSupplies(landedAt);
    }

    function update(dt, inputs = {}) {
      if (!Number.isFinite(dt) || dt <= 0 || game.result || game.adventure?.draft) return;
      if (game.adventure?.clear) {
        // Show the last splash before the defeated sprites fade. Pause play
        // during both beats and bound catch-up so stalled frames cannot skip them.
        const elapsed = Math.min(dt,.08);
        if (game.blasts.length) ageBlasts(elapsed);
        else encounter.animateClear(elapsed);
        return;
      }
      // Substeps keep collision and one-shot bomb inputs consistent across
      // frame rates; the UI owns pausing when a tab is hidden.
      let left = dt, first = true;
      if (game.countdown > 0) {
        const opening = Math.min(left, game.countdown);
        game.countdown -= opening;
        if (game.countdown < 1e-8) game.countdown = 0;
        left -= opening;
        first = false;
      }
      while (left > 0.000001 && !game.result && !game.adventure?.draft && !game.adventure?.clear) {
        const step = Math.min(left, 1 / 30);
        tick(step, inputs, first);
        first = false;
        left -= step;
      }
    }
    return game;
  }

  function outcomeFor(game, playerId) {
    if (!game.result) return null;
    const player = game.players.find(p => p.id === playerId);
    if (!player) return null;
    if (playerId === 0 || game.mode === 'adventure') return game.result.outcome;
    if (game.result.winner === null) {
      return game.mode === 'battle' && !player.alive && game.players.some(p => p.alive) ? 'lose' : 'draw';
    }
    return player.team === game.result.winner ? 'win' : 'lose';
  }

  const api = { createGame, outcomeFor, availableBubbles, itemTypes: ITEM_TYPES, mapIds: adventureRules.mapIds,
    WIDTH: MAP_HALVES.sakura[0].length * 2 - 1, HEIGHT: MAP_HALVES.sakura.length, ROUND_TIME, FIRST_DROP,
    PLAYER_RADIUS: RADIUS, ECHO_WARNING_TIME, BASE_POWER, BASE_SPEED, SPEED_STEP };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.BubbleGame = api;
})(typeof window !== 'undefined' ? window : globalThis);
