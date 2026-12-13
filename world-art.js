/* Painted environment plates and 64px tile textures. The same camera is used
   by terrain, gameplay sprites, hit locations, map previews and the HUD. */
(() => {
  'use strict';

  const TILE = 64;
  const PROJECTED_HEIGHT = 54;
  const narrowPortrait = window.matchMedia?.('(max-width:580px) and (orientation:portrait)');
  const wide = window.matchMedia?.('(min-width:880px) and (min-height:540px) and (min-aspect-ratio:6/5)');
  const scenes = window.BubbleAdventure?.mapIds || ['sakura'];
  const assets = window.BubbleAssets;
  const core = ['shore', 'map-previews'];
  if (window.BubbleEmbeddedArt) core.push(...scenes.slice(1).map(name => 'world-' + name));
  const ready = assets?.load(core);
  // Keep one full-size backing canvas for the active arena.
  let backdrop, backdropKey;

  function layout(gameOrMap = 'sakura') {
    const game = typeof gameOrMap === 'string' ? {map:gameOrMap} : gameOrMap;
    const map = scenes.includes(game.map) ? game.map : 'sakura';
    const columns = game.width || game.tiles?.[0]?.length || (map === 'sakura' ? 13 : 15);
    const rows = game.height || game.tiles?.length || 11;
    const fieldWidth = (columns - 2) * TILE;
    const fieldHeight = (rows - 2) * PROJECTED_HEIGHT;
    return {
      map, columns, rows, width:176 + fieldWidth + 144, height:128 + fieldHeight + 70,
      left:(wide?.matches ? 124 : 176) - TILE, top:(wide?.matches ? 100 : 128) - PROJECTED_HEIGHT, tileWidth:TILE, tileHeight:PROJECTED_HEIGHT,
    };
  }

  // Keep the same native tile size at close range. Zoom only when a partner
  // would leave the margins, then pan the shared view inside the painted shore.
  function adventureView(game, field) {
    const phoneSolo = narrowPortrait?.matches && game.players.length === 1;
    const width = Math.min(phoneSolo ? 576 : 1024, field.width);
    const height = phoneSolo ? Math.min(width, field.height) : Math.round(width * field.height / field.width);
    const alive = game.players.filter(p => p.alive);
    const party = alive.length ? alive : game.players;
    const worldX = entity => field.left + entity.x * field.tileWidth;
    const worldY = entity => field.top + entity.y * field.tileHeight;
    function frame(subjects) {
      const xs = subjects.map(worldX), ys = subjects.map(worldY);
      const minX = Math.min(...xs), maxX = Math.max(...xs);
      const minY = Math.min(...ys), maxY = Math.max(...ys);
      const scale = Math.max(width / field.width, height / field.height, Math.min(1,
        width / (maxX - minX + 5 * field.tileWidth),
        height / (maxY - minY + 4.5 * field.tileHeight)));
      const origin = (min, max, size, extent, center) => Math.round(Math.max(0,
        Math.min(extent - size / scale, (min + max) / 2 - size * center / scale)));
      return {
        width, height, scale,
        x: origin(minX, maxX, width, field.width, .54),
        y: origin(minY, maxY, height, field.height, .53),
      };
    }
    const view = frame(party);
    const defeated = game.adventure?.clear?.monsters;
    // Widen the camera for distant chain reactions, especially on phones.
    if (!defeated?.length) return view;
    const containsDefeat = camera => defeated.every(m => {
      const x = (worldX(m) - camera.x) * camera.scale;
      const y = (worldY(m) - camera.y) * camera.scale;
      return x >= 48 && x <= width - 48 && y >= 78 && y <= height - 24;
    });
    if (containsDefeat(view)) return view;
    const expanded = frame([...party, ...defeated]);
    return containsDefeat(expanded) ? expanded : frame(defeated);
  }

  // Register the printed white keyline to the edges of the playable grid.
  // Only the middle spans grow when an adventure adds more rows and columns.
  function sceneCanvas(field, density) {
    const {map, columns, rows, width, height, left, top, tileWidth:tw, tileHeight:th} = field;
    const key = [map, columns, rows, left, top, density].join('/');
    if (backdropKey === key) return backdrop;
    const sheet = assets.sheet(map === 'sakura' ? 'shore' : 'world-' + map);
    if (!sheet.loaded) return null;
    const canvas = backdrop || (backdrop = document.createElement('canvas'));
    canvas.width = width * density;
    canvas.height = height * density;
    const ctx = canvas.getContext('2d');
    ctx.scale(density, density);
    ctx.imageSmoothingQuality = 'high';
    const sx = [0,159,map === 'market' ? 1218 : 1242,1536], sy = [0,145,875,1024];
    const dx = [0,left+tw,left+(columns-1)*tw,width];
    const dy = [0,top+th,top+(rows-1)*th,height];
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
      ctx.drawImage(sheet.image, sx[i], sy[j], sx[i+1] - sx[i], sy[j+1] - sy[j],
        dx[i], dy[j], dx[i+1] - dx[i], dy[j+1] - dy[j]);
    }
    for (let j = 1; j < rows-1; j++) for (let i = 1; i < columns-1; i++) {
      const x = left+i*tw, y = top+j*th;
      ctx.fillStyle = (i+j)%2 ? '#007aa015' : '#ffffec23';
      ctx.fillRect(x,y,tw,th);
      ctx.fillStyle = '#10395814';
      ctx.fillRect(x,y,tw,1);
      ctx.fillRect(x,y+1,1,th-1);
    }
    backdropKey = key;
    return canvas;
  }

  function drawBackground(ctx, game, camera = layout(game), density = 1) {
    const landscape = sceneCanvas(camera,density);
    if (landscape) ctx.drawImage(landscape,0,0,camera.width,camera.height);
  }

  function drawMapThumb(canvas, key) {
    const sheet = assets.sheet('map-previews');
    if (!canvas || !sheet.loaded) return;
    const n = key === 'leviathan' ? scenes.length : scenes.indexOf(key);
    const w = sheet.image.naturalWidth/2, h = sheet.image.naturalHeight/5;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(sheet.image,(n%2)*w,Math.floor(n/2)*h,w,h,0,0,canvas.width,canvas.height);
  }

  window.WorldArt = {ready,layout,adventureView,drawBackground,drawMapThumb};
})();
