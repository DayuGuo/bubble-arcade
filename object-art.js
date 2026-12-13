// Illustrated props, pickups and directional water on the same 64px ground grid.
(() => {
  'use strict';
  const ready = window.BubbleAssets.objects();
  const {sheet} = window.BubbleAssets;
  const summer=sheet('summer'), stickers=sheet('badges'), biomes = sheet('objects-biomes');
  const skills = sheet('boss-skills');
  const skillFrames = {
    sakuraBoss:0, harborBoss:1, gardenBoss:2, marketBoss:3,
    snowBoss:4, ruinsBoss:5, orchardBoss:6, lavaBoss:7,
    pincer:8, feather:9, slime:10, tide:11,
    lure:12, echo:13, roll:14, trophy:15,
  };
  const facingTurns = {right:0, down:1, left:2, up:3};

  // The source dimensions are not necessarily divisible by four. Use shared
  // boundaries so the edge of one cel doesn't creep into another at 2x.
  function effect(ctx, kind, x, y, size) {
    const {image} = skills;
    const index = skillFrames[kind];
    const side = image.naturalWidth / 4;
    const u = index % 4, v = Math.floor(index / 4);
    const sx = Math.round(u * side), sy = Math.round(v * side);
    illustration(ctx, skills, [sx,sy,Math.round((u+1)*side)-sx,Math.round((v+1)*side)-sy],
      x-size/2, y-size/2, size, size);
  }

  // A warning carries a small emblem. Leave the locked reticle clear so
  // players can still see their feet when the tide is aimed at their tile.
  function skillTile(ctx, kind, phase, x, y, w, h, countdown, reducedMotion, locked = false) {
    if (!skills.image.naturalWidth || !Object.hasOwn(skillFrames, kind)) return;
    const warning = phase === 'warn', tide = kind === 'tide';
    const cx = x+w/2, cy = y+h/2;
    const size = Math.min(w,h);
    ctx.save();
    if (warning) {
      if (!reducedMotion && !locked) ctx.globalAlpha *= .87 + .12*Math.cos(countdown*10);
      const rx = w * (locked ? .455 : .42), ry = h * (locked ? .435 : .39);
      const accent = tide ? '#962ab9' : '#db3c45';
      ctx.beginPath();
      ctx.ellipse(cx,cy,rx,ry,0,0,2*Math.PI);
      ctx.fillStyle = tide ? '#bc52ff44' : '#ff584d4d';
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#ffffed';
      ctx.stroke();
      ctx.lineWidth = 3;
      ctx.strokeStyle = accent;
      ctx.stroke();
      if (locked) {
        ctx.beginPath();
        ctx.moveTo(cx-rx,cy); ctx.lineTo(cx-rx+6,cy);
        ctx.moveTo(cx+rx,cy); ctx.lineTo(cx+rx-6,cy);
        ctx.moveTo(cx,cy-ry); ctx.lineTo(cx,cy-ry+6);
        ctx.moveTo(cx,cy+ry); ctx.lineTo(cx,cy+ry-6);
        ctx.stroke();
      }
    }
    if (!warning || !locked) effect(ctx,kind,cx,cy,warning ? size*.51 : size);
    ctx.restore();
  }

  function tideTile(ctx, phase, x, y, w, h, countdown, reducedMotion, locked) {
    skillTile(ctx,'tide',phase,x,y,w,h,countdown,reducedMotion,locked);
  }

  function wound(ctx, critical, x, y, size) {
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(size/24,size/24);
    ctx.beginPath();
    ctx.moveTo(2,17); ctx.quadraticCurveTo(8,6,21,3);
    ctx.quadraticCurveTo(15,10,2,17);
    if (critical) {
      ctx.moveTo(7,22); ctx.quadraticCurveTo(13,12,23,9);
      ctx.quadraticCurveTo(20,15,7,22);
    }
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#7a203b'; ctx.stroke();
    ctx.fillStyle = critical ? '#ff453e' : '#ff8d85'; ctx.fill();
    ctx.restore();
  }

  function drawPowerIcon(canvas, id) {
    if (!canvas || !Object.hasOwn(skillFrames, id)) return;
    if (!skills.image.naturalWidth) {
      skills.image.addEventListener('load', () => drawPowerIcon(canvas,id), {once:true});
      return;
    }
    canvas.width = canvas.height = 144;
    effect(canvas.getContext('2d'), id, 72, 72, 144);
  }

  function clawPrint(ctx, dir, x, y, w, h, countdown, reducedMotion) {
    ctx.save();
    ctx.translate(x+w/2,y+h/2);
    ctx.rotate(facingTurns[dir]*Math.PI/2);
    ctx.globalAlpha *= reducedMotion ? .95 : .83 + .16*Math.cos(countdown*10);
    effect(ctx,'pincer',-6,0,37);
    ctx.beginPath();
    ctx.moveTo(14,-10);ctx.lineTo(23,0);ctx.lineTo(14,10);
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.lineWidth = 8; ctx.strokeStyle = '#fffde2'; ctx.stroke();
    ctx.lineWidth = 5; ctx.strokeStyle = '#dd3e35'; ctx.stroke();
    ctx.restore();
  }

  // Width and height are relative to one ground tile, aligned by the footprint.
  const props = {
    stone: [0, .99, 1.11], crate: [1, .98, 1.08], push: [2, .98, 1.08],
    bushWhite: [3, 1, 1.06], bushPink: [4, .99, 1.08], chips: [5, .78, .72],
  };
  const badges = {capacity:3, power:4, speed:5, shield:6, needle:7};
  // Hand-drawn cels have different amounts of transparent padding.
  const blocks = [
    [53,62,332,339],[459,57,335,338],[863,58,337,339],
    [35,441,366,360],[433,446,386,368],[851,466,360,333],
    [42,836,353,400],[441,836,358,401],[846,836,364,402],
  ];
  const biomeCells = [
    [49,54,248,259],[353,40,239,282],[642,35,277,282],[956,54,264,257],
    [61,330,224,298],[332,366,279,252],[632,370,288,247],[945,351,288,266],
    [33,672,277,239],[337,637,266,283],[649,640,243,277],[945,641,277,280],
    [29,950,284,280],[327,960,292,270],[627,978,302,247],[957,937,262,293],
  ];
  const icons = [
    [23,81,351,307],[422,54,395,306],[865,31,366,378],
    [22,436,369,377],[437,436,373,377],[854,436,376,378],
    [18,851,377,382],[432,850,379,383],[852,896,381,329],
  ];
  function illustration(ctx,atlas,source,x,y,w,h) {
    const smooth=ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled=true;
    ctx.drawImage(atlas.image,...source,Math.round(x),Math.round(y),Math.round(w),Math.round(h));
    ctx.imageSmoothingEnabled=smooth;
  }
  function drawBadge(ctx,id,x,y,size) {
    const frame=icons[id], scale=size/Math.max(frame[2],frame[3]);
    const w=frame[2]*scale, h=frame[3]*scale;
    illustration(ctx,stickers,frame,x+(size-w)/2,y+(size-h)/2,w,h);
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

  // Ground contact is defined in board units and stays aligned in every
  // camera scale. Rigid props have a squat footprint, actors a softer oval.
  function groundShadow(ctx, round, x, y, width, depth) {
    ctx.save();
    ctx.fillStyle = '#12365038';
    ctx.beginPath();
    if (round) {
      ctx.ellipse(x+width*.025,y-depth*.11,width*.43,depth*.42,0,0,Math.PI*2);
    } else {
      ctx.roundRect(x-width*.405,y-depth*.59,width*.875,depth*.8,depth*.37);
    }
    ctx.fill();
    ctx.restore();
  }

  function actorShadow(ctx, id, feetX, feetY, width = 61) {
    if (id >= 0 && id < 4) groundShadow(ctx, true, feetX, feetY, width, width * .30);
  }

  function prop(ctx, name, x, y, size = 64, map = 'sakura') {
    const variants = biomeProps[map];
    const variant = name === 'stone' ? variants?.[0] :
      name === 'bushWhite' || name === 'bushPink' ? variants?.[1] : null;
    const data = variant || props[name];
    if (!data) return;
    const [id, width, height] = data;
    groundShadow(ctx, variant || name.startsWith('bush'), x + size / 2, y + size, size * (width + .13), size * .32);
    const left=x+size*(1-width)/2, top=y+size*(1-height);
    illustration(ctx, variant ? biomes : summer, variant ? biomeCells[id] : blocks[id],
      left, top, size * width, size * height);
  }

  // item() fills the supplied destination. The same source serves board and HUD.
  function item(ctx, type, x, y, size = 64, onGround = false, lift = 0) {
    if (type === 'heart') {
      // Leave a gap between the floating tip and the next row of scenery.
      const inset = onGround ? Math.round(size * .05) : 0;
      if (onGround) groundShadow(ctx, true, x + size / 2, y + size - inset, size * .85, size * .26);
      window.HudArt.draw(ctx, 'heart', x + inset, y - lift, size - 2 * inset);
      return;
    }
    if (!Object.hasOwn(badges, type)) return;
    if (onGround) groundShadow(ctx, false, x + size / 2, y + size, size * 1.06, size * .28);
    drawBadge(ctx,badges[type],x,y-lift,size);
  }

  function bubble(ctx, bomb, x, y, size = 64, time = 0, reducedMotion = false, lift = 0) {
    const hot = bomb.timer < .68;
    const beat = Math.floor(time * (hot ? 9 : 3)) % 4;
    const frame = hot ? 2 : bomb.timer < 1.25 ? 1 : 0;
    const stretch = reducedMotion ? 0 : [0,.035,0,-.035][beat];
    const width = (hot ? .98 : .90) * size * (1+stretch);
    const height = (hot ? 1.08 : 1.01) * size * (1-stretch);
    groundShadow(ctx, true, x + size / 2, y + size - 1, size * .94, size * .32);
    if (bomb.echo) {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(x+size/2, y+size*.88, size*.54, size*.15, 0, 0, Math.PI*2);
      ctx.lineWidth=4; ctx.strokeStyle='#6539af'; ctx.stroke();
      ctx.lineWidth=1.5; ctx.strokeStyle='#fff1ff'; ctx.stroke();
      ctx.restore();
    }
    if (bomb.roll) {
      ctx.save();
      ctx.translate(x + size/2, y + size*.62 - lift);
      if (bomb.motion) ctx.rotate(Math.atan2(bomb.motion.dy, bomb.motion.dx));
      window.SplashFx.roll(ctx,size);
      ctx.restore();
    }
    illustration(ctx,summer,blocks[6+frame],x+(size-width)/2,y+size-height-lift,width,height);
    if (bomb.lure) {
      const sway = reducedMotion ? 0 : Math.sin(time * 5) * .15;
      ctx.save();
      ctx.translate(x + size * .51, y + size - height * .48 - lift);
      ctx.rotate(sway);
      effect(ctx,'lure',0,0,width*.48);
      ctx.restore();
    }
  }

  function shell(ctx, x, y, width, height = width) {
    window.SplashFx.shell(ctx,x,y,width,height);
  }

  function blast(ctx, cell, x, y, w, h, time, opacity = 1) {
    window.SplashFx.water(ctx,cell,x,y,w,h,time,opacity);
  }

  window.BubbleObjects = {ready, prop, item, bubble, blast, shell, actorShadow, drawBadge, drawPowerIcon, clawPrint, tideTile, skillTile, wound};
})();
