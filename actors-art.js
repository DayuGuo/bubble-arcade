/* Each player row contains sixteen illustrated cels sharing the same foot anchor. */
(() => {
  'use strict';
  const CELL_WIDTH = 72;
  const CELL_HEIGHT = 96;
  const species = ['sakura','harbor','garden','market','reef','snow','ruins','orchard','lava'];
  const bossSpecies = species.filter(map => map !== 'reef').map(map => map + 'Boss');
  let image, monsters, hermit, creatures, dragon, biomeBosses;
  const ready = Promise.all([
    window.loadBubblePNG('assets/art/actors.png'),
    window.loadBubblePNG('assets/art/monsters.png'),
    window.loadBubblePNG('assets/art/hermit.png'),
    window.loadBubblePNG('assets/art/biome-creatures.png'),
    window.loadBubblePNG('assets/art/sea-dragon.png'),
    window.loadBubblePNG('assets/art/biome-bosses.png'),
  ]).then(sheets => { [image, monsters, hermit, creatures, dragon, biomeBosses] = sheets; });

  const actions = Object.freeze({victory:3, place:8, trapped:9, defeat:10, rescue:11});

  function chooseCel(direction, stride, pose) {
    if (Object.hasOwn(actions, pose)) return actions[pose];
    if (direction === 'left') return stride ? [13, 14, 13, 15][stride % 4] : 13;
    if (direction === 'right') return stride ? [6, 1, 6, 7][stride % 4] : 6;
    if (direction === 'up') return stride % 2 ? 5 : 2;
    if (pose === 'blink' && !stride) return 12;
    return stride % 2 ? 4 : 0;
  }

  // x and y are the top-left of the whole frame. The standing foot anchor
  // sits at local (36,94) throughout gait changes and animation poses.
  function draw(ctx, id, direction, stride, pose, x, y, width = CELL_WIDTH, height = CELL_HEIGHT) {
    if (!image) return false;
    const column = chooseCel(direction,stride,pose);
    const row = Math.max(0, Math.min(3, id | 0));
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(image, column*CELL_WIDTH, row*CELL_HEIGHT, CELL_WIDTH, CELL_HEIGHT,
      Math.round(x), Math.round(y), Math.round(width), Math.round(height));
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

  function drawDragon(ctx, m, x, feet, time, reducedMotion) {
    if (!dragon) return;
    const stage = m.hp <= m.maxHp / 3 ? 2 : m.hp < m.maxHp ? 1 : 0;
    const preparing = m.phase === 'warn', striking = m.phase === 'strike';
    const beat = reducedMotion ? 0 : Math.sin(time * (preparing ? 14 : m.moving ? 8 : 3));
    const w = 125 + (preparing ? 4 : 0), h = 117 + (striking ? 5 : preparing ? -4 : 0);
    ctx.save();
    ctx.translate(x, feet);
    if (m.dir === 'right') ctx.scale(-1, 1);
    ctx.rotate(beat * (preparing ? .025 : .012));
    ctx.drawImage(dragon, stage * 144, 0, 144, 144, -Math.round(w / 2), -h + 2, w, h);
    ctx.restore();
  }

  function drawMonster(ctx, monster, x, feet, time, reducedMotion) {
    if (monster.kind === 'leviathan') {
      drawDragon(ctx, monster, x, feet, time, reducedMotion);
      return;
    }
    const bossSlot = bossSpecies.indexOf(monster.kind);
    if (bossSlot >= 0) {
      if (!biomeBosses) return;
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
      if (!hermit) return;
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
    if (slot >= 0 && creatures) {
      drawCreature(ctx, monster, slot, x, feet, time, reducedMotion);
      return;
    }
    // Old checkpoints may still contain either of the two garden species.
    if (!monsters) return;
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
    if (!image) {
      ready.then(() => portrait(canvas, id)).catch(() => {});
      return;
    }
    const ctx = canvas.getContext('2d');
    const row = Math.max(0, Math.min(3, id | 0));
    const size = Math.min(canvas.width, canvas.height);
    // Keep the hood's ears, face rim and the top of the coat in the portrait.
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(image, 2, row * CELL_HEIGHT + 6, 68, 68,
      Math.round((canvas.width-size)/2), Math.round((canvas.height-size)/2), size, size);
  }

  window.ActorArt = Object.freeze({ready, draw, drawMonster, portrait});
})();
