/* Scene coordinates belong to the renderer; all collisions use game tile units. */
(() => {
  'use strict';
  const worlds = window.WorldArt, actors = window.ActorArt, objects = window.BubbleObjects;
  const fx = window.SplashFx;
  const ready = Promise.all([worlds.ready, actors.ready, objects.ready, window.HudArt.ready]);
  // Authored flower beds frame the lanes; all three materials use the same
  // breakable-cover rule. Ordinary crates occupy the remaining cover tiles.
  const springWhite = new Set(['5,1','8,2','8,4','11,5','1,6','4,7','8,8','5,9']);
  const springPink = new Set(['7,1','4,2','1,3','10,3','5,4','11,6','1,7','11,7','7,9']);
  function propFor(tile, x, y, map, adventure) {
    if (tile === '#') return 'stone';
    if (tile === 'X') return 'push';
    if (tile !== '+') return null;
    if (map === 'sakura' && !adventure) {
      const key = x + ',' + y;
      return springWhite.has(key) ? 'bushWhite' : springPink.has(key) ? 'bushPink' : 'crate';
    }
    const kinds = ['crate', 'bushPink', 'bushWhite', 'crate', 'bushPink'];
    return kinds[(x * 7 + y * 11 + x * y) % kinds.length];
  }

  function actor(ctx, p, x, feet, time, options, game) {
    if (!p.alive && !(p.action === 'defeat' && p.actionTime > 0)) return;
    const motion = !options.reducedMotion;
    let pose = p.actionTime > 0 ? p.action : 'idle';
    if (p.trapped) pose = 'trapped';
    if (p.alive && game.result?.winner === p.team) pose = 'victory';
    const stride = motion && p.moving && !p.trapped ? 1 + Math.floor(time * 9) % 4 : 0;
    const direction = p.trapped || pose === 'victory' || pose === 'defeat' ? 'down' : p.dir;
    if (motion && pose === 'idle' && Math.floor((time + p.id * 0.43) * 7) % 31 === 0) pose = 'blink';
    ctx.save();
    if (!p.alive) ctx.globalAlpha = Math.min(1, p.actionTime * 3);
    else if (motion && p.immune && !p.trapped) ctx.globalAlpha = Math.floor(time * 7) % 2 ? 0.73 : 1;
    objects.actorShadow(ctx, p.id, x, feet, 61);
    if (motion) fx?.wake(ctx, p, x, feet, time);
    actors.draw(ctx, p.id, direction, stride, pose, x - 36, feet - 91, 72, 92);
    ctx.restore();
    if (p.trapped || p.shield > 0) {
      ctx.save();
      ctx.globalAlpha = p.trapped ? 0.94 : 0.60;
      objects.shell(ctx, x - 39, feet - 93, 78, 95);
      ctx.restore();
    }
    const emote = options.emotes?.[p.id];
    if (emote) window.HudArt.draw(ctx, emote, x + 16, feet - 95, 29);
  }

  function dropLift(entity, elapsed, reducedMotion) {
    if (reducedMotion || entity.landedAt == null) return 0;
    const t = Math.max(0, elapsed - entity.landedAt) / .36;
    if (t >= 1) return 0;
    return Math.round(19 * (1 - t * t));
  }

  function bossHealth(ctx, boss, center, feet) {
    const dragon = boss.kind === 'leviathan';
    const width = dragon ? 72 : boss.summoned ? 32 : 50, height = 5;
    const x = Math.round(center - width / 2), y = feet - (dragon ? 125 : boss.summoned ? 80 : 99);
    const health = Math.max(0, Math.min(1, boss.hp / boss.maxHp));
    const fill = Math.round(width * health);
    ctx.fillStyle = '#302838';
    ctx.fillRect(x - 2, y - 1, width + 4, height + 2);
    ctx.fillRect(x - 1, y - 2, width + 2, height + 4);
    ctx.fillStyle = '#695262';
    ctx.fillRect(x, y, width, height);
    ctx.fillStyle = health <= 1/3 ? '#e5485e' : '#e97367';
    ctx.fillRect(x, y, fill, height);
    ctx.fillStyle = '#ffd7ab';
    ctx.fillRect(x, y, fill, 1);
    ctx.fillStyle = '#493440';
    for (let hp = 1; hp < boss.maxHp; hp++) {
      ctx.fillRect(x + Math.round(width * hp / boss.maxHp), y + 1, 1, height - 1);
    }
  }

  function monsterShadowWidth(monster) {
    return monster.kind === 'leviathan' ? 104 : monster.summoned ? 66 : monster.maxHp > 1 ? 83 : 48;
  }

  // Checkpoints share one pickup ID. Show its immediate healing effect in adventure.
  function itemSprite(type, mode) {
    return type === 'needle' && mode === 'adventure' ? 'heart' : type;
  }

  function drawBoard(canvas, game, options = {}) {
    if (!game?.tiles?.length) return;
    const layout = worlds.layout(game);
    const { left, top, tileWidth: tw, tileHeight: th } = layout;
    const view = game.mode === 'adventure' ? worlds.adventureView(game, layout) : null;
    const {width, height} = view || layout;
    // Keep collision and camera units independent of the display resolution.
    const fit = Math.min(window.innerWidth/width, window.innerHeight/height);
    const density = Math.min(2, Math.max(1, Math.ceil(fit*(window.devicePixelRatio || 1)*2)/2 || 1));
    const pixelsX = Math.round(width*density), pixelsY = Math.round(height*density);
    if (canvas.width !== pixelsX || canvas.height !== pixelsY) {
      canvas.width = pixelsX;
      canvas.height = pixelsY;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(density,0,0,density,0,0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'medium';
    if (view) {
      ctx.save();
      ctx.scale(view.scale, view.scale);
      ctx.translate(-view.x, -view.y);
    }
    worlds.drawBackground(ctx, game, layout, density);
    const time = options.reducedMotion ? 0 : options.time || 0;
    const X = x => Math.round(left + x * tw);
    const Y = y => Math.round(top + y * th);
    for (const item of game.items) {
      const bob = options.reducedMotion ? 0 : Math.round(Math.sin(time * 3 + item.x) * 1.4);
      const lift = dropLift(item, game.stats.elapsed, options.reducedMotion);
      objects.item(ctx, itemSprite(item.type, game.mode), X(item.x + 0.5) - 23, Y(item.y + 0.5) - 26, 46, true, lift - bob);
    }
    // A pickup can share the exact tile the hermit will charge or an echo
    // will hit. Keep its warning visible above the opaque badge.
    if (game.echoes?.length) {
      // Crossing echoes share one translucent silhouette. A live splash takes precedence.
      const afterimages = new Map();
      for (const echo of game.echoes) {
        if (echo.delay > window.BubbleGame.ECHO_WARNING_TIME) continue;
        for (const cell of echo.cells) {
          const key = cell.y * game.width + cell.x;
          const other = afterimages.get(key);
          afterimages.set(key, other ? {...cell, edges: other.edges | cell.edges} : cell);
        }
      }
      for (const cell of game.blasts) afterimages.delete(cell.y * game.width + cell.x);
      const opacity = game.map === 'snow' ? .48 : .32;
      for (const cell of afterimages.values()) {
        objects.blast(ctx, cell, X(cell.x), Y(cell.y), tw, th, 0, opacity);
      }
    }
    const objectsByRow = [], lockedTiles = [];
    // Put the cast at foot level so players standing on the locked tile can see it.
    function queueSkill(kind, phase, cells, countdown) {
      for (const cell of cells) {
        objectsByRow.push({ y: cell.y + 1, draw: () =>
          objects.skillTile(ctx, kind, phase, X(cell.x), Y(cell.y), tw, th, countdown, options.reducedMotion) });
      }
    }
    const skill = game.adventure?.skill;
    if (skill) queueSkill(skill.kind, skill.phase, skill.tiles, skill.time);
    for (const m of game.monsters || []) {
      if (m.attackTiles && (m.phase === 'warn' || m.phase === 'strike')) {
        if (m.kind === 'leviathan' && m.attack !== 'frostPincer') {
          for (const cell of m.attackTiles) {
            const locked = m.anchors?.some(a => a.x === cell.x && a.y === cell.y);
            const mark = () => objects.tideTile(ctx, m.phase, X(cell.x), Y(cell.y), tw, th,
              m.phaseTime, options.reducedMotion, locked);
            if (locked) lockedTiles.push(mark);
            else mark();
          }
        } else {
          const kind = m.attack === 'frostPincer' ? (m.secondPulse ? 'pincer' : 'feather') : m.kind;
          queueSkill(kind, m.phase, m.attackTiles, m.phaseTime);
        }
        continue;
      }
      if (m.kind !== 'hermit' || (m.phase !== 'warn' && m.phase !== 'charge')) continue;
      for (const cell of m.trail) {
        const dx = cell.x + .5 - m.x, dy = cell.y + .5 - m.y;
        const ahead = m.dir === 'right' ? dx : m.dir === 'left' ? -dx : m.dir === 'up' ? -dy : dy;
        const start = m.phase === 'warn' && cell.x === Math.floor(m.x) && cell.y === Math.floor(m.y);
        if (!start && ahead <= 0) continue;
        const draw = () => objects.clawPrint(ctx, m.dir, X(cell.x), Y(cell.y), tw, th, m.phaseTime, options.reducedMotion);
        if (start) objectsByRow.push({y:cell.y+1,draw});
        else draw();
      }
    }
    const firstX = view ? Math.max(1, Math.floor((view.x - left) / tw) - 1) : 1;
    const firstY = view ? Math.max(1, Math.floor((view.y - top) / th) - 1) : 1;
    const endX = view ? Math.min(game.width - 1, Math.ceil((view.x + width / view.scale - left) / tw) + 1) : game.width - 1;
    const endY = view ? Math.min(game.height - 1, Math.ceil((view.y + height / view.scale - top) / th) + 1) : game.height - 1;
    for (let y = firstY; y < endY; y++) {
      for (let x = firstX; x < endX; x++) {
        const tile = game.tiles[y][x], name = propFor(tile, x, y, game.map, view);
        if (!name) continue;
        const push = tile === 'X' && game.pushes?.find(p => p.x === x && p.y === y && p.ttl > 0);
        const fraction = push ? Math.min(1, push.ttl / push.duration) : 0;
        const px = push ? x + (push.fromX - x) * fraction : x;
        const py = push ? y + (push.fromY - y) * fraction : y;
        // Compare ground centers, including while a crate slides. Sorting by
        // the crate's front lip hides a player's face even beside the crate.
        objectsByRow.push({ y: py + 0.5, draw: () =>
          objects.prop(ctx, name, X(px + 0.5) - 28, Y(py + 1) - 58, 56, game.map) });
      }
    }
    for (const bomb of game.bombs) {
      const motion = bomb.motion;
      const fraction = motion ? Math.min(1, Math.max(0, motion.remaining / motion.duration)) : 0;
      const x = motion ? motion.toX + (motion.fromX - motion.toX) * fraction : bomb.x;
      const y = motion ? motion.toY + (motion.fromY - motion.toY) * fraction : bomb.y;
      objectsByRow.push({ y: y + 0.5, draw: () => {
        const cx = X(x + 0.5), cy = Y(y + 0.92) - 28;
        objects.bubble(ctx, bomb, cx - 28, cy - 28, 56, time, options.reducedMotion,
          dropLift(bomb, game.stats.elapsed, options.reducedMotion));
        if (!options.reducedMotion) fx?.fuse(ctx, bomb, cx, cy);
      } });
    }
    const dragon = game.monsters?.find(m => m.kind === 'leviathan');
    for (const p of game.players) {
      // Its tall sprite can cover a whole player one row behind it.
      const overlaps = dragon && Math.abs(dragon.x - p.x) < .9 && p.y <= dragon.y && dragon.y - p.y < 1.2;
      objectsByRow.push({ y: overlaps ? dragon.y + .001 : p.y, draw: () =>
        actor(ctx, p, X(p.x), Y(p.y + window.BubbleGame.PLAYER_RADIUS), time, options, game) });
    }
    const healthBars = [];
    for (const monster of game.monsters || []) {
      let groundX = monster.x, groundY = monster.y, lift = 0;
      if (monster.kind === 'sakuraBoss' && monster.phase === 'warn' && monster.landing &&
          monster.phaseTime < .35 && !options.reducedMotion) {
        const progress = 1 - monster.phaseTime / .35;
        groundX += (monster.landing.x + .5 - groundX) * progress;
        groundY += (monster.landing.y + .5 - groundY) * progress;
        lift = Math.round(30 * Math.sin(Math.PI * progress));
      }
      const x = X(groundX), feet = Y(groundY + window.BubbleGame.PLAYER_RADIUS);
      objectsByRow.push({ y: groundY, draw: () => {
        objects.actorShadow(ctx, 0, x, feet, monsterShadowWidth(monster));
        actors.drawMonster(ctx, monster, x, feet - lift, time, options.reducedMotion);
      } });
      if (monster.maxHp > 1 || monster.summoned) healthBars.push({monster,x,feet:feet-lift});
    }
    const clear = game.adventure?.clear;
    if (clear) {
      const opacity = clear.defeatLeft / window.BubbleAdventure.clearDefeatTime;
      const lift = options.reducedMotion ? 0 : Math.round(14 * Math.sin(Math.PI * (1 - opacity)));
      for (const monster of clear.monsters) {
        const x = X(monster.x), feet = Y(monster.y + window.BubbleGame.PLAYER_RADIUS);
        objectsByRow.push({ y: monster.y, draw: () => {
          ctx.save();
          ctx.globalAlpha *= opacity;
          objects.actorShadow(ctx, 0, x, feet, monsterShadowWidth(monster));
          actors.drawMonster(ctx, monster, x, feet - lift, time, options.reducedMotion);
          ctx.restore();
        } });
      }
    }
    // Paint each water cell within its exact logical footprint. Depth sorting
    // lets the feet on the next row occlude water, without crossing a blocker.
    for (const blast of game.blasts) {
      objectsByRow.push({ y: blast.y + 0.42, draw: () => {
        objects.blast(ctx, blast, X(blast.x), Y(blast.y), tw, th, time);
        if (!options.reducedMotion) fx?.blast(ctx, blast, X(blast.x), Y(blast.y), tw, th);
        if (['crate','push'].includes(propFor(blast.broken, blast.x, blast.y, game.map, view))) {
          ctx.save();
          ctx.globalAlpha = Math.min(1, blast.ttl * 6);
          const lift = options.reducedMotion ? 0 : Math.sin(Math.PI * blast.ttl / 0.43) * 9;
          objects.prop(ctx, 'chips', X(blast.x + 0.5) - 24, Y(blast.y + 1) - 46 - lift, 48);
          ctx.restore();
        }
      } });
    }
    objectsByRow.sort((a,b) => a.y - b.y);
    for (const layer of objectsByRow) layer.draw();
    for (const p of game.players) {
      fx?.pickup(ctx, p, X(p.x), Y(p.y + window.BubbleGame.PLAYER_RADIUS), game, options);
    }
    // The center of a targeted attack must survive both character and splash occlusion.
    for (const draw of lockedTiles) draw();
    // The gauge remains legible when a tile of cover stands in front of the boss.
    for (const {monster,x,feet} of healthBars) bossHealth(ctx, monster, x, feet);
    if (view) ctx.restore();
  }

  function drawItemIcon(canvas, type, mode) {
    canvas.width = canvas.height = 96;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    objects.item(ctx, itemSprite(type, mode), 0, 0, 96);
  }

  window.BubbleArt = {
    ready, drawBoard, drawItemIcon, drawPortrait: actors.portrait, drawMapThumb: worlds.drawMapThumb,
  };
})();
