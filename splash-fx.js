// Small comic accents. Their clock is the simulation, so they stop with the match.
(() => {
  'use strict';
  const ink = '#102849', sea = '#067abb', lemon = '#ffdc38', foam = '#fffef7';
  const glint = new Path2D('M0-10 Q1-2 8 0 Q1 1 0 10 Q-1 2-8 0 Q-1-2 0-10Z');
  const crown = new Path2D('M-11-7 L-19-16 L-7-11 L-4-25 L2-12 L13-19 L9-6 L23-3 L10 2 L17 16 L4 10 L0 22 L-6 8 L-19 12 L-11 2 L-24-3Z');
  const crest = new Path2D('M-17-2 Q-10-9-6-2 Q0-14 6-2 Q11-6 17 0 Q10-2 5 3 Q1-5-5 4 Q-11-2-17-2Z');
  const spray = new Path2D('M-13-3 C-23-5-18-13-13-3 M4-5 C0-16 11-16 4-5 M11 3 Q21-8 20-2 Q19 1 11 3');
  const warning = new Path2D('M-6 6 L-9-6 L-3-7Z M-2 7 L4-10 L10-6Z M3 9 L14 1 L16 6Z');
  const wakeFoam = new Path2D('M14 3 Q5 2 1-4 C-2-8-5-5-5-4 C-9-14-18-5-13-1 Q-19 0-13 3 Q-9 5 14 3Z');
  const wakeDrops = new Path2D('M-13-8 C-22-8-22-17-17-13Z M-18-3 C-27 2-27-7-23-6Z');
  const callout = new Path2D('M-8-15 H8 Q15-15 15-8 V8 Q15 15 8 15 H4 L0 20 L-4 15 H-8 Q-15 15-15 8 V-8 Q-15-15-8-15Z');

  function paint(ctx, path, color, outline, width = 2) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = width;
    ctx.strokeStyle = outline;
    ctx.stroke(path);
    ctx.fillStyle = color;
    ctx.fill(path);
  }

  // The four ends face away from their connected neighbour. Scale the ink
  // inside the impacted tile only, leaving trajectories and echo previews intact.
  const turns = {1:3, 2:0, 4:1, 8:2};
  function blast(ctx, cell, x, y, w, h) {
    const t = 1 - cell.ttl / .43;
    if (t < 0 || t >= .76 || cell.edges === 5 || cell.edges === 10) return;
    const end = turns[cell.edges];
    ctx.save();
    ctx.translate(x + w/2, y + h/2);
    ctx.scale(w/64, h/64);
    ctx.globalAlpha *= Math.min(1, (.76 - t) * 3);
    if (end != null) {
      ctx.rotate(end * Math.PI/2);
      ctx.translate(0, -4 - 16*t);
      paint(ctx, crest, foam, sea);
      paint(ctx, spray, '#9cfaff', sea, 2.5);
    } else {
      const scale = .48 + .55 * Math.sin(t * 4);
      ctx.scale(scale, scale);
      ctx.rotate(t * .44);
      paint(ctx, crown, foam, sea, 3);
      paint(ctx, glint, lemon, ink);
    }
    ctx.restore();
  }

  function fuse(ctx, bomb, x, y) {
    if (bomb.timer > .68) return;
    const scale = .8 + .16 * Math.cos(bomb.timer * 29);
    ctx.save();
    ctx.translate(x + 15, y - 24);
    ctx.scale(scale, scale);
    paint(ctx, warning, bomb.timer < .24 ? '#ff584f' : lemon, ink, 3);
    ctx.restore();
  }

  function wake(ctx, p, x, feet, time) {
    if (!p.moving || p.trapped || !p.alive) return;
    const stride = time * 5 + p.id * .4;
    const t = stride % 1;
    const side = p.dir === 'left' ? -1 : p.dir === 'right' ? 1 : (Math.floor(stride) % 2 ? -1 : 1);
    const fast = p.speed > window.BubbleGame.BASE_SPEED;
    const scale = (.52 + .23*t) * (fast ? 1.24 : 1);
    ctx.save();
    ctx.translate(x - side * (13 + t * 13), feet - (p.dir === 'down' ? 9 : 2) - 4*t);
    ctx.scale(side * scale, scale);
    ctx.globalAlpha *= Math.min(.92, 1.6 - t * 1.6);
    paint(ctx, wakeFoam, foam, sea);
    if (fast) paint(ctx, wakeDrops, '#78f4ff', sea);
    ctx.restore();
  }

  // One short-lived pop per human player. Never write display state to saves.
  const feedback = new WeakMap();
  function pickup(ctx, p, x, feet, game, options) {
    if (p.bot) return;
    if (options.reducedMotion || !p.alive) {
      feedback.delete(p);
      return;
    }
    const now = game.stats.elapsed;
    let previous = feedback.get(p);
    if (!previous || previous.items !== p.items || previous.map !== game.map) {
      let icon;
      if (previous && previous.map === game.map && p.items > previous.items) {
        icon = window.BubbleGame.itemTypes.find(type => p.pickups[type] > previous.pickups[type]);
        if (icon === 'needle' && game.adventure) icon = p.hp > previous.hp ? 'heart' : null;
        if (icon === 'capacity' && p.capacity === previous.capacity) icon = null;
      }
      previous = {map:game.map, items:p.items, pickups:{...p.pickups}, capacity:p.capacity,
        icon, start:icon !== undefined ? now : -1};
      feedback.set(p, previous);
    }
    previous.hp = p.hp;
    const t = (now - previous.start) / .54;
    if (t >= 1 || t < 0 || p.trapped || options.emotes?.[p.id]) return;
    ctx.save();
    ctx.translate(x, feet - 96 - 16*Math.sin(t * 1.7));
    ctx.globalAlpha *= Math.min(1, (1 - t) * 3);
    const reach = (previous.icon ? 20 : 2) + 15*t;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * reach, side * 5);
      paint(ctx, glint, side === 1 ? foam : lemon, ink, 2.5);
      ctx.restore();
    }
    if (previous.icon) {
      paint(ctx, callout, foam, ink, 4);
      window.BubbleObjects.item(ctx, previous.icon, -12, -12, 24);
    }
    ctx.restore();
  }

  window.SplashFx = {blast, fuse, wake, pickup};
})();
