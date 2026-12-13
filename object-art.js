// Illustrated props, pickups and directional water on the same 64px ground grid.
(() => {
  'use strict';
  const CELL = 128;
  const COLS = 4;

  const ready = window.BubbleAssets?.objects();
  const sheet = window.BubbleAssets?.sheet || (name => ({
    image: Object.assign(new Image(), {src:'assets/art/' + name + '.png'}),
  }));
  const summer=sheet('summer'), stickers=sheet('badges'), biomes = sheet('objects-biomes');
  const water = sheet('water'), shadows = sheet('objects-shadows');
  const powers = sheet('adventure-powers'), tide = sheet('tide-effects');
  const skills = sheet('biome-skills'), bossSkills = sheet('boss-skills');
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
      powers.image.addEventListener('load', () => drawPowerIcon(canvas,id), {once:true});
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
  const badges = {capacity:3, power:4, speed:5, shield:6, needle:7};
  // Hand-drawn cels have different amounts of transparent padding.
  const blocks = [
    [66,41,325,354],[453,42,343,355],[860,43,334,353],
    [52,441,349,339],[438,439,366,343],[850,465,356,316],
    [43,812,365,420],[432,812,370,423],[820,813,395,422],
  ];
  const biomeCells = [
    [22,30,284,306],[327,30,291,313],[631,21,300,320],[939,30,300,307],
    [27,349,289,297],[318,351,301,295],[623,347,309,301],[937,346,306,302],
    [11,649,304,299],[315,649,308,302],[626,650,296,298],[933,649,308,301],
    [15,954,289,286],[313,953,309,288],[625,955,300,286],[936,954,302,287],
  ];
  const icons = [
    [32,28,336,395],[394,72,403,355],[800,60,385,379],
    [17,457,382,397],[406,457,383,397],[798,457,387,397],
    [17,870,382,404],[406,870,383,404],[793,896,391,381],
  ];
  function illustration(ctx,atlas,source,x,y,w,h) {
    const smooth=ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled=true;
    ctx.drawImage(atlas.image,...source,Math.round(x),Math.round(y),Math.round(w),Math.round(h));
    ctx.imageSmoothingEnabled=smooth;
  }
  function drawBadge(ctx,id,x,y,size) {
    illustration(ctx,stickers,icons[id],x,y,size,size);
  }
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
    const left=x+size*(1-width)/2, top=y+size*(1-height);
    illustration(ctx, variant ? biomes : summer, variant ? biomeCells[id] : blocks[id],
      left, top, size * width, size * height);
  }

  // item() fills the supplied destination. The same source serves board and HUD.
  function item(ctx, type, x, y, size = 64, onGround = false, lift = 0) {
    if (type === 'heart') {
      // Leave a gap between the floating tip and the next row of scenery.
      const inset = onGround ? Math.round(size * .05) : 0;
      if (onGround) groundShadow(ctx, 7, x + size / 2, y + size - inset, size * .85, size * .26);
      window.HudArt.draw(ctx, 'heart', x + inset, y - lift, size - 2 * inset);
      return;
    }
    if (!Object.hasOwn(badges, type)) return;
    if (onGround) groundShadow(ctx, 6, x + size / 2, y + size, size * 1.06, size * .28);
    drawBadge(ctx,badges[type],x,y-lift,size);
  }

  function bubble(ctx, bomb, x, y, size = 64, time = 0, reducedMotion = false, lift = 0) {
    const hot = bomb.timer < .68;
    const beat = Math.floor(time * (hot ? 9 : 3)) % 4;
    const frame = hot ? 2 : bomb.timer < 1.25 ? 1 : 0;
    const stretch = reducedMotion ? 0 : [0,.035,0,-.035][beat];
    const width = (hot ? .98 : .90) * size * (1+stretch);
    const height = (hot ? 1.08 : 1.01) * size * (1-stretch);
    groundShadow(ctx, 7, x + size / 2, y + size - 1, size * .94, size * .32);
    if (bomb.echo) powerSprite(ctx, 6, x - size * .10, y + size * .50, size * 1.2, size * .66);
    if (bomb.roll) {
      ctx.save();
      ctx.translate(x + size/2, y + size*.62 - lift);
      if (bomb.motion) ctx.rotate(Math.atan2(bomb.motion.dy, bomb.motion.dx));
      powerSprite(ctx, 7, -size*.61, -size*.25, size*.46, size*.60);
      ctx.restore();
    }
    illustration(ctx,summer,blocks[6+frame],x+(size-width)/2,y+size-height-lift,width,height);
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

  window.BubbleObjects = {ready, prop, item, bubble, blast, shell, actorShadow, drawBadge, drawPowerIcon, clawPrint, tideTile, skillTile, wound};
})();
