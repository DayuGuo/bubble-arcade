/* Illustrated cast, map creatures and guardians use the same ground coordinates. */
(() => {
  'use strict';
  const CELL_WIDTH = 72;
  const CELL_HEIGHT = 96;
  const species = window.BubbleAdventure.mapIds;
  const bossSpecies = Object.keys(window.BubbleAdventure.bosses);
  const {sheet} = window.BubbleAssets;
  const ready = window.BubbleAssets.actors();
  const image = sheet('cast').image, monsters = sheet('monsters').image;
  const hermit = sheet('hermit').image, creatures = sheet('biome-creatures').image;
  const dragon = sheet('sea-dragon').image, biomeBosses = sheet('biome-bosses').image;
  let legacyLoad;

  // One full drawing per pose. Each rectangle ends just below the sole.
  // Front, profile in motion, back, jump. The companion sheet supplies
  // the stable profile, two steps and a seated pose for the bubble.
  const strideImage = sheet('stride').image;
  const cast = [
    [[27,29,252,326],[313,30,199,320],[557,29,240,326],[835,20,254,325]],
    [[49,386,228,310],[301,385,214,305],[581,387,216,308],[863,371,229,307]],
    [[37,714,232,313],[314,710,193,315],[563,716,228,310],[843,707,244,298]],
    [[49,1055,206,322],[313,1052,196,322],[578,1059,201,318],[863,1043,215,313]],
  ];
  const strides = [
    [[35,23,194,333],[290,24,245,332],[567,28,239,328],[838,43,253,305]],
    [[42,372,194,324],[299,373,220,321],[584,377,210,315],[857,400,219,292]],
    [[36,701,203,330],[292,701,240,332],[566,708,222,318],[839,723,247,296]],
    [[38,1047,195,334],[307,1048,211,333],[573,1054,207,326],[855,1071,220,302]],
  ];
  function draw(ctx, id, direction, stride, pose, x, y, width = CELL_WIDTH, height = CELL_HEIGHT) {
    if (!image.naturalWidth || !cast[id]) return false;
    const side = direction === 'left' || direction === 'right';
    const jump = pose === 'victory' || pose === 'rescue';
    const seated = pose === 'trapped' || pose === 'defeat';
    const step = !jump && !seated && (stride === 1 || stride === 3);
    const alt = seated || (!jump && (side ? !step : step));
    const column = seated || jump ? 3 : direction === 'up' ? 2 : step ? 1 : 0;
    const cel = (alt ? strides : cast)[id][column];
    const size = seated ? 71 : pose === 'place' ? 74 : pose === 'blink' ? 78 : 80;
    const scale = Math.min(height * size / 92 / cel[3], width * .88 / cel[2]);
    const w = Math.round(cel[2]*scale), h = Math.round(cel[3]*scale);
    ctx.save();
    ctx.translate(Math.round(x+width/2), Math.round(y+height)-1-(jump ? 8 : step ? 2 : 0));
    if (direction === 'left' || (!side && step && stride === 3)) ctx.scale(-1,1);
    ctx.drawImage(alt ? strideImage : image, ...cel, -Math.round(w/2), -h, w, h);
    ctx.restore();
    return true;
  }

  // Bounds include a small clear gutter. Use the bottom edge of each drawing
  // as the foot line rather than the edge of the equally spaced atlas cells.
  const creatureFrames = [
    [37,36,368,371], [432,59,382,351], [854,84,362,318],
    [23,433,389,396], [454,426,345,402], [832,476,397,353],
    [26,852,380,382], [423,867,395,367], [841,879,387,350],
  ];
  const guardianFrames = [
    [44,6,254,321], [330,32,282,295], [648,39,261,286], [935,14,311,313],
    [14,367,295,260], [325,391,288,237], [629,363,296,265], [950,426,294,202],
    [4,712,303,222], [317,674,299,257], [629,726,293,201], [951,661,293,272],
    [5,1031,313,210], [319,1030,294,209], [617,1017,314,220], [939,1041,303,199],
  ];
  const hermitFrames = [
    [61,133,418,479], [586,152,468,453], [1141,133,423,474], [1661,181,463,440],
  ];
  const legacyFrames = [
    [63,5,323,421], [500,4,303,422], [941,4,312,420], [1373,4,317,423],
    [44,460,352,391], [475,459,357,393], [921,462,353,389], [1367,463,345,388],
  ];
  function drawAtFeet(ctx, atlas, frame, size) {
    const scale = size / Math.max(frame[2], frame[3]);
    const w = Math.round(frame[2] * scale), h = Math.round(frame[3] * scale);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'medium';
    ctx.drawImage(atlas, ...frame, -Math.round(w / 2), -h, w, h);
  }

  function drawCreature(ctx, m, slot, x, feet, time, reducedMotion) {
    const airborne = m.kind === 'reef' || m.kind === 'snow';
    const beat = reducedMotion ? 0 : Math.sin(time * (airborne ? 4 : 10) + m.id);
    const lift = Math.round(airborne ? 3 + 2 * beat : m.moving ? Math.abs(beat) * 3 : 0);
    const leftFacing = m.kind === 'garden' || m.kind === 'lava';
    const flip = (m.dir === 'right' && leftFacing) || (m.dir === 'left' && !leftFacing);
    ctx.save();
    ctx.translate(x, feet - lift);
    if (flip) ctx.scale(-1, 1);
    if (m.kind === 'reef' && m.extended) ctx.scale(1.25, 1.05);
    if (m.kind === 'ruins' && m.armored === false) {
      ctx.rotate(-.09);
      ctx.scale(1.03, .9);
    }
    if (m.moving && !airborne) ctx.rotate(beat * .035);
    drawAtFeet(ctx, creatures, creatureFrames[slot], 54);
    ctx.restore();
  }

  // Same baseline for all three poses, including the lowered head at low HP.
  const dragonFrames = [[31,15,667,692], [755,15,667,692], [1480,15,667,692]];
  function drawDragon(ctx, m, x, feet, time, reducedMotion) {
    if (!dragon.naturalWidth) return;
    const stage = m.hp <= m.maxHp / 3 ? 2 : m.hp < m.maxHp ? 1 : 0;
    const preparing = m.phase === 'warn', striking = m.phase === 'strike';
    const beat = reducedMotion ? 0 : Math.sin(time * (preparing ? 14 : m.moving ? 8 : 3));
    ctx.save();
    ctx.translate(x, feet);
    if (m.dir === 'right') ctx.scale(-1, 1);
    ctx.rotate(beat * (preparing ? .025 : .012));
    if (!reducedMotion && preparing) ctx.scale(1.04, .96);
    if (!reducedMotion && striking) ctx.scale(1, 1.025);
    drawAtFeet(ctx, dragon, dragonFrames[stage], 115);
    ctx.restore();
  }

  function drawMonster(ctx, monster, x, feet, time, reducedMotion) {
    if (monster.kind === 'leviathan') {
      drawDragon(ctx, monster, x, feet, time, reducedMotion);
      return;
    }
    const bossSlot = bossSpecies.indexOf(monster.kind);
    if (bossSlot >= 0) {
      if (!biomeBosses.naturalWidth) return;
      const recovering = monster.phase === 'recover';
      const frame = guardianFrames[bossSlot + (recovering ? 8 : 0)];
      ctx.save();
      ctx.translate(x, feet);
      if (monster.summoned) ctx.scale(.8, .8);
      if (monster.dir === 'right') ctx.scale(-1, 1);
      if (!reducedMotion && !recovering) {
        if (monster.phase === 'warn') ctx.rotate(.023 * Math.sin(monster.phaseTime * 14));
        else if (monster.moving) ctx.rotate(.025 * Math.sin(time * 9));
      }
      drawAtFeet(ctx, biomeBosses, frame, 88);
      if (monster.hp < monster.maxHp) window.BubbleObjects.wound(ctx, monster.hp === 1, -9, -32, 18);
      ctx.restore();
      return;
    }
    if (monster.kind === 'hermit') {
      if (!hermit.naturalWidth) return;
      const stunned = monster.phase === 'stunned';
      const side = monster.dir === 'left' || monster.dir === 'right';
      const frame = stunned ? 3 : side ? 1 : monster.dir === 'up' ? 2 : 0;
      // The crab scrapes its claws twice, then changes to a fast, low gait.
      const beat = reducedMotion ? 0 : monster.phase === 'warn' ? Math.sin(monster.phaseTime * 12) :
        monster.moving ? Math.sin(time * (monster.phase === 'charge' ? 26 : 13)) : 0;
      ctx.save();
      ctx.translate(x, feet);
      if (monster.summoned) ctx.scale(.8, .8);
      if (monster.dir === 'left') ctx.scale(-1, 1);
      ctx.rotate(.035 * beat);
      drawAtFeet(ctx, hermit, hermitFrames[frame], 88);
      if (monster.hp < monster.maxHp) {
        // Follow the shell as it turns and flips onto its back.
        window.BubbleObjects.wound(ctx, monster.hp === 1, stunned ? 13 : side ? -18 : -9, stunned ? -66 : -61, 18);
      }
      ctx.restore();
      return;
    }
    const slot = species.indexOf(monster.kind);
    if (slot >= 0) {
      if (creatures.naturalWidth) drawCreature(ctx, monster, slot, x, feet, time, reducedMotion);
      return;
    }
    // Old checkpoints may still contain either of the two garden species.
    if (!monsters.naturalWidth) {
      legacyLoad ??= sheet('monsters').load().catch(() => {});
      return;
    }
    const step = !reducedMotion && monster.moving && Math.floor(time * 6 + monster.id) % 2;
    const side = monster.dir === 'left' || monster.dir === 'right';
    const column = side ? 1 : monster.dir === 'up' ? 2 : step ? 3 : 0;
    const row = monster.kind === 'ember' ? 1 : 0;
    ctx.save();
    ctx.translate(x, feet - (step ? 2 : 0));
    if (monster.dir === 'left') ctx.scale(-1, 1);
    drawAtFeet(ctx, monsters, legacyFrames[row * 4 + column], 54);
    ctx.restore();
  }

  function portrait(canvas, id) {
    if (!canvas) return;
    if (!image.naturalWidth) {
      ready.then(() => portrait(canvas, id)).catch(() => {});
      return;
    }
    const ctx = canvas.getContext('2d');
    const [sx,sy,sw] = cast[id][0];
    const size = Math.min(canvas.width, canvas.height);
    // Keep the hood's ears, face rim and the top of the coat in the portrait.
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'medium';
    ctx.drawImage(image, sx, sy, sw, sw,
      Math.round((canvas.width-size)/2), Math.round((canvas.height-size)/2), size, size);
  }

  window.ActorArt = Object.freeze({ready, draw, drawMonster, portrait});
})();
