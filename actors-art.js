/* Each player row contains sixteen illustrated cels sharing the same foot anchor. */
(() => {
  'use strict';
  const CELL_WIDTH = 72;
  const CELL_HEIGHT = 96;
  let image, monsters, hermit;
  const ready = Promise.all([
    window.loadBubblePNG('assets/art/actors.png'),
    window.loadBubblePNG('assets/art/monsters.png'),
    window.loadBubblePNG('assets/art/hermit.png'),
  ]).then(([players, creatures, boss]) => { image = players; monsters = creatures; hermit = boss; });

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

  // Both species share the same ground anchor at (32,70) in each 64×72 cel.
  function drawMonster(ctx, monster, x, feet, time, reducedMotion) {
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
      if (monster.dir === 'left') ctx.scale(-1, 1);
      ctx.rotate(.035 * beat);
      ctx.drawImage(hermit, frame * 96, 0, 96, 96, -48, -93, 96, 96);
      ctx.restore();
      return;
    }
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
