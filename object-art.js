// Painted garden objects and directional water. A sheet cell is 128 texture pixels;
// the game places the artwork on 64px logical tiles and HUDs of any size.
(() => {
  'use strict';
  const CELL = 128;
  const COLS = 4;

  function loadSheet(path) {
    const image = new Image();
    const ready = new Promise((resolve, reject) => {
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('无法加载像素图集 ' + path));
    });
    image.src = window.BubbleAssetURL?.(path) || path;
    return {image, ready};
  }

  const objects = loadSheet('assets/art/objects.png');
  const biomes = loadSheet('assets/art/objects-biomes.png');
  const water = loadSheet('assets/art/water.png');
  const shadows = loadSheet('assets/art/objects-shadows.png');
  const powers = loadSheet('assets/art/adventure-powers.png');
  const tide = loadSheet('assets/art/tide-effects.png');
  const skills = loadSheet('assets/art/biome-skills.png');
  const bossSkills = loadSheet('assets/art/boss-skills.png');
  const ready = Promise.all([objects, biomes, water, shadows, powers, tide, skills, bossSkills].map(sheet => sheet.ready));
  const powerIds = {lure:0, echo:1, roll:2};
  // Each warning has its impact sprite directly below it.
  const skillFrames = {
    pincer:[skills,0,0], feather:[skills,1,0], slime:[skills,2,0],
    sakuraBoss:[bossSkills,0,0], harborBoss:[bossSkills,1,0],
    gardenBoss:[bossSkills,2,0], marketBoss:[bossSkills,3,0],
    snowBoss:[bossSkills,0,2], ruinsBoss:[bossSkills,1,2],
    orchardBoss:[bossSkills,2,2], lavaBoss:[bossSkills,3,2],
  };
  const facingTurns = {right:0, down:1, left:2, up:3};

  function tideSprite(ctx, frame, x, y, w, h) {
    if (tide.image.naturalWidth) ctx.drawImage(tide.image, frame * 96, 0, 96, 96, x, y, w, h);
  }

  function tideTile(ctx, phase, x, y, w, h, countdown, reducedMotion, locked) {
    const active = phase === 'strike';
    const inset = active || locked ? 1 : 4;
    ctx.save();
    ctx.globalAlpha *= active || locked || reducedMotion ? 1 : .87 + .12 * Math.cos(countdown * 8);
    tideSprite(ctx, active ? 1 : 0, x + inset, y + inset, w - inset * 2, h - inset * 2);
    ctx.restore();
  }

  function skillTile(ctx, kind, phase, x, y, w, h, countdown, reducedMotion) {
    if (!Object.hasOwn(skillFrames, kind)) return;
    const [sheet,column,row] = skillFrames[kind];
    if (!sheet.image.naturalWidth) return;
    const warning = phase === 'warn';
    const scale = warning ? .89 : 1;
    const width = Math.round(w * scale);
    const height = Math.round(h * scale * (kind === 'slime' ? (warning ? .48 : .72) : 1));
    ctx.save();
    if (warning) ctx.globalAlpha *= reducedMotion ? .95 : .90 + .09 * Math.cos(countdown * 8);
    ctx.drawImage(sheet.image, column * 96, (row + (warning ? 0 : 1)) * 96, 96, 96,
      x + Math.round((w - width) / 2), y + Math.round((h - height) * .69), width, height);
    ctx.restore();
  }

  function wound(ctx, critical, x, y, size) {
    tideSprite(ctx, critical ? 3 : 2, x, y, size, size);
  }

  // This atlas uses 64px frames, independent of the older 128px object sheets.
  function powerSprite(ctx, id, x, y, w, h) {
    if (!powers.image.naturalWidth) return;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(powers.image, (id % 4) * 64, Math.floor(id / 4) * 64, 64, 64,
      Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  function drawPowerIcon(canvas, id) {
    if (!canvas || !Object.hasOwn(powerIds, id)) return;
    if (!powers.image.naturalWidth) {
      powers.ready.then(() => drawPowerIcon(canvas,id)).catch(() => {});
      return;
    }
    const ctx = canvas.getContext('2d'), size = Math.min(canvas.width, canvas.height);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    powerSprite(ctx, powerIds[id], (canvas.width-size)/2, (canvas.height-size)/2, size, size);
  }

  function clawPrint(ctx, dir, x, y, w, h, countdown, reducedMotion) {
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.rotate(facingTurns[dir] * Math.PI / 2);
    ctx.globalAlpha *= reducedMotion ? .95 : .78 + .18 * Math.cos(countdown * 10);
    powerSprite(ctx, 4, -w * .31, -h * .40, w * .62, h * .80);
    ctx.restore();
  }

  function region(ctx, sheet, index, sx, sy, sw, sh, dx, dy, dw, dh) {
    if (!sheet.image.naturalWidth) return;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sheet.image, index % COLS * CELL + sx, Math.floor(index / COLS) * CELL + sy,
      sw, sh, Math.round(dx), Math.round(dy), Math.round(dw), Math.round(dh));
  }

  function sprite(ctx, sheet, index, x, y, w, h) {
    region(ctx, sheet, index, 0, 0, CELL, CELL, x, y, w, h);
  }

  // Width and height are relative to one ground tile, aligned by the footprint.
  const props = {
    stone: [0, .99, 1.11], crate: [1, .98, 1.08], push: [2, .98, 1.08],
    bushWhite: [3, 1, 1.06], bushPink: [4, .99, 1.08], chips: [5, .78, .72],
  };
  const badges = {capacity: 6, power: 7, speed: 8, shield: 10, needle: 11};
  // Each environment has one immovable landmark and one destructible prop.
  // Their breadth and height preserve the painted silhouettes at the same zoom.
  const biomeProps = {
    harbor:  [[0, .94, 1.01], [1, .91, 1.03]],      // Mooring and rope barrel
    garden:  [[2, .99, 1.05], [3, .99, .91]],       // Fountain and mint hedge
    market:  [[4, .77, 1.08], [5, .99, .92]],       // Market pillar and fruit basket
    reef:    [[6, .99, .94],  [7, .99, .93]],       // Reef rock and coral
    snow:    [[8, .99, 1.01], [9, .98, .98]],       // Snow cairn and fir
    ruins:   [[10, .93, 1.08], [11, .98, 1.02]],    // Broken column and amphora
    orchard: [[12, .99, 1.00], [13, .99, .93]],     // Cider mill and peach shrub
    lava:    [[14, .99, .94], [15, .96, .94]],      // Volcanic rock and ember basket
  };

  // Contact and cast shadows are mattes from the actual painted silhouettes,
  // compressed into the ground plane and cast toward the lower right.
  function groundShadow(ctx, id, feetX, feetY, width, depth) {
    sprite(ctx, shadows, id, feetX - width * .44, feetY - depth * .69, width, depth);
  }

  function actorShadow(ctx, id, feetX, feetY, width = 61) {
    if (id >= 0 && id < 4) groundShadow(ctx, 8 + id, feetX, feetY, width, width * .30);
  }

  function prop(ctx, name, x, y, size = 64, map = 'sakura') {
    const variants = biomeProps[map];
    const variant = name === 'stone' ? variants?.[0] :
      name === 'bushWhite' || name === 'bushPink' ? variants?.[1] : null;
    const data = variant || props[name];
    if (!data) return;
    const [id, width, height] = data;
    groundShadow(ctx, variant ? 12 + id : id, x + size / 2, y + size, size * (width + .13), size * .36);
    sprite(ctx, variant ? biomes : objects, id, x + size * (1 - width) / 2, y + size * (1 - height),
      size * width, size * height);
  }

  // item() fills the supplied destination. The same source serves board and HUD.
  function item(ctx, type, x, y, size = 64, onGround = false, lift = 0) {
    if (!Object.hasOwn(badges, type)) return;
    if (onGround) groundShadow(ctx, 6, x + size / 2, y + size, size * 1.06, size * .28);
    sprite(ctx, objects, badges[type], x, y - lift, size, size);
  }

  function bubble(ctx, bomb, x, y, size = 64, time = 0, reducedMotion = false, lift = 0) {
    const hot = bomb.timer < .68;
    const beat = Math.floor(time * (hot ? 9 : 3)) % 4;
    const frame = reducedMotion ? (hot ? 2 : 0) :
      hot ? [2, 0, 2, 1][beat] : [0, 0, 1, 0][beat];
    const width = [0.92, 0.96, 0.98][frame] * size;
    const height = [1.01, .87, 1.07][frame] * size;
    groundShadow(ctx, 7, x + size / 2, y + size - 1, size * .94, size * .32);
    if (bomb.echo) powerSprite(ctx, 6, x - size * .10, y + size * .50, size * 1.2, size * .66);
    if (bomb.roll) {
      ctx.save();
      ctx.translate(x + size/2, y + size*.62 - lift);
      if (bomb.motion) ctx.rotate(Math.atan2(bomb.motion.dy, bomb.motion.dx));
      powerSprite(ctx, 7, -size*.61, -size*.25, size*.46, size*.60);
      ctx.restore();
    }
    sprite(ctx, water, frame, x + (size - width) / 2, y + size - height - lift, width, height);
    if (bomb.lure) {
      const sway = reducedMotion ? 0 : Math.sin(time * 5) * .15;
      ctx.save();
      ctx.translate(x + size * .51, y + size - height * .48 - lift);
      ctx.rotate(sway);
      powerSprite(ctx, 3, -width * .21, -height * .21, width * .42, height * .42);
      ctx.restore();
    }
  }

  function shell(ctx, x, y, width, height = width) {
    sprite(ctx, water, 3, x, y, width, height);
  }

  // Each running-water tile is sliced from a single painted whitewater burst.
  // The eight body/tip slices share an edge profile, so different wave crests
  // can meet without an outlining seam. Junctions preserve the rule engine's
  // actual east/south/west/north masks (1/2/4/8) even against a wall.
  const junctions = {0:12, 3:13, 6:14, 7:15, 9:16, 11:17, 12:18, 13:19, 14:20, 15:21};
  const ends = {4:0, 8:1, 1:2, 2:3};

  function blast(ctx, cell, x, y, w, h, time, opacity = 1) {
    const {edges = 0, ttl = .15} = cell;
    const size = 64;
    const half = size / 2;
    const strength = Math.min(1, Math.max(0, ttl) / .15);
    const thickness = Math.round(size * (.85 + .15 * strength));
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.scale(w / size, h / size);
    ctx.globalAlpha *= opacity * (.66 + .34 * strength);

    if (Object.hasOwn(ends, edges)) {
      const quarter = ends[edges];
      ctx.rotate(quarter * Math.PI / 2);
      sprite(ctx, water, 5 + quarter * 2, -half, -thickness / 2, size, thickness);
    } else if (edges === 5 || edges === 10) {
      const brush = (cell.x * 31 + cell.y * 17 + Math.floor(time * 5)) & 3;
      if (edges === 10) ctx.rotate(Math.PI / 2);
      sprite(ctx, water, 4 + brush * 2, -half, -thickness / 2, size, thickness);
    } else {
      sprite(ctx, water, junctions[edges] ?? junctions[0], -half, -half, size, size);
    }
    ctx.restore();
  }

  window.BubbleObjects = {ready, prop, item, bubble, blast, shell, actorShadow, drawPowerIcon, clawPrint, tideTile, skillTile, wound};
})();
