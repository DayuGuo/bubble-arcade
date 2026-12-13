/* Painted environment plates and 64px tile textures. The same camera is used
   by terrain, gameplay sprites, hit locations, map previews and the HUD. */
(() => {
  'use strict';

  const TILE = 64;
  const PROJECTED_HEIGHT = 54;
  const narrowPortrait = window.matchMedia?.('(max-width:580px) and (orientation:portrait)');
  const scenes = window.BubbleAdventure?.mapIds || ['sakura'];
  const assets = window.BubbleAssets;
  const core = ['shore'];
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
      left:176 - TILE, top:128 - PROJECTED_HEIGHT, tileWidth:TILE, tileHeight:PROJECTED_HEIGHT,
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

  // Stretch the festival lawn independently of its four borders and corners.
  // The inner edge of the paving always lands on the first/last playable cell.
  function paintShore(ctx, field, plate) {
    const {width, height, left, top, columns, rows, tileWidth:tw, tileHeight:th} = field;
    const x0 = left + tw, y0 = top + th;
    const w = (columns - 2) * tw, h = (rows - 2) * th;
    // Crop the outer embankment to keep the stone lanterns in proportion.
    const sx = [0, 186, 1350, 1536], sy = [0, 187, 870, 968];
    const dx = [0, x0, x0 + w, width], dy = [0, y0, y0 + h, height];
    ctx.imageSmoothingEnabled = true;
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
      ctx.drawImage(plate, sx[i], sy[j], sx[i+1] - sx[i], sy[j+1] - sy[j],
        dx[i], dy[j], dx[i+1] - dx[i], dy[j+1] - dy[j]);
    }
    // Cool the sunlit grass, keeping its painted flowers and leaf shadows.
    ctx.fillStyle = 'rgba(18,184,212,.30)';
    ctx.fillRect(x0, y0, w, h);
  }

  function shadeGrid(ctx, {left, top, columns, rows, tileWidth:tw, tileHeight:th}) {
    for (let j = 0; j < rows - 2; j++) for (let i = 0; i < columns - 2; i++) {
      const x = left + (i+1) * tw, y = top + (j+1) * th;
      ctx.fillStyle = (i+j) % 2 ? 'rgba(16,125,112,.11)' : 'rgba(255,255,224,.07)';
      ctx.fillRect(x, y, tw, th);
      ctx.fillStyle = 'rgba(35,101,58,.16)';
      ctx.fillRect(x, y, tw, 1);
      ctx.fillRect(x, y + 1, 1, th - 1);
    }
  }

  // Extend the shores with small samples of wall, foliage and water. Keep the
  // bridge, temple, lanterns and corner trees at their original pixel density.
  function borderSpans(native, size, near, far, first, second, sample) {
    const spans = [];
    let dest = 0;
    function strip(src, length, interior, drawn = length, flip = false) {
      spans.push({src, length, dest, drawn, interior, flip});
      dest += drawn;
    }
    strip(0, near, false);
    if (size < native) {
      strip(near, native-near-far, true, size-near-far);
    } else {
      let prev = near;
      const extra = size - native;
      for (const [at, add] of [[first, Math.floor(extra/2)], [second, Math.ceil(extra/2)]]) {
        strip(prev, at-prev, true);
        if (add) {
          const patch = Math.min(sample, Math.ceil(add/2));
          strip(at-patch, patch, true, Math.floor(add/2), true);
          strip(at-patch, patch, true, Math.ceil(add/2));
        }
        prev = at;
      }
      strip(prev, native-far-prev, true);
    }
    strip(native-far, far, false);
    return spans;
  }

  function paintPerimeter(ctx, camera, plate) {
    const nativeWidth = 1152;
    const sourceScale = 2/3;
    if (camera.width === nativeWidth && camera.height === 684) {
      ctx.drawImage(plate, 0, 0, nativeWidth*sourceScale, 684*sourceScale, 0, 0, nativeWidth, 684);
      return;
    }
    const xs = borderSpans(nativeWidth, camera.width, 176,144, 391,nativeWidth-265,96);
    const ys = borderSpans(684, camera.height, 128,70, 339,554,32);
    ctx.save();
    for (const y of ys) for (const x of xs) {
      if (x.interior && y.interior) continue;
      ctx.setTransform(x.flip ? -1 : 1, 0, 0, y.flip ? -1 : 1,
        x.dest + (x.flip ? x.drawn : 0), y.dest + (y.flip ? y.drawn : 0));
      ctx.drawImage(plate, x.src*sourceScale,y.src*sourceScale,x.length*sourceScale,y.length*sourceScale,
        0,0,x.drawn,y.drawn);
    }
    ctx.restore();
  }

  function sceneCanvas(camera) {
    const {map, columns, rows, width, height, tileWidth, tileHeight} = camera;
    const key = map + '/' + columns + '/' + rows;
    if (backdropKey === key) return backdrop;
    const main = map === 'sakura';
    const sheet = assets.sheet(main ? 'shore' : 'world-' + map);
    if (!sheet.loaded) return null;
    const canvas = backdrop || (backdrop = document.createElement('canvas'));
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, width, height);
    if (main) {
      paintShore(ctx, camera, sheet.image);
    } else {
      // The painted ground below the perimeter has its own dark rim. Scale
      // it once so larger adventure arenas never repeat the rim mid-field.
      // Bleed one pixel under the left wall for WebKit's 1.5x rounding.
      ctx.imageSmoothingEnabled = true;
      const w = (columns-2) * tileWidth, h = (rows-2) * tileHeight;
      ctx.drawImage(sheet.image, 0,456, 13*TILE,9*TILE, 175,128,w+1,h);
      paintPerimeter(ctx, camera, sheet.image);
    }
    shadeGrid(ctx,camera);
    backdropKey = key;
    return canvas;
  }

  function drawBackground(ctx, game, camera = layout(game)) {
    const landscape = sceneCanvas(camera);
    if (landscape) ctx.drawImage(landscape, 0, 0);
  }

  // The thumbnails show a distinctive landmark rather than reducing a full
  // battlefield to a few grass pixels. Coordinates are in scene pixels.
  const landmarks = {
    sakura:[328,0,400,200], harbor:[0,0,405,200], garden:[175,0,610,174],
    market:[0,25,360,222], reef:[0,0,399,178], snow:[105,0,525,175],
    ruins:[0,0,400,233], orchard:[0,0,390,204], lava:[159,0,458,172],
    leviathan:[486,505,216,122],
  };
  function drawMapThumb(canvas, key) {
    if (!canvas) return;
    const camera = layout(key === 'leviathan' ? 'reef' : key), painted = sceneCanvas(camera);
    if (!painted) return;
    const [x,y,w,h] = landmarks[key] || landmarks[camera.map];
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = camera.map === 'sakura';
    const ratio = canvas.width / canvas.height;
    const sw = Math.min(w, h * ratio), sh = sw / ratio;
    ctx.drawImage(painted, x+(w-sw)/2, y+(h-sh)/2, sw, sh, 0, 0, canvas.width, canvas.height);
  }

  window.WorldArt = {ready,layout,adventureView,drawBackground,drawMapThumb};
})();
