/* Each player row contains sixteen illustrated cels sharing the same foot anchor. */
(() => {
  'use strict';
  const CELL_WIDTH = 72;
  const CELL_HEIGHT = 96;
  const SHEET = 'assets/art/actors.png';
  const image = new Image();
  const ready = new Promise((resolve, reject) => {
    image.onload = resolve;
    image.onerror = () => reject(new Error('角色图集载入失败'));
  });
  image.src = window.BubbleAssetURL?.(SHEET) || SHEET;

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
    if (!image.complete || !image.naturalWidth) return false;
    const column = chooseCel(direction,stride,pose);
    const row = Math.max(0, Math.min(3, id | 0));
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(image, column*CELL_WIDTH, row*CELL_HEIGHT, CELL_WIDTH, CELL_HEIGHT,
      Math.round(x), Math.round(y), Math.round(width), Math.round(height));
    ctx.restore();
    return true;
  }

  function portrait(canvas, id) {
    if (!canvas) return;
    if (!image.complete || !image.naturalWidth) {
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

  window.ActorArt = Object.freeze({ready, draw, portrait});
})();
