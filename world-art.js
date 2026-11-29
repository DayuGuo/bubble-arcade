/* Painted environment plates and 64px tile textures. The same camera is used
   by terrain, gameplay sprites, hit locations, map previews and the HUD. */
(() => {
  'use strict';

  const TILE = 64;
  const PROJECTED_HEIGHT = 54;
  const scenes = ['sakura', 'harbor', 'garden', 'market', 'reef', 'snow', 'ruins', 'orchard', 'lava'];
  const images = new Map();
  // Thumbnails copy their pixels synchronously. Only the active arena needs
  // a full-size backing canvas after the gallery has been painted.
  let backdrop, backdropKey;
  let loaded = false;

  function load(name) {
    const path = 'assets/art/world-' + name + '.png';
    const image = new Image();
    images.set(name, image);
    return new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error('无法加载场景素材 ' + path));
      image.src = window.BubbleAssetURL?.(path) || path;
    });
  }

  const ready = Promise.all([...scenes, 'grass', 'decor'].map(load)).then(() => {
    loaded = true;
  });

  function layout(gameOrMap = 'sakura') {
    const game = typeof gameOrMap === 'string' ? {map:gameOrMap} : gameOrMap;
    const map = scenes.includes(game.map) ? game.map : 'sakura';
    const columns = game.width || game.tiles?.[0]?.length || (map === 'sakura' ? 13 : 15);
    const rows = game.height || game.tiles?.length || 11;
    const fieldWidth = (columns - 2) * TILE;
    const fieldHeight = (rows - 2) * PROJECTED_HEIGHT;
    return {
      map, columns, rows, width:176 + fieldWidth + 144, height:128 + fieldHeight + 70,
      left:176 - TILE, top:128 - PROJECTED_HEIGHT, tile:TILE, tileWidth:TILE, tileHeight:PROJECTED_HEIGHT,
    };
  }

  // Source rectangles in the alpha atlas, followed by their world anchors.
  // Bridge, ceramic cat, two glowing lamps and the lower-left flowering
  // cherry bough are separate layers of the painted scene.
  const decorations = [
    [0,0,119,150,0,346], [128,0,46,86,941,216],
    [256,0,48,65,246,30], [384,0,45,65,777,29],
    [0,170,147,109,0,575],
  ];

  function paintPerimeter(ctx, plate, camera, main) {
    const nativeWidth = main ? 1024 : 1152;
    const sourceWidth = main ? 1024 : 768;
    const sourceHeight = main ? 684 : 456;
    if (camera.width === nativeWidth && camera.height === 684) {
      ctx.drawImage(plate, 0, 0, sourceWidth, sourceHeight, 0, 0, camera.width, camera.height);
    } else {
      // Only the spans between shores change for custom row/column counts.
      // The four shoreline widths stay anchored to the collision field.
      const sx = [0,176,nativeWidth-144,nativeWidth].map(x => Math.round(x*sourceWidth/nativeWidth));
      const sy = [0,128,614,684].map(y => Math.round(y*sourceHeight/684));
      const dx = [0,176,camera.width-144,camera.width];
      const dy = [0,128,camera.height-70,camera.height];
      for (let y=0;y<3;y++) for (let x=0;x<3;x++) {
        if (x===1 && y===1) continue;
        ctx.drawImage(plate, sx[x],sy[y],sx[x+1]-sx[x],sy[y+1]-sy[y],
                      dx[x],dy[y],dx[x+1]-dx[x],dy[y+1]-dy[y]);
      }
    }
    if (!main) return;
    const decor = images.get('decor');
    for (const [sx,sy,w,h,x,y] of decorations) {
      const px = x >= 880 ? x + camera.width - 1024 : x < 176 ? x : 176+(x-176)*(camera.width-320)/704;
      const py = y >= 614 ? y + camera.height - 684 : y < 128 ? y : 128+(y-128)*(camera.height-198)/486;
      const pw = x >= 176 && x < 880 ? w*(camera.width-320)/704 : w;
      const ph = y >= 128 && y < 614 ? h*(camera.height-198)/486 : h;
      ctx.drawImage(decor,sx,sy,w,h,Math.round(px),Math.round(py),Math.round(pw),Math.round(ph));
    }
  }

  function sceneCanvas(camera) {
    if (!loaded) return null;
    const {map, columns, rows, width, height, tileWidth, tileHeight} = camera;
    const key = map + '/' + columns + '/' + rows;
    if (backdropKey === key) return backdrop;
    const canvas = backdrop || (backdrop = document.createElement('canvas'));
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const ctx = canvas.getContext('2d'), main = map === 'sakura';
    ctx.clearRect(0, 0, width, height);
    const plate = images.get(map), tiles = main ? images.get('grass') : plate;
    ctx.imageSmoothingEnabled = false;
    const cols = columns - 2, fieldRows = rows - 2;

    // Every position has its own painted 64px tile. Fallen petals, snow
    // shadows and water reflections stay aligned across neighboring seams.
    for (let row = 0; row < fieldRows; row++) {
      for (let col = 0; col < cols; col++) {
        const sx = (col % (main ? 11 : 13)) * TILE;
        const sy = (row % 9) * TILE + (main ? 0 : 456);
        ctx.drawImage(tiles, sx, sy, TILE, TILE, 176 + col * tileWidth, 128 + row * tileHeight, tileWidth, tileHeight);
      }
    }
    paintPerimeter(ctx,plate,camera,main);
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
    sakura:[0,0,610,250], harbor:[0,0,405,200], garden:[175,0,610,174],
    market:[0,25,360,222], reef:[0,0,399,178], snow:[105,0,525,175],
    ruins:[0,0,400,233], orchard:[0,0,390,204], lava:[159,0,458,172],
  };
  function drawMapThumb(canvas, key) {
    if (!canvas) return;
    if (!loaded) { ready.then(() => drawMapThumb(canvas, key)).catch(() => {}); return; }
    const camera = layout(key), painted = sceneCanvas(camera);
    const [x,y,w,h] = landmarks[camera.map];
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const ratio = canvas.width / canvas.height;
    const sw = Math.min(w, h * ratio), sh = sw / ratio;
    ctx.drawImage(painted, x+(w-sw)/2, y+(h-sh)/2, sw, sh, 0, 0, canvas.width, canvas.height);
  }

  function drawBanner(canvas) {
    if (!canvas) return;
    if (!loaded) { ready.then(() => drawBanner(canvas)).catch(() => {}); return; }
    const painted = sceneCanvas(layout('sakura'));
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const h = Math.min(250, Math.round(painted.width * canvas.height / canvas.width));
    ctx.drawImage(painted, 0, 0, painted.width, h, 0, 0, canvas.width, canvas.height);
  }

  window.WorldArt = {ready,layout,drawBackground,drawMapThumb,drawBanner};
})();
