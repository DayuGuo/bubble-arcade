/* Interface artwork shares the same raster pipeline as the actors and props. */
(() => {
  'use strict';
  const cells = {
    home: 6, away: 7, clock: 8, wave: 9, heart: 10, cheer: 11, gg: 0,
    logo: 7, cup: 11,
  };
  const systemCells = { smile: 0, volume: 1, mute: 2, gear: 3, pause: 4, expand: 5, shrink: 6 };
  let atlas, systemAtlas, countdownAtlas;
  const controls = ['hud-panels','hud-action','hud-dpad'].map(async name => {
    const image = await window.loadBubblePNG('assets/art/' + name + '.png');
    document.documentElement.style.setProperty('--' + name, 'url("' + image.src + '")');
  });
  const ready = Promise.all([
    window.loadBubblePNG('assets/art/hud-icons.png'),
    window.loadBubblePNG('assets/art/hud-system.png'),
    window.loadBubblePNG('assets/art/hud-countdown.png'),
    ...controls,
  ]).then(images => { [atlas, systemAtlas, countdownAtlas] = images; });
  function countdown(canvas, cue) {
    const frame = cue === 'GO!' ? 3 : 3 - Number(cue);
    const {width, height} = canvas;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(countdownAtlas, frame * width, 0, width, height, 0, 0, width, height);
  }
  function draw(ctx, name, x, y, width, height = width) {
    const index = cells[name];
    if (!atlas || index === undefined) return;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(atlas, index % 6 * 96, Math.floor(index / 6) * 96, 96, 96,
      Math.round(x), Math.round(y), width, height);
  }
  function icon(canvas, name) {
    const key = systemCells[name];
    if (key === undefined) {
      canvas.width = canvas.height = 96;
      draw(canvas.getContext('2d'), name, 0, 0, 96);
      return;
    }
    canvas.width = canvas.height = 32;
    canvas.getContext('2d').drawImage(systemAtlas, key * 32, 0, 32, 32, 0, 0, 32, 32);
  }
  document.querySelector('[data-game-logo]').src = window.BubbleAssetURL('assets/art/hud-logo.png');
  window.HudArt = { ready, draw, icon, countdown };
})();
