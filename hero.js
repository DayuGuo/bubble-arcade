/* Interface artwork shares the same raster pipeline as the actors and props. */
(() => {
  'use strict';
  const cells = {
    smile: 0, volume: 1, gear: 2, mute: 3, pause: 4, expand: 5, shrink: 5,
    home: 6, away: 7, clock: 8, wave: 9, heart: 10, cheer: 11, gg: 0,
    logo: 7, cup: 11,
  };
  let atlas;
  const ready = window.loadBubblePNG('assets/art/hud-icons.png').then(image => { atlas = image; });
  function draw(ctx, name, x, y, width, height = width) {
    const index = cells[name];
    if (!atlas || index === undefined) return;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(atlas, index % 6 * 96, Math.floor(index / 6) * 96, 96, 96,
      Math.round(x), Math.round(y), width, height);
  }
  function icon(canvas, name) {
    canvas.width = canvas.height = 96;
    draw(canvas.getContext('2d'), name, 0, 0, 96);
  }
  document.documentElement.style.setProperty('--hud-panels',
    'url("' + window.BubbleAssetURL('assets/art/hud-panels.png') + '")');
  document.documentElement.style.setProperty('--hud-touch',
    'url("' + window.BubbleAssetURL('assets/art/hud-touch.png') + '")');
  document.querySelector('[data-game-logo]').src = window.BubbleAssetURL('assets/art/hud-logo.png');
  window.HudArt = { ready, draw, icon };
})();
