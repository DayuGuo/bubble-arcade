/* Scene coordinates belong to the renderer; all collisions use game tile units. */
(() => {
  'use strict';
  const worlds = window.WorldArt, actors = window.ActorArt, objects = window.BubbleObjects;
  const ready = Promise.all([worlds.ready, actors.ready, objects.ready, window.HudArt.ready]);
  // Authored flower beds frame the lanes; all three materials use the same
  // breakable-cover rule. Ordinary crates occupy the remaining cover tiles.
  const springWhite = new Set(['5,1','8,2','8,4','11,5','1,6','4,7','8,8','5,9']);
  const springPink = new Set(['7,1','4,2','1,3','10,3','5,4','11,6','1,7','11,7','7,9']);
  function propFor(tile, x, y, map) {
    if (tile === '#') return 'stone';
    if (tile === 'X') return 'push';
    if (tile !== '+') return null;
    if (map === 'sakura') {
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

  function drawBoard(canvas, game, options = {}) {
    if (!game?.tiles?.length) return;
    const layout = worlds.layout(game);
    const { left, top, width, height, tileWidth: tw, tileHeight: th } = layout;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    worlds.drawBackground(ctx, game, layout);
    const time = options.reducedMotion ? 0 : options.time || 0;
    const X = x => Math.round(left + x * tw);
    const Y = y => Math.round(top + y * th);
    for (const item of game.items) {
      const bob = options.reducedMotion ? 0 : Math.round(Math.sin(time * 3 + item.x) * 1.4);
      const lift = dropLift(item, game.stats.elapsed, options.reducedMotion);
      objects.item(ctx, item.type, X(item.x + 0.5) - 23, Y(item.y + 0.5) - 26, 46, true, lift - bob);
    }
    const objectsByRow = [];
    for (let y = 1; y < game.height - 1; y++) {
      for (let x = 1; x < game.width - 1; x++) {
        const tile = game.tiles[y][x], name = propFor(tile, x, y, game.map);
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
      objectsByRow.push({ y: bomb.y + 0.5, draw: () =>
        objects.bubble(ctx, bomb, X(bomb.x + 0.5) - 28, Y(bomb.y + 0.92) - 56, 56, time, options.reducedMotion,
          dropLift(bomb, game.stats.elapsed, options.reducedMotion)) });
    }
    for (const p of game.players) {
      objectsByRow.push({ y: p.y, draw: () =>
        actor(ctx, p, X(p.x), Y(p.y + window.BubbleGame.PLAYER_RADIUS), time, options, game) });
    }
    // Paint each water cell within its exact logical footprint. Depth sorting
    // lets the feet on the next row occlude water, without crossing a blocker.
    for (const blast of game.blasts) {
      objectsByRow.push({ y: blast.y + 0.42, draw: () => {
        ctx.save();
        ctx.translate(X(blast.x), Y(blast.y));
        ctx.scale(tw / 64, th / 64);
        objects.blast(ctx, blast.edges ?? 0, blast.ttl, 0, 0, 64, time, options.reducedMotion,
          blast.x * 31 + blast.y * 17);
        ctx.restore();
        if (['crate','push'].includes(propFor(blast.broken, blast.x, blast.y, game.map))) {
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
  }

  function drawItemIcon(canvas, type) {
    canvas.width = canvas.height = 64;
    objects.item(canvas.getContext('2d'), type, 0, 0, 64);
  }

  function playerBlendOrigin(from, player, tiles) {
    // A trap or defeat pins the sprite to the authoritative impact point.
    if (!from || !player.alive || player.trapped || from.id !== player.id) return null;
    const dx = player.x - from.x, dy = player.y - from.y;
    const distance = Math.abs(dx) + Math.abs(dy);
    if (!distance || distance > 1) return null;

    // A delayed snapshot can skip a corner. Test the segment traced by the
    // feet against solid tiles expanded by the collision radius. Tangent
    // movement along a wall is legal.
    const radius = window.BubbleGame.PLAYER_RADIUS - 1e-7;
    const left = Math.floor(Math.min(from.x, player.x) - radius);
    const right = Math.floor(Math.max(from.x, player.x) + radius);
    const top = Math.floor(Math.min(from.y, player.y) - radius);
    const bottom = Math.floor(Math.max(from.y, player.y) + radius);
    for (let y = top; y <= bottom; y++) {
      for (let x = left; x <= right; x++) {
        if (tiles[y]?.[x] === '.') continue;
        // X and Y bounds already overlap. The remaining separating axis is
        // perpendicular to the segment; compare the tile's projected extent.
        const offset = Math.abs(dx * (y + 0.5 - from.y) - dy * (x + 0.5 - from.x));
        if (offset <= (0.5 + radius) * distance) return null;
      }
    }
    return {x:from.x, y:from.y};
  }
  window.BubbleArt = { ready, drawBoard, drawItemIcon, playerBlendOrigin, drawPortrait: actors.portrait, drawMapThumb: worlds.drawMapThumb };
})();
