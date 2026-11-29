(() => {
  'use strict';

  // Draw solid pixel polygons, including their sloping edges, on the native grid.
  function shape(ctx, color, points) {
    const top = Math.min(...points.map(p => p[1]));
    const bottom = Math.max(...points.map(p => p[1]));
    ctx.fillStyle = color;
    for (let y = top; y < bottom; y++) {
      const hits = [];
      for (let i = 0; i < points.length; i++) {
        const a = points[i];
        const b = points[(i + 1) % points.length];
        const scan = y + 0.5;
        if ((a[1] > scan) !== (b[1] > scan)) {
          hits.push(a[0] + (scan - a[1]) * (b[0] - a[0]) / (b[1] - a[1]));
        }
      }
      hits.sort((a, b) => a - b);
      for (let i = 0; i + 1 < hits.length; i += 2) {
        const left = Math.ceil(hits[i] - 0.5);
        ctx.fillRect(left, y, Math.ceil(hits[i + 1] - 0.5) - left, 1);
      }
    }
  }

  function oval(ctx, color, cx, cy, rx, ry) {
    ctx.fillStyle = color;
    for (let y = Math.floor(cy - ry); y < cy + ry; y++) {
      const h = (y + 0.5 - cy) / ry;
      const span = rx * Math.sqrt(Math.max(0, 1 - h * h));
      const x = Math.ceil(cx - span - 0.5);
      ctx.fillRect(x, y, Math.ceil(cx + span - 0.5) - x, 1);
    }
  }

  function box(ctx, color, x, y, w, h) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }

  // A hooded splash runner. Everything is painted at 51 by 49 pixels before
  // scaling so the face and the silhouette share the scenery's pixel grid.
  function runner(orange) {
    const canvas = document.createElement('canvas');
    canvas.width = 51;
    canvas.height = 49;
    const g = canvas.getContext('2d');
    const p = (color, ...pts) => shape(g, color, pts);
    const r = (color,x,y,w,h) => box(g,color,x,y,w,h);
    const e = (color,x,y,rx,ry) => oval(g,color,x,y,rx,ry);
    const ink = '#18334f';
    const deep = orange ? '#a73d46' : '#154a92';
    const dark = orange ? '#c34f44' : '#1766bd';
    const main = orange ? '#f27645' : '#168fe1';
    const mid = orange ? '#ffa050' : '#28b6f1';
    const light = orange ? '#ffd47b' : '#97f0ff';
    const trim = orange ? '#abebc7' : '#ffdc71';
    const faceShadow = '#de8e76';
    const skin = '#ffca96';
    const faceLit = '#ffe2ad';

    // Scarf tail and the two boots tuck behind the overalls.
    p(ink,[20,29],[22,34],[14,36],[8,34],[4,35],[6,32],[3,29],[12,28]);
    p(trim,[7,30],[13,30],[19,31],[20,33],[14,34],[9,32],[6,33],[8,31]);
    p(ink,[21,35],[27,38],[24,43],[21,45],[12,45],[9,42],[10,38],[15,37],[17,39]);
    p(deep,[21,37],[25,38],[22,42],[18,43],[14,42],[15,39],[18,40]);
    p(main,[11,39],[15,38],[15,42],[22,42],[21,43],[12,43],[10,41]);
    r(light,11,39,3,1);
    p(ink,[29,36],[35,37],[36,40],[39,42],[42,42],[44,44],[43,47],[35,47],[32,45],[31,42],[27,41]);
    p(deep,[29,38],[34,38],[35,41],[38,43],[34,44],[30,41]);
    p(mid,[35,42],[38,44],[41,43],[42,44],[41,45],[36,45],[34,44]);
    r(light,38,44,3,1);

    // Farthest hand, backpack and torso.
    p(ink,[18,29],[20,33],[14,37],[10,35],[6,36],[3,33],[4,30],[9,30],[11,31],[15,29]);
    p(main,[15,30],[18,30],[17,33],[13,35],[10,33]);
    p(skin,[4,31],[8,31],[10,32],[9,34],[6,34],[4,33]);
    p(ink,[16,28],[22,29],[23,37],[20,40],[16,39],[14,36],[14,31]);
    p('#58c7bf',[16,30],[19,29],[20,36],[18,38],[16,37]);
    r('#a6f0d8',16,31,2,4);
    p(ink,[19,28],[33,28],[37,32],[36,37],[33,41],[23,41],[18,38],[18,34]);
    p(dark,[20,30],[32,30],[35,33],[34,37],[32,39],[23,39],[20,37]);
    p(mid,[24,31],[32,31],[34,33],[33,36],[30,38],[24,37]);
    r(trim,24,30,2,7);
    r(trim,31,30,2,4);
    r('#f7f2d9',24,36,7,2);
    r(deep,27,36,2,2);
    r(light,28,32,3,1);

    // Near hand reaches forward. Its blocky knuckles remain legible at 1×.
    p(ink,[34,29],[39,27],[42,23],[44,22],[46,23],[46,25],[48,24],[50,25],[50,28],[47,32],[44,32],[40,35],[36,35],[33,32]);
    p(main,[35,30],[40,28],[44,31],[40,33],[37,33],[35,32]);
    p(light,[37,30],[40,29],[41,30],[38,32]);
    p(faceShadow,[41,27],[43,24],[45,23],[45,26],[48,26],[49,27],[46,30],[43,31]);
    p(skin,[42,27],[44,24],[45,24],[45,27],[48,26],[48,28],[45,30],[43,29]);
    r(faceLit,43,26,1,2);

    // Hood. The coral runner has little fin tips, the blue runner a snorkel.
    if (orange) {
      p(ink,[11,12],[9,4],[10,2],[15,4],[20,8],[33,9],[36,3],[39,3],[39,13],[34,19]);
      p(mid,[12,10],[11,4],[16,7],[18,10]);
      p(mid,[34,10],[36,6],[38,5],[37,11]);
    } else {
      p(ink,[8,20],[8,7],[10,4],[16,4],[16,8],[12,8],[12,20],[11,24],[8,24]);
      r('#f7af4c',10,5,5,2);
      r('#55d9d3',9,8,2,12);
      r('#a2fbeb',9,8,1,7);
    }
    e(ink,25,17,17,15);
    e(deep,25,17,15.5,13.5);
    e(main,25,15,15,12);
    e(mid,24,12,13,8.5);
    p(light,[14,10],[16,7],[21,5],[27,5],[26,6],[20,7],[17,9],[17,11],[14,12]);
    p(deep,[11,15],[13,15],[15,24],[19,28],[26,30],[19,30],[13,26],[10,22]);
    p(dark,[34,6],[38,9],[41,14],[40,18],[38,17],[37,11]);
    p(ink,[13,15],[18,12],[28,11],[36,12],[40,15],[40,23],[36,27],[29,30],[22,30],[16,27],[13,23]);
    p(faceShadow,[15,16],[19,14],[28,13],[35,13],[38,15],[39,18],[38,23],[34,26],[29,28],[22,28],[17,26],[15,23]);
    p(skin,[16,16],[21,14],[34,14],[37,16],[38,19],[37,23],[34,25],[29,27],[23,27],[18,24],[16,21]);
    p(faceLit,[19,16],[22,15],[33,15],[36,17],[35,19],[31,20],[23,20],[18,19]);
    // Temple curls and the fabric band round the helmet.
    p(deep,[14,15],[18,12],[30,11],[35,12],[36,14],[31,14],[28,15],[27,14],[22,15],[19,17],[17,16],[15,20]);
    if (!orange) {
      // Paired glass goggles parked on the forehead, with a central clasp.
      p(ink,[12,11],[16,9],[18,6],[24,5],[27,6],[28,7],[30,5],[35,6],[37,9],[36,12],[31,13],[28,11],[27,10],[25,12],[19,13],[17,11],[14,13]);
      p('#41becb',[17,9],[19,7],[24,6],[26,7],[26,9],[24,11],[19,12],[18,11]);
      p('#a4f3ed',[18,9],[20,7],[24,7],[21,10],[19,10]);
      p('#41becb',[29,8],[31,6],[34,7],[36,9],[35,11],[31,11]);
      r('#b2f6ee',31,7,3,2);
      r('#ffe39a',26,8,3,1);
    } else {
      p(trim,[18,10],[23,8],[32,8],[36,10],[35,12],[29,10],[24,10],[19,12]);
      r('#f5f7d5',27,8,4,1);
    }
    // Brows, dark lash line, corneas and reflected catchlights.
    r('#99695b',21,16,3,1);
    r('#99695b',33,15,3,1);
    p(ink,[21,18],[24,17],[25,18],[25,21],[24,23],[22,23],[21,22]);
    p(ink,[32,17],[35,16],[36,17],[36,20],[35,22],[33,22],[32,21]);
    r('#ffffff',22,18,2,2);
    r('#85cddd',23,22,1,1);
    r('#ffffff',33,17,2,2);
    r('#85cddd',34,21,1,1);
    r('#f79184',18,22,3,1);
    r('#f79184',36,21,2,1);
    r('#e6a07a',28,21,2,1);
    if (orange) {
      p('#8e5150',[27,24],[30,23],[33,22],[32,24],[30,25],[27,25]);
    } else {
      p('#93474e',[25,24],[29,24],[33,22],[33,24],[31,26],[28,27],[26,26]);
      r('#fff0cd',27,24,3,1);
      r('#f88885',28,26,2,1);
    }
    return canvas;
  }

  function cloud(ctx, x, y, scale, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    shape(ctx, color, [[0,7],[3,7],[3,5],[7,5],[7,3],[10,3],[10,1],[16,1],[16,3],[19,3],[19,5],[24,5],[24,6],[28,6],[28,8],[0,8]]);
    ctx.restore();
  }

  function palm(ctx, x, y, mirrored, color) {
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(mirrored ? -1 : 1,1);
    const p = (...pts) => shape(ctx, color, pts);
    p([-2,0],[-1,-9],[2,-15],[3,-14],[1,-8],[1,0]);
    p([2,-13],[-2,-15],[-7,-14],[-10,-11],[-7,-16],[-3,-18],[1,-17]);
    p([1,-15],[-3,-20],[-7,-21],[-4,-22],[1,-20],[3,-16]);
    p([2,-15],[4,-20],[9,-22],[7,-19],[5,-18],[4,-15]);
    p([2,-15],[7,-18],[12,-17],[15,-14],[10,-15],[7,-15],[4,-13]);
    p([2,-15],[8,-14],[10,-10],[11,-6],[7,-11],[3,-12]);
    ctx.restore();
  }

  function waterOrb(ctx, cx, cy, radius) {
    const outline = '#1957a3';
    oval(ctx,outline,cx,cy,radius,radius);
    oval(ctx,'#7aeafa',cx,cy-0.5,radius-1,radius-1.5);
    oval(ctx,'#31bce9',cx,cy+1,radius-2,radius-2.5);
    oval(ctx,'#63dcf1',cx-1,cy-2,radius-3,radius-4);
    shape(ctx,'#228cd2',[[cx-radius+2,cy+2],[cx-radius+5,cy+5],[cx-1,cy+7],[cx+5,cy+6],[cx+radius-2,cy+2],[cx+radius-4,cy+7],[cx+3,cy+radius-2],[cx-4,cy+radius-2],[cx-radius+2,cy+5]]);
    box(ctx,'#edfff5',cx-radius+5,cy-radius+4,4,2);
    box(ctx,'#edfff5',cx-radius+4,cy-radius+2+5,2,3);
    box(ctx,'#bdfff0',cx+radius-5,cy+2,2,3);
    shape(ctx,outline,[[cx-2,cy-radius+1],[cx-4,cy-radius-3],[cx-2,cy-radius-4],[cx,cy-radius-1],[cx+3,cy-radius-3],[cx+4,cy-radius-2],[cx+2,cy-radius+1]]);
    box(ctx,'#51d2d8',cx-2,cy-radius-3,1,2);
  }

  function glint(ctx, x, y, size, color) {
    box(ctx, color, x, y-size, 1, size*2+1);
    box(ctx, color, x-size, y, size*2+1, 1);
    if (size > 2) box(ctx, color, x-1, y-1, 3, 3);
  }

  function drawHarborBanner(canvas) {
    if (!canvas) return;
    canvas.width = 560;
    canvas.height = 112;
    const g = canvas.getContext('2d');
    g.imageSmoothingEnabled = false;
    const p = (color,...pts) => shape(g,color,pts);
    const r = (color,x,y,w,h) => box(g,color,x,y,w,h);
    const e = (color,x,y,rx,ry) => oval(g,color,x,y,rx,ry);
    const gradient = (y,h,stops) => {
      const fill = g.createLinearGradient(0,y,560,y+h/2);
      for (const [pos,color] of stops) fill.addColorStop(pos,color);
      g.fillStyle = fill;
      g.fillRect(0,y,560,h);
    };
    gradient(0,112,[[0,'#1451a8'],[.39,'#197cbe'],[.65,'#39acda'],[1,'#72d7e5']]);
    // Distant clouds sit low in the sky, behind the action.
    cloud(g,200,17,1,'#4599cd');
    cloud(g,265,10,1,'#a4e5eb');
    cloud(g,329,24,1,'#b8eef0');
    cloud(g,410,6,2,'#b9f0ef');
    cloud(g,531,21,1,'#e2f6e9');
    e('#a9eadb',493,25,18,18);
    e('#ffe19b',493,25,14,14);
    e('#ffebac',492,24,12,12);
    cloud(g,476,28,1,'#d8f2dd');
    cloud(g,520,43,2,'#e0f3e7');
    cloud(g,274,37,2,'#86d8e8');

    p('#58b6cf',[186,72],[195,68],[202,68],[211,62],[216,62],[222,58],[229,58],[235,55],[243,55],[249,50],[256,50],[264,54],[269,54],[277,58],[286,58],[293,63],[310,67],[324,72]);
    p('#8bd5c4',[208,67],[222,61],[230,61],[236,57],[245,57],[250,52],[256,52],[264,56],[273,57],[281,62],[290,63],[296,69],[289,69],[283,66],[264,65],[256,63],[241,64],[232,66]);
    palm(g,250,57,false,'#73c9be');
    palm(g,268,60,true,'#73c9be');
    p('#78c7c6',[411,72],[424,66],[438,65],[447,60],[459,58],[473,62],[480,61],[494,55],[503,55],[516,48],[522,48],[529,44],[537,44],[541,40],[550,39],[560,42],[560,73]);
    p('#9fdec1',[453,61],[461,59],[472,63],[480,63],[495,57],[504,57],[517,50],[523,50],[530,46],[537,46],[542,42],[550,41],[560,44],[560,53],[548,49],[540,51],[531,53],[526,56],[511,57],[499,61],[491,62],[482,66],[474,66]);
    palm(g,548,46,true,'#79c7af');
    palm(g,518,54,false,'#83d0b5');

    // The horizon and staggered channels in the shallows.
    gradient(70,42,[[0,'#155aa9'],[.38,'#177eb7'],[.67,'#19b9d3'],[1,'#51d6d6']]);
    p('#91e7de',[269,70],[291,70],[294,69],[309,69],[312,70],[345,70],[345,71],[301,71],[298,72],[271,72]);
    r('#b7eee0',411,70,59,1);
    r('#a1e6ce',477,70,61,1);
    const waterColors=['#42c5da','#7ee3df','#a8eee0','#35aecd'];
    let seed=61903;
    const rand=() => ((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    for(let i=0;i<104;i++) {
      const x=rand()*560|0;
      const y=72+rand()*40|0;
      const len=2+rand()*11|0;
      g.globalAlpha = x < 223 ? .11 : x < 280 ? .45 : .75;
      r(waterColors[i%4],x,y,len,1);
      if(i%5===0)r(waterColors[i%4],x+len-2,y-1,4,1);
    }
    g.globalAlpha=1;
    // Wood planks and pilings on a little quay in the foreground.
    p('#247f9d',[450,104],[485,90],[560,91],[560,112],[450,112]);
    p('#855c51',[459,104],[484,89],[560,89],[560,112],[459,112]);
    p('#f4c180',[459,103],[484,88],[560,88],[560,105],[459,105]);
    p('#d39b6a',[459,105],[560,105],[560,109],[459,109]);
    p('#705950',[471,105],[476,105],[475,112],[470,112]);
    p('#916a52',[528,105],[534,105],[535,112],[529,112]);
    for(let n=0;n<8;n++){
      const x=471+n*14;
      p('#ba855e',[x,104],[x+18,89],[x+20,89],[x+2,104]);
      r('#f9d29a',x+3,102,6,1);
    }
    p('#a77755',[541,88],[540,82],[542,80],[546,80],[548,82],[548,89]);
    r('#f4c387',542,81,4,3);
    r('#ead2a0',540,84,9,2);

    // Wake, kicked-up spray and individual suspended beads.
    p('#24aace',[310,99],[318,98],[322,99],[334,99],[338,97],[348,97],[354,94],[361,96],[371,95],[375,93],[384,95],[401,96],[407,99],[395,99],[393,101],[368,101],[361,103],[337,103],[331,101],[313,102]);
    p('#8ce9e4',[315,98],[326,97],[335,99],[348,97],[357,94],[367,95],[371,91],[372,94],[380,94],[386,90],[386,93],[395,92],[391,95],[402,96],[384,98],[365,98],[356,100],[338,101],[328,99]);
    p('#e0fff1',[338,96],[345,96],[353,92],[357,87],[357,91],[363,88],[361,92],[367,91],[363,95],[352,96],[347,98],[338,98]);
    p('#c1f8e9',[392,94],[398,92],[404,87],[403,91],[409,89],[405,93],[399,95]);
    for(const [x,y,s] of [[348,87,1],[350,81,2],[357,83,1],[405,84,1],[410,80,2],[328,95,1],[452,83,1],[313,61,1]]) {
      e('#9deee6',x,y,s+1,s+1);
      r('#e1fff0',x-1,y-1,1,1);
    }
    glint(g,309,75,2,'#b9faed');
    glint(g,435,49,3,'#e6fff1');
    glint(g,522,75,2,'#e3ffed');
    glint(g,336,18,2,'#c8f6dc');

    // The far runner faces its larger opponent.
    const coral = runner(true);
    g.save();
    g.translate(519,43);
    g.scale(-1,1);
    g.drawImage(coral,0,0);
    g.restore();
    e('#278fbd',442,98,12,2);
    waterOrb(g,447,76,13);

    const blue = runner(false);
    g.drawImage(blue,327,3,102,98);
    // Small broad streaks suggest movement while leaving the title readable.
    p('#b1e9e4',[315,52],[325,51],[336,51],[335,52],[324,53],[316,53]);
    r('#81d5df',319,57,10,1);
    glint(g,424,77,2,'#c2f4e9');
  }
  window.drawHarborBanner = drawHarborBanner;
})();
