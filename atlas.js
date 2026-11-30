/* The distributable HTML supplies the same paths as embedded PNG data URLs. */
(() => {
  'use strict';
  const embedded = window.BubbleEmbeddedArt || {};
  const versions = window.BubbleArtVersions || {};
  window.BubbleAssetURL = path => embedded[path] || (versions[path] ? path + '?v=' + versions[path] : path);
  const garden = document.getElementById('loading-garden');
  garden.src = window.BubbleAssetURL('assets/art/loading-garden.png');
  window.loadBubblePNG = async path => {
    const image = new Image();
    image.src = window.BubbleAssetURL(path);
    try {
      await image.decode();
    } catch {
      throw new Error('无法载入游戏素材 ' + path);
    }
    return image;
  };
})();
