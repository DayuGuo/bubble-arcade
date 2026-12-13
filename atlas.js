/* The distributable HTML supplies the same paths as embedded PNG data URLs. */
(() => {
  'use strict';
  const embedded = window.BubbleEmbeddedArt || {};
  const versions = window.BubbleArtVersions || {};
  window.BubbleAssetURL = path => embedded[path] || (versions[path] ? path + '?v=' + versions[path] : path);
  const garden = document.getElementById('loading-garden');
  garden.src = window.BubbleAssetURL('assets/art/loading-garden.png');
  window.loadBubblePNG = async (path, image = new Image()) => {
    const url = window.BubbleAssetURL(path);
    // WebKit can retain a failed decode for the same URL, even after a 503.
    // Preserve the content version and bypass that entry only on explicit retry.
    image.src = image.src && !embedded[path] ?
      url + (url.includes('?') ? '&' : '?') + 'retry=' + Date.now() : url;
    try {
      await image.decode();
    } catch {
      throw new Error('无法载入游戏素材 ' + path);
    }
    return image;
  };

  // A thumbnail, a stage prefetch and a live game may all request the same
  // sheet. Only a failed request is discarded, so retries reuse completed work.
  const sheets = new Map();
  function sheet(name) {
    if (!sheets.has(name)) {
      const image = new Image();
      let pending, loaded = false;
      function load() {
        return pending ??= window.loadBubblePNG('assets/art/' + name + '.png', image)
          .then(() => { loaded = true; })
          .catch(error => { pending = null; throw error; });
      }
      sheets.set(name, {image, load, get loaded() { return loaded; }});
    }
    return sheets.get(name);
  }
  const guardians = ['biome-bosses', 'boss-skills'];
  const effects = ['adventure-powers', 'tide-effects', 'biome-skills'];
  function required(map, mode) {
    const final = map === 'leviathan';
    const scene = final ? 'reef' : map;
    const names = ['world-' + scene];
    if (scene !== 'sakura') names.push('objects-biomes');
    if (final || mode === 'adventure') {
      names.push(...effects, final ? 'sea-dragon' : 'biome-creatures');
      if (scene === 'reef') names.push('hermit');
      if (final || scene !== 'reef') names.push(...guardians);
    }
    return names;
  }
  const load = names => Promise.all(names.map(name => sheet(name).load()));
  window.BubbleAssets = {
    sheet, load,
    actors: () => load(window.BubbleEmbeddedArt ?
      ['actors', 'biome-creatures', 'monsters', 'sea-dragon', 'hermit', ...guardians] : ['actors']),
    objects: () => load(['objects', 'water', 'objects-shadows',
      ...(window.BubbleEmbeddedArt ? ['objects-biomes', ...effects] : [])]),
    ensure: (map, mode) => load(required(map, mode)),
    has: (map, mode) => required(map, mode).every(name => sheet(name).loaded),
  };
})();
