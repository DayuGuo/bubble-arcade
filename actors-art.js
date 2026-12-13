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

  // Irregular hand-drawn atlas. Each row records the four sole lines (front,
  // running, back, celebrating) and the neckline of the profile illustration.
  const cast = [
    [351,349,350,338,225],
    [692,686,690,672,560],
    [1031,1027,1030,1008,901],
    [1376,1372,1374,1361,1242],
  ];
  const playerRow = id => cast[Math.max(0, Math.min(3, id | 0))];
  const expression = new Path2D();
  expression.ellipse(0,10,57,35,0,0,Math.PI*2);

  // The authored ground contact sits at local (36,94). Keep this pivot fixed
  // when reversing directions, lifting a shoe or bracing to place a bubble.
  function draw(ctx, id, direction, stride, pose, x, y, width = CELL_WIDTH, height = CELL_HEIGHT) {
    if (!image.naturalWidth) return false;
    const [front,run,back,jump,neck] = playerRow(id);
    const side = direction === 'left' || direction === 'right';
    const step = stride === 1 ? 1 : stride === 3 ? -1 : 0;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'medium';
    ctx.translate(Math.round(x+width/2), Math.round(y+height*94/CELL_HEIGHT));
    ctx.scale(width/(4*CELL_WIDTH), height/(4*CELL_HEIGHT));
    if (pose === 'victory' || pose === 'rescue') {
      ctx.drawImage(image,805,jump-328,284,329,-142,-349,284,329);
    } else if (pose === 'trapped' || pose === 'defeat') {
      // Reuse the outstretched shoes for a seated pose inside the shell.
      const lap = pose === 'trapped' ? 60 : 51;
      ctx.drawImage(image,805,jump-98,284,99,-142,-98,284,99);
      ctx.drawImage(image,16,front-334,274,279,-137,-lap-279,274,279);
    } else if (pose === 'place') {
      ctx.drawImage(image,82,front-52,148,53,-74,-52,148,53);
      ctx.drawImage(image,16,front-334,274,283,-137,-321,274,283);
    } else if (side) {
      if (direction === 'left') ctx.scale(-1,1);
      if (step) {
        ctx.rotate(.024 * step);
        ctx.drawImage(image,294,run-334,240,335,-112,-342,240,335);
      } else {
        // The side cel is a running leap. Pair its hood with grounded legs
        // on both the passing beat and the idle frame.
        const hood = neck - (run - 334);
        // Wrap the blue scarf behind the shoulder; it extends past the neck.
        ctx.scale(-1,1);
        ctx.drawImage(image,82,front-125,180,126,-74,-125,180,126);
        ctx.scale(-1,1);
        ctx.drawImage(image,294,run-334,240,hood,-115,-124-hood,240,hood);
      }
    } else if (direction === 'up') {
      // Only mirror below the backpack so the scarf stays on the same side.
      ctx.drawImage(image,536,back-332,264,284,-132,-332,264,284);
      if (step) {
        if (step < 0) ctx.scale(-1,1);
        ctx.drawImage(image,625,back-49,86,50,-43,-49,86,50);
      } else {
        const planted = id < 2 ? 46 : 42;
        ctx.drawImage(image,674,back-49,43,planted,4,-49,43,50);
        ctx.scale(-1,1);
        ctx.drawImage(image,674,back-49,43,planted,4,-49,43,50);
      }
    } else if (step) {
      // Alternate the planted foot without mirroring the scarf.
      ctx.drawImage(image,84,front-59,72,60,-72,-59-(step>0?13:0),72,60);
      ctx.drawImage(image,156,front-59,72,60,0,-59-(step<0?13:0),72,60);
      ctx.rotate(-.022 * step);
      ctx.drawImage(image,16,front-334,274,287,-137,-334,274,287);
    } else {
      ctx.drawImage(image,16,front-334,274,335,-137,-334,274,335);
      if (pose === 'blink') {
        // Fit the smiling expression from the tilted jump cel into the hood.
        ctx.translate(2,-177);
        ctx.clip(expression);
        ctx.rotate(.11);
        ctx.drawImage(image,888,jump-222,142,104,-73,-52,142,104);
      }
    }
    ctx.restore();
    return true;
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
    ctx.drawImage(creatures, slot % 3 * 128, Math.floor(slot / 3) * 144, 128, 144,
      -32, -70, 64, 72);
    ctx.restore();
  }

  // Same baseline for all three poses, including the lowered head at low HP.
  const dragonFrames = [[10,6,708,689], [733,6,708,689], [1456,6,708,689]];
  function drawDragon(ctx, m, x, feet, time, reducedMotion) {
    if (!dragon.naturalWidth) return;
    const stage = m.hp <= m.maxHp / 3 ? 2 : m.hp < m.maxHp ? 1 : 0;
    const preparing = m.phase === 'warn', striking = m.phase === 'strike';
    const beat = reducedMotion ? 0 : Math.sin(time * (preparing ? 14 : m.moving ? 8 : 3));
    const w = 125 + (preparing ? 4 : 0), h = 117 + (striking ? 5 : preparing ? -4 : 0);
    ctx.save();
    ctx.translate(x, feet);
    if (m.dir === 'right') ctx.scale(-1, 1);
    ctx.rotate(beat * (preparing ? .025 : .012));
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(dragon, ...dragonFrames[stage], -Math.round(w / 2), -h + 2, w, h);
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
      const row = Math.floor(bossSlot / 4) + (recovering ? 2 : 0);
      ctx.save();
      ctx.translate(x, feet);
      if (monster.summoned) ctx.scale(.8, .8);
      if (monster.dir === 'right') ctx.scale(-1, 1);
      if (!reducedMotion && !recovering) {
        if (monster.phase === 'warn') ctx.rotate(.023 * Math.sin(monster.phaseTime * 14));
        else if (monster.moving) ctx.rotate(.025 * Math.sin(time * 9));
      }
      ctx.drawImage(biomeBosses, bossSlot % 4 * 128, row * 128, 128, 128, -48, -93, 96, 96);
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
      ctx.drawImage(hermit, frame * 96, 0, 96, 96, -48, -93, 96, 96);
      if (monster.hp < monster.maxHp) {
        // Follow the shell as it turns and flips onto its back.
        window.BubbleObjects.wound(ctx, monster.hp === 1, side ? -6 : 2, stunned ? -49 : -65, 24);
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
    ctx.drawImage(monsters, column * 64, row * 72, 64, 72, -32, -70, 64, 72);
    ctx.restore();
  }

  function portrait(canvas, id) {
    if (!canvas) return;
    if (!image.naturalWidth) {
      ready.then(() => portrait(canvas, id)).catch(() => {});
      return;
    }
    const ctx = canvas.getContext('2d');
    const [front] = playerRow(id);
    const size = Math.min(canvas.width, canvas.height);
    // Keep the hood's ears, face rim and the top of the coat in the portrait.
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'medium';
    ctx.drawImage(image, 19, front-334, 268, 268,
      Math.round((canvas.width-size)/2), Math.round((canvas.height-size)/2), size, size);
  }

  window.ActorArt = Object.freeze({ready, draw, drawMonster, portrait});
})();
