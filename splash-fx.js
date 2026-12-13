// Small comic accents. Their clock is the simulation, so they stop with the match.
(() => {
  'use strict';
  const ink = '#102849', sea = '#067abb', lemon = '#ffdc38', foam = '#fffef7';
  const glint = new Path2D('M0-10 Q1-2 8 0 Q1 1 0 10 Q-1 2-8 0 Q-1-2 0-10Z');
  const crown = new Path2D('M-11-7 L-19-16 L-7-11 L-4-25 L2-12 L13-19 L9-6 L23-3 L10 2 L17 16 L4 10 L0 22 L-6 8 L-19 12 L-11 2 L-24-3Z');
  const crest = new Path2D('M-20 4C-39-11-22-23-13-11C-16-36 0-35 0-16C11-36 26-24 14-11C25-18 36-8 20 4Z');
  const spray = new Path2D('M-17 2C-30 0-26-13-17 2 M6-6C2-20 15-20 6-6 M14 5Q25-10 26 0Q25 5 14 5Z');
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

  // Each arm meets the neighbouring cell at exactly the same width, even
  // with a different ripple phase. Compose at 3x before fading so an echo
  // remains uniformly translucent where the current intersects itself.
  const streams = new Map();
  const turns = {1:3, 2:0, 4:1, 8:2};
  function stream(edges, phase) {
    const key = edges*3 + phase;
    if (streams.has(key)) return streams.get(key);
    const tile = document.createElement('canvas');
    tile.width = tile.height = 192;
    const ctx = tile.getContext('2d');
    ctx.setTransform(3,0,0,3,96,96);
    const peak = (phase - 1) * 2;
    const end = Object.hasOwn(turns,edges);
    for (const [r,color] of [[22,'#0469ae'],[20,'#20b3fc'],[16,'#61e7ff'],[11,foam],[6,'#c8f8ff']]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(0,0,r+2,0,Math.PI*2);
      ctx.fill();
      if (end) {
        ctx.save();
        ctx.rotate(turns[edges]*Math.PI/2);
        const size = (r+12)/34;
        ctx.scale(size, size);
        ctx.fill(crest);
        ctx.restore();
      }
      for (let arm = 1; arm <= 8; arm *= 2) {
        if (edges & arm) {
          ctx.beginPath();
          ctx.moveTo(0,-r);
          ctx.bezierCurveTo(13,-r-4-peak,20,-r+3,32,-r);
          ctx.lineTo(32,r);
          ctx.bezierCurveTo(18,r+4,12,r-3+peak,0,r);
          ctx.fill();
        }
        ctx.rotate(Math.PI/2);
      }
    }
    ctx.fillStyle = foam;
    const angle = end ? turns[edges] * Math.PI/2 : edges===10 ? Math.PI/2 : 0;
    ctx.rotate(angle);
    for (const sign of [1,-1]) {
      ctx.rotate(Math.PI);
      ctx.beginPath();
      ctx.ellipse(5+peak*sign,-15,7,1.7,-.08,0,2*Math.PI);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-10,-15+peak*.5,2.2,0,2*Math.PI);
      ctx.fill();
    }
    streams.set(key,tile);
    return tile;
  }

  function water(ctx, cell, x, y, w, h, time, opacity) {
    const {edges = 0, ttl = .15} = cell;
    const phase = ((cell.x|0) + 2*(cell.y|0) + Math.floor(time*9)) % 3;
    const tile = stream(edges,phase);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha *= opacity*Math.min(1,.42+ttl*4);
    ctx.drawImage(tile,x,y,w,h);
    ctx.restore();
  }

  const trail = new Path2D('M-39-4Q-30-15-17-15L-14-10Q-25-12-39-4M-44 6Q-35-4-19-6L-16-1Q-31 0-44 6M-37 13Q-30 5-18 3L-17 9Z');
  function roll(ctx,size) {
    ctx.scale(size/64,size/64);
    paint(ctx,trail,'#ffca37','#cf5329',1.8);
  }

  const globe = new Path2D('M50 10C81 10 98 30 98 54C98 79 79 98 50 98C21 98 2 79 2 54C2 29 21 10 50 10Z');
  const knot = new Path2D('M46 15Q35 4 42 2Q50 5 58 2Q65 4 54 15Z');
  const gleam = new Path2D('M13 43C8 39 22 18 32 23Q37 27 28 31C19 35 19 44 13 43ZM83 32Q77 20 72 26C70 31 77 36 80 36Q84 36 83 32ZM12 49C6 47 7 57 11 56Q15 56 12 49Z');
  const meniscus = new Path2D('M5 56Q20 87 54 86Q81 82 96 50C98 76 77 96 50 96C22 96 8 80 5 56Z');
  function shell(ctx,x,y,w,h) {
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(w/100,h/100);
    paint(ctx,globe,'#34d8ff26','#0876c9',4);
    ctx.strokeStyle = '#b6ffff';
    ctx.lineWidth = 1.5;
    ctx.stroke(globe);
    ctx.fillStyle = '#159bff50';
    ctx.fill(meniscus);
    paint(ctx,knot,'#51d8fb','#0571b3',2.5);
    ctx.fillStyle = '#fff';
    ctx.fill(gleam);
    ctx.restore();
  }

  // The four ends face away from their connected neighbour. Scale the ink
  // inside the impacted tile only, leaving trajectories and echo previews intact.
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
      ctx.translate(0, -6 - 9*t);
      paint(ctx, spray, foam, sea, 1.8);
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

  window.SplashFx = {water, blast, shell, roll, fuse, wake, pickup};
})();
