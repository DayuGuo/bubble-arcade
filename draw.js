/* Arena rendering. Tile logic and simulation live in game.js. */
(function () {
  'use strict';

  const TILE = 32;
  const art = window.GardenAtlas;
  const caches = new WeakMap();
  const ink = '#23374a';
  const themes = {
    sakura: {wood:'#c99560', woodLight:'#edbd80', woodDark:'#976342', boxInk:'#71534b'},
    harbor: {
      floor: ['#c4dfa9', '#b8d8a0'], rim: ['#afd197', '#a6ca90'], fleck: '#99bc87', light: '#d5e9b9',
      stone: ['#9ab9ad', '#a9c5b9'], stoneLight: '#c5d9c7', stoneMid: '#75978f', stoneDark: '#537775',
      wood: '#d7a15f', woodLight: '#f0c183', woodDark: '#9d6843', boxInk: '#77523e', border: '#4c9ca2'
    },
    garden: {
      floor: ['#bedf95', '#b2d68c'], rim: ['#a6cb7d', '#9dc674'], fleck: '#91b86b', light: '#d3e8aa',
      stone: ['#94bca0', '#9abf9e'], stoneLight: '#bcd6b2', stoneMid: '#749b80', stoneDark: '#507868',
      wood: '#cc9765', woodLight: '#ecc18e', woodDark: '#95694c', boxInk: '#75533e', border: '#72a874'
    },
    market: {
      floor: ['#ebcf9f', '#e2c398'], rim: ['#d8b98e', '#cfae87'], fleck: '#c8a87f', light: '#f4dfb0',
      stone: ['#b7b8a9', '#c6c1ae'], stoneLight: '#dbd3b9', stoneMid: '#988f83', stoneDark: '#766e67',
      wood: '#c88e60', woodLight: '#eab77c', woodDark: '#98603f', boxInk: '#784e3c', border: '#b88069'
    },
    reef: {
      floor:['#f1dfa9','#e8d5a1'],rim:['#e5cd96','#dfc68e'],fleck:'#c9b58b',light:'#fff0c1',
      wood:'#deac75',woodLight:'#f8d594',woodDark:'#a77d5f',boxInk:'#795e4c'
    },
    snow: {
      floor:['#e1f3f1','#d2e8ed'],rim:['#c5e0e5','#bed8e0'],fleck:'#a4bdce',light:'#fffefa',
      wood:'#93b1bf',woodLight:'#d7e8dc',woodDark:'#62829a',boxInk:'#526a80'
    },
    ruins: {
      floor:['#ccc6aa','#c2bba1'],rim:['#beb69e','#b1aa95'],fleck:'#a39d8c',light:'#e5d8b5',
      wood:'#be955c',woodLight:'#e3bd7c',woodDark:'#94714f',boxInk:'#725746'
    },
    orchard: {
      floor:['#cada9b','#bfd694'],rim:['#b5ca87','#afc382'],fleck:'#99b373',light:'#e4e7a9',
      wood:'#d69d60',woodLight:'#f3c681',woodDark:'#ac7650',boxInk:'#80634a'
    },
    lava: {
      floor:['#686375','#605e70'],rim:['#555364','#514e60'],fleck:'#4e4b5b',light:'#817a89',
      wood:'#b4866a',woodLight:'#e4a879',woodDark:'#88614f',boxInk:'#543f42'
    }
  };
  function rect(c, color, x, y, w, h) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }

  // Draw a scanline silhouette, mirrored on both sides of the given bounds.
  function silhouette(c, color, x, y, width, insets) {
    c.fillStyle = color;
    for (let i = 0; i < insets.length; i++) {
      c.fillRect(x + insets[i], y + i, width - 2 * insets[i], 1);
    }
  }

  function hash(x, y) {
    return ((x * 1597334677 ^ y * 3812015801) >>> 0) % 113;
  }

  function flower(c, x, y, shade) {
    rect(c, '#849e6a', x, y + 3, 1, 3);
    rect(c, shade, x, y, 2, 4);
    rect(c, shade, x - 1, y + 1, 4, 2);
    rect(c, '#e9ad5b', x + 1, y + 1, 1, 1);
  }

  function floor(c, t, x, y, n, theme) {
    const alt = (x + y) % 2;
    rect(c, t.floor[alt], 0, 0, TILE, TILE);
    rect(c, t.rim[alt], 0, 29, TILE, 1);
    rect(c, t.rim[alt], 29, 0, 1, TILE);
    const ax = 3 + n % 20, ay = 4 + Math.floor(n / 5) % 17;
    if (n % 3 === 0) {
      rect(c, t.light, ax, ay, 2, 1);
      rect(c, t.fleck, ax + 4, ay + 2, 2, 1);
    }
    if (n % 11 === 0 && ['harbor','garden','orchard'].includes(theme)) {
      rect(c, t.fleck, ax, ay + 3, 4, 1);
      rect(c, t.fleck, ax - 1, ay + 1, 1, 2);
      rect(c, t.fleck, ax + 4, ay, 1, 3);
    }
    if (theme === 'garden' && n % 7 === 2) flower(c, ax, ay, '#f5e3bb');
    if (theme === 'market' && n % 4 === 1) {
      rect(c, t.rim[alt], 0, 14, 29, 1);
      rect(c, t.rim[alt], 13, 15, 1, 14);
    }
    if (theme === 'reef' && n%6===0) {
      rect(c, t.light, ax, ay, 7, 1);
      rect(c, t.rim[alt], ax-2, ay+1, 4, 1);
      rect(c, t.rim[alt], ax+4, ay-1, 3, 1);
    }
    if (theme === 'snow' && n%4===0) {
      rect(c, '#eaf8f7', ax, ay, 7, 1);
      rect(c, '#eaf8f7', ax+2, ay-1, 6, 1);
      rect(c, t.rim[alt], ax+1, ay+2, 3, 1);
    }
    if (theme === 'ruins' && n%3===0) {
      rect(c, t.rim[alt], 0, 12, 9, 1);
      rect(c, t.rim[alt], 8, 11, 5, 1);
      rect(c, t.rim[alt], 13, 8, 1, 3);
    }
    if (theme==='orchard' && n%6===3) {
      rect(c, '#dfc795', ax, ay, 3, 1);
      rect(c, '#edd9ae', ax+1, ay-1, 2, 1);
    }
    if (theme==='lava') {
      rect(c, '#4e4b5c', 2, 2, 2, 2);
      rect(c, '#938590', 2, 2, 1, 1);
      rect(c, '#4e4b5c', 26, 26, 2, 2);
      rect(c, '#938590', 26, 26, 1, 1);
      if(n%3===0) rect(c, t.light, 6, 2, 12, 1);
    }
  }

  function water(c, n) {
    rect(c, '#55a6aa', 0, 0, TILE, TILE);
    rect(c, '#59adb0', n % 12, 4 + n % 6, 11, 1);
    rect(c, '#6bbab9', 2 + n % 11, 13 + n % 7, 8, 1);
    rect(c, '#81c7c2', 5 + n % 8, 14 + n % 7, 3, 1);
    rect(c, '#4c9ca3', 14 + n % 4, 23 + n % 4, 9, 1);
    if (n % 5 === 0) rect(c, '#a6dad0', 15, 7, 3, 1);
    if (n % 7 === 2) {
      rect(c, '#8dcdc5', 5, 20, 4, 1);
      rect(c, '#8dcdc5', 9, 19, 4, 1);
      rect(c, '#b5ddd0', 12, 18, 2, 1);
    }
  }

  function harborFlag(c, right) {
    c.save();
    if (right) { c.translate(30,0); c.scale(-1,1); }
    rect(c, '#447576', 17, 3, 2, 15);
    rect(c, '#eee2ac', 17, 2, 1, 14);
    rect(c, '#a65b4f', 8, 4, 9, 5);
    rect(c, '#ec9176', 6, 4, 10, 3);
    rect(c, '#ffd2a6', 12, 4, 3, 1);
    rect(c, '#dd806a', 9, 7, 7, 1);
    c.restore();
  }

  function quay(c, x, y, w, h, horizontal) {
    rect(c, '#497a75', x, y, w, h);
    rect(c, '#a4b8a0', x, y + 1, w, h - 3);
    rect(c, '#c4d0ae', x, y + 1, w, 1);
    const k = 10;
    if (horizontal) {
      rect(c, '#7e998a', x + k, y + 1, 1, h - 3);
      rect(c, '#d0d5b4', x + k + 1, y + 1, 1, h - 3);
    } else {
      rect(c, '#7e998a', x, y + k, w, 1);
      rect(c, '#d0d5b4', x + 1, y + k + 1, w - 1, 1);
      rect(c, '#c4d0ae', x + 1, y, 1, h);
      rect(c, '#688d80', x + w - 2, y, 1, h);
    }
  }

  function bollard(c, x, y, isCorner) {
    rect(c, '#438f94', x + 1, y + 3, 12, 13);
    rect(c, '#58695d', x, y + 2, 11, 12);
    rect(c, '#6d785f', x + 1, y, 9, 15);
    rect(c, '#a98459', x + 1, y + 2, 9, 11);
    rect(c, '#bc9c6d', x + 1, y + 1, 8, 6);
    rect(c, '#e0bc81', x + 2, y + 1, 7, 3);
    rect(c, '#967446', x + 3, y + 4, 4, 1);
    rect(c, '#846b4f', x + 7, y + 8, 1, 5);
    if (isCorner) {
      rect(c, '#fff0c3', x - 1, y + 7, 12, 2);
      rect(c, '#db9b66', x, y + 9, 10, 1);
    }
  }

  function lifeRing(c, x, y) {
    silhouette(c, '#547b76', x + 1, y + 2, 14, [4,2,1,1,0,0,0,0,1,1,2,4]);
    silhouette(c, '#c86958', x, y, 14, [4,2,1,1,0,0,0,0,1,1,2,4]);
    silhouette(c, '#ef9076', x+1, y, 12, [3,1,1,0,0,0,0,0,1,1,3]);
    rect(c, '#fff0c5', x + 5, y, 4, 3);
    rect(c, '#fff0c5', x, y+4, 3, 3);
    rect(c, '#fff0c5', x+11, y+4, 3, 3);
    rect(c, '#f9e5bd', x+5, y+9, 4, 3);
    silhouette(c, '#637f71', x+4, y+3, 6, [1,0,0,0,0,1]);
    rect(c, '#8ab3a2', x+5,y+5,4,2);
  }

  // Terrain sprites use a two-pixel grid. Adjacent cells of the same shade are
  // painted together so even the dense forest can be cached in a single pass.
  function pixelSprite(c, rows, colors, unit=2) {
    rows.forEach((row,y) => {
      for(let x=0; x<row.length;) {
        const token=row[x];
        let end=x+1;
        while(end<row.length && row[end]===token) end++;
        if(colors[token]) rect(c,colors[token],x*unit,y*unit,(end-x)*unit,unit);
        x=end;
      }
    });
  }

  const coralRows = [
    '.......aa......','...aa..ab..aa..','..acb..ab..ab..','..abb..abc.ab..',
    '.abb..bcbb.ab.a','.ab..acbb..bbcb','..bbacbb..bbcb.','...bbbb..bbcb..',
    '..ddbbb.bbbb...','.ddebabbba..dd.','.ddeebbba.dded.','..deebbba.dedd.',
    '..ggggbbggggg..','.gghhgghhggggg.','...ggggggggg...'
  ];
  const coralColors = [
    {a:'#9a5f66',b:'#df807b',c:'#ffada0',d:'#658d86',e:'#9dc18e',g:'#839598',h:'#afada1'},
    {a:'#775d8d',b:'#af82b1',c:'#d9a7c9',d:'#558e91',e:'#79bcaf',g:'#839598',h:'#afada1'}
  ];
  const spruceRows = [
    '.......a.......','......ada......','.....aeeaa.....','.....dffeba....',
    '....cfffeeba...','...ceebdbbbaa..','.....acdbba....','...acdfedbbba..',
    '..adffeeddbbba.','.aeedeeabbcbbba','....acdbbbbb...','..acdeeddcbbba.',
    '.aeeeddccbbbbba','...aaabtrbaaa..','......ttr......'
  ];
  const spruceColors = {a:'#45657a',b:'#4d7986',c:'#668e95',d:'#a2c7c5',e:'#d3e7df',f:'#f6f5e8',t:'#735e5b',r:'#947761'};
  const iceRows = [
    '...............','.......ba......','...ab..cd......','...bc.abed.a...',
    '..abdcabed.bc..','..cbedabed.bdc.','..cbefcced.bed.','.acbefccedabed.',
    '.acbefccedaced.','..cbedbcedaceda','..acbddbedbcda.','...acbbebbbdda.',
    '.aaddccdccddaa.','..addddddddba..','...aabbbbba....'
  ];
  const iceColors={a:'#789baa',b:'#94c0ce',c:'#b6dfe4',d:'#92b2c5',e:'#ddf4ed',f:'#f5fff6'};
  const columnRows = [
    '...............','..aaaaaaaaaaa..','.abbbccbbbbdda.','.abvvvvbbbbdda.',
    '..abbvbbbbbda..','...avvdddbda...','...avbdbcbda...','...avbdbcbda...',
    '...abbdacbda...','...abbdacbda...','...abbdacbda...','..abbbbbbbbda..',
    '.abbbccbbbbdda.','.abdddddabbdda.','..aaaaaaaaaaa..'
  ];
  const columnColors={a:'#806d59',b:'#c7af80',c:'#ead2a1',d:'#a48c6c',v:'#81956c'};
  const treeRows = [
    '......aaa......','...aaabbbaa....','..abcccbcbbba..','.abceecbcbbdba.',
    '.abccccbcccbbba','abccccbbccecdbb','abccdbbbcccedbb','abcddbbdbccbbdb',
    '.abbbbdbbdbbbda','..abbbdabcbbda.','...aabtdatba...','.....atdta.....',
    '.....attra.....','....atttrra....','...sssssssss...'
  ];
  const treeColors={a:'#4e745a',b:'#79a46c',c:'#9cba74',d:'#628b65',e:'#afd486',t:'#906e52',r:'#b28d63',s:'#a3b37e'};
  const kilnRows = [
    '...aaaa.....aa.','...abda....aba.','...abda....aba.','...abba...abda.',
    '..abbbbbbbbbda.','.abccbbbbbbddda','.abbbbbbbbbddda','.abbaaaaaabddda',
    '.abaaffeeaabdda','.abafegfeaabdda','.abageggfaabdda','.abbbaaaaabbdda',
    '.abbccbdbbbddda','.abbbbbbbbbddda','..aaaaaaaaaaaa.'
  ];
  const kilnColors={a:'#403b49',b:'#776873',c:'#9e8590',d:'#645665',e:'#ffa763',f:'#dd6553',g:'#ffdb76'};

  function peach(c,x,y) {
    rect(c,'#a3654f',x,y+1,5,4);
    rect(c,'#c68165',x+1,y,4,6);
    rect(c,'#f2a483',x+1,y+1,3,4);
    rect(c,'#ffd1a2',x+1,y+1,2,1);
    rect(c,'#537951',x+3,y-2,2,2);
  }

  function orchardTree(c,n) {
    pixelSprite(c,treeRows,treeColors);
    peach(c,6,8);peach(c,19,12);
    if(n%3!==1) peach(c,10,15);
  }

  function terrainFeature(c,theme,n) {
    if(theme==='reef') pixelSprite(c,coralRows,coralColors[n%4===1?1:0]);
    if(theme==='snow') {
      if(n%3===1) pixelSprite(c,iceRows,iceColors);
      else pixelSprite(c,spruceRows,spruceColors);
    }
    if(theme==='ruins') pixelSprite(c,columnRows,columnColors);
    if(theme==='orchard') orchardTree(c,n);
    if(theme==='lava') pixelSprite(c,kilnRows,kilnColors);
  }

  function brickWall(c,n) {
    rect(c,'#827765',0,0,30,30);
    for(let y=0;y<3;y++) {
      const breaks=y%2?[0,6,22,30]:[0,14,30];
      for(let i=1;i<breaks.length;i++) {
        const x=breaks[i-1],w=breaks[i]-x-1;
        rect(c, n%3===i?'#a69d7d':'#b6aa89',x,y*10,w,8);
        rect(c,'#c8bc94',x+1,y*10,w-2,1);
      }
    }
    if(n%3!==1) {
      for(let i=0;i<3;i++) {
        rect(c,'#718568',3+i*2,i*3,2,5);
        rect(c,'#94a47a',2+i*2,i*3+1,2,2);
        rect(c,'#627a62',5+i*2,i*3+3,3,2);
      }
    }
  }

  function magma(c,n) {
    rect(c,'#cc5c4e',0,0,30,30);
    for(let a=0;a<3;a++) {
      const y=4+a*9, x=(n+a*9)%14;
      rect(c,'#e87852',0,y,30,3);
      rect(c,'#f89955',x,y+1,11,2);
      rect(c,'#ffc56d',x+3,y+1,5,1);
      rect(c,'#e87852',x+8,y-1,7,2);
    }
    rect(c,'#985453',n%16,12,8,2);
    rect(c,'#995353',n%16+2,14,4,1);
  }

  function innerLip(c,edges,color,trim,size=4) {
    if(edges.top) {rect(c,color,0,30-size,30,size);rect(c,trim,0,30-size,30,1);}
    if(edges.bottom) {rect(c,color,0,0,30,size);rect(c,trim,0,size-1,30,1);}
    if(edges.left) {rect(c,color,30-size,0,size,30);rect(c,trim,30-size,0,1,30);}
    if(edges.right) {rect(c,color,0,0,size,30);rect(c,trim,size-1,0,1,30);}
  }

  function themeBorder(c,theme,n,edges) {
    const corner=(edges.left || edges.right) && (edges.top || edges.bottom);
    if(theme==='reef') {
      rect(c,'#51b1b3',0,0,30,30);
      for(let i=0;i<3;i++) {
        const x=(n+i*7)%17, y=3+i*10;
        rect(c,'#6ac2bd',x,y,10,1);
        rect(c,'#99d8c8',x+4,y-1,3,1);
      }
      innerLip(c,edges,'#bddbc2','#e3edd0',4);
      if(corner || n%5===0) {
        c.save(); c.translate(6,4); c.scale(.65,.65);
        pixelSprite(c,coralRows,coralColors[1]); c.restore();
      }
    } else if(theme==='snow') {
      rect(c,'#a2c4ce',0,0,30,30);
      rect(c,'#b6d3d8',0,22,30,8);
      innerLip(c,edges,'#e4f3ee','#c3dadb',4);
      if(corner || n%3!==1) pixelSprite(c,spruceRows,spruceColors);
      else {
        silhouette(c,'#d3e6e4',2,17,24,[8,6,4,4,2,1,0]);
        rect(c,'#f0f7ed',9,17,6,1);
      }
    } else if(theme==='ruins') {
      brickWall(c,n);
      innerLip(c,edges,'#918779','#766e60',3);
    } else if(theme==='orchard') {
      rect(c,'#a4bf7c',0,0,30,30);
      if(edges.top || edges.bottom) fence(c,true,edges.top?15:9,n);
      else fence(c,false,edges.left?16:9,n);
      if(corner || n%3===1) orchardTree(c,n);
      else if(n%3===0) flower(c,16,18,'#f9d6bb');
    } else if(theme==='lava') {
      magma(c,n);
      innerLip(c,edges,'#634b54','#934f4f',5);
      if(corner || n%5===1) {
        silhouette(c,'#564450',5,10,15,[5,4,3,1,1,0,0,0,1,3]);
        rect(c,'#80606a',9,12,6,2);
        rect(c,'#eca16a',8,18,3,1);
      }
    }
  }

  function hedge(c, n, garden) {
    silhouette(c, '#567b62', 1, 4, 28, [5,3,2,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,2,3,5]);
    silhouette(c, garden ? '#7fad78' : '#81ab87', 2, 2, 26, [5,3,2,1,1,0,0,0,0,0,0,0,0,0,0,0,0,1,1,2,3,5]);
    rect(c, '#a3c890', 6, 5, 7, 2);
    rect(c, '#91bc86', 4, 8, 6, 3);
    rect(c, '#92bd88', 15, 6, 6, 3);
    rect(c, '#a8cb96', 19, 5, 3, 1);
    rect(c, '#739d78', 9, 16, 8, 2);
    rect(c, '#91b98b', 16, 13, 5, 2);
    rect(c, '#6d9776', 19, 20, 5, 2);
    if (n % 5 === 1) flower(c, 9, 10, '#f6e4b6');
  }

  function fence(c, horizontal, v, n) {
    const line = (x, y, w, h, color) => {
      if (horizontal) rect(c,color,x,y,w,h);
      else rect(c,color,y,x,h,w);
    };
    line(0, v+1, 30, 6, '#925f4b');
    line(0, v+1, 30, 3, '#d99d70');
    line(0, v+1, 30, 1, '#f0bd85');
    line(6, v-2, 5, 13, '#98644c');
    line(6, v-3, 4, 12, '#db9c6f');
    line(6, v-3, 4, 2, '#f4c393');
    if (n % 2) line(8, v+2, 1, 1, '#825d4d');
  }

  function border(c, x, y, cols, rows, n, theme, t) {
    const top = y === 0, bottom = y === rows-1, left = x === 0, right = x === cols-1;
    const corner = (top || bottom) && (left || right);
    if (theme === 'harbor') {
      water(c,n);
      if (top) quay(c, left ? 23 : 0, 23, right || left ? 7 : 30, 7, true);
      if (bottom) quay(c, left ? 23 : 0, 0, right || left ? 7 : 30, 7, true);
      if (left && !corner) quay(c, 23, 0, 7, 30, false);
      if (right && !corner) quay(c, 0, 0, 7, 30, false);
      if (corner) {
        bollard(c,left ? 17 : 3,top ? 12 : 1,true);
        if (top) harborFlag(c, right);
      }
      else if ((top || bottom) && x % 3 === 1) bollard(c,9,top ? 12 : 1,false);
      else if ((left || right) && y % 3 === 2) bollard(c,left ? 14 : 3,7,false);
      if (((top || bottom) && x === 8) || ((left || right) && y === 6)) {
        lifeRing(c, left ? 13 : right ? 2 : 8, top ? 15 : bottom ? 1 : 9);
      }
      return;
    }
    if (theme === 'garden') {
      rect(c, t.border, 0, 0, TILE, TILE);
      hedge(c, n, true);
      if (n % 3 === 0) flower(c, 17, 8, n%2 ? '#ffd9ac' : '#f9dddf');
      return;
    }
    if (theme !== 'market') {
      themeBorder(c,theme,n,{top,bottom,left,right});
      return;
    }
    rect(c, '#dab594', 0, 0, TILE, TILE);
    rect(c, '#d0a88c', 0, 22, 30, 8);
    if (top || bottom) fence(c,true,top ? 17 : 7,n);
    if ((left || right) && !corner) fence(c,false,left ? 17 : 7,n);
    if (corner || ((top || bottom) && x%4 === 2)) {
      rect(c, '#8c6657', 8, 12, 13, 11);
      rect(c, n%2 ? '#d98a73' : '#78ac9a', 6, 8, 17, 7);
      rect(c, '#f5d6aa', 9, 8, 3, 6);
      rect(c, '#f5d6aa', 17, 8, 3, 6);
      rect(c, '#af7f5f', 9, 17, 11, 4);
      rect(c, '#eab784', 10, 17, 9, 1);
    }
  }

  function stone(c, t, n) {
    rect(c, '#8db08c', 4, 23, 24, 5);
    rect(c, t.stoneDark, 1, 5, 27, 18);
    rect(c, t.stoneDark, 3, 3, 23, 23);
    rect(c, t.stoneDark, 5, 2, 19, 25);
    rect(c, t.stoneMid, 3, 13, 23, 11);
    rect(c, t.stoneMid, 5, 24, 19, 1);
    rect(c, t.stone[n%2], 2, 5, 24, 13);
    rect(c, t.stone[n%2], 4, 3, 20, 17);
    rect(c, t.stoneLight, 5, 3, 17, 2);
    rect(c, t.stoneLight, 3, 5, 3, 3);
    rect(c, t.stoneLight, 2, 8, 2, 8);
    rect(c, t.stoneMid, 24, 8, 2, 10);
    rect(c, t.stoneMid, 5, 18, 17, 2);
    rect(c, t.stoneDark, 15, 21, 1, 4);
    rect(c, t.stone[n%2], 16, 21, 1, 3);
    rect(c, t.stone[n%2], 4, 20, 8, 1);
    if (n%3 === 1) {
      rect(c, t.stoneMid, 17, 4, 1, 3);
      rect(c, t.stoneMid, 15, 7, 2, 1);
      rect(c, t.stoneLight, 17, 7, 1, 1);
    } else if (n%3 === 0) {
      rect(c, t.stoneLight, 7, 12, 3, 1);
      rect(c, t.stoneMid, 8, 13, 4, 1);
    }
  }

  function crate(c, t, theme) {
    rect(c, 'rgba(54,64,62,.23)', 4, 24, 24, 4);
    const edge=t.boxInk, wood=t.wood, dark=t.woodDark, light=t.woodLight;
    rect(c, edge, 3, 2, 23, 24);
    rect(c, edge, 2, 4, 25, 20);
    rect(c, dark, 3, 4, 23, 20);
    rect(c, light, 4, 3, 20, 3);
    rect(c, wood, 5, 4, 19, 2);
    rect(c, wood, 4, 8, 21, 15);
    rect(c, dark, 10, 8, 1, 15);
    rect(c, dark, 18, 8, 1, 15);
    rect(c, light, 11, 8, 1, 13);
    rect(c, light, 19, 8, 1, 13);
    rect(c, light, 4, 6, 20, 2);
    rect(c, dark, 4, 8, 20, 1);
    rect(c, light, 3, 9, 2, 12);
    rect(c, dark, 23, 8, 2, 15);
    for (let i=0;i<12;i++) {
      const dx=5+i, dy=20-i;
      rect(c, dark, dx, dy+1, 5, 2);
      rect(c, light, dx, dy, 5, 1);
      rect(c, wood, dx, dy+1, 3, 1);
    }
    rect(c, light, 4, 21, 20, 1);
    rect(c, wood, 4, 22, 20, 2);
    rect(c, dark, 4, 24, 20, 1);
    for (const x of [5,22]) {
      rect(c, edge, x, 6, 1, 1);
      rect(c, edge, x, 22, 1, 1);
    }
    if(theme==='snow') {
      rect(c,'#f3f8ee',4,3,20,2);
      rect(c,'#e4f2eb',4,5,7,2);
      rect(c,'#d8ece8',5,6,2,2);
      rect(c,'#f3f8ee',16,5,6,1);
    } else if(theme==='orchard') {
      rect(c,'#897654',7,8,7,7);
      rect(c,'#e7d59c',7,8,7,6);
      rect(c,'#da906d',9,10,3,3);
      rect(c,'#8ca273',11,9,2,1);
    } else if(theme==='lava') {
      for(const y of [5,20]) {
        rect(c,'#66515b',3,y,23,3);
        rect(c,'#ab8c80',4,y,20,1);
        rect(c,'#dd9f73',5,y+1,1,1);
        rect(c,'#dd9f73',22,y+1,1,1);
      }
    } else if(theme==='reef') {
      rect(c,'#a97d63',4,15,21,2);
      rect(c,'#f0cd93',4,15,21,1);
      rect(c,'#eac68a',17,14,3,3);
    }
  }

  // The crossed braces, riveted steel corners and two short skids distinguish
  // the pushable freight boxes even on the pale snow and dark furnace floors.
  function pushCrate(c,t) {
    const steelDark='#495667',steel='#809199',glint='#dcdfca';
    rect(c,'rgba(50,49,52,.27)',4,24,24,4);
    rect(c,steelDark,4,24,6,3);
    rect(c,steelDark,20,24,6,3);
    rect(c,steel,5,25,4,1);
    rect(c,steel,21,25,4,1);
    rect(c,t.boxInk,2,4,26,19);
    rect(c,t.boxInk,4,2,22,23);
    rect(c,t.woodDark,3,5,23,18);
    rect(c,t.wood,4,4,22,2);
    rect(c,t.woodLight,5,3,20,1);
    rect(c,t.boxInk,5,7,20,1);
    for(const x of [10,17]) rect(c,t.boxInk,x,8,1,13);
    rect(c,t.wood,4,21,22,2);
    rect(c,t.boxInk,4,23,22,1);
    for(const ascending of [false,true]) {
      for(let i=0;i<15;i++) {
        const x=ascending?5+i:19-i,y=6+i;
        rect(c,t.boxInk,x-1,y,6,1);
        rect(c,t.woodLight,x,y,4,1);
        rect(c,t.wood,x+2,y,2,1);
      }
    }
    for(const [x,y,sx,sy] of [[3,3,1,1],[26,3,-1,1],[3,23,1,-1],[26,23,-1,-1]]) {
      c.save(); c.translate(x,y);c.scale(sx,sy);
      rect(c,steelDark,0,0,7,3);rect(c,steelDark,0,0,3,7);
      rect(c,steel,0,0,6,2);rect(c,steel,0,0,2,6);
      rect(c,glint,1,1,2,1);
      rect(c,steelDark,1,2,1,1);
      c.restore();
    }
    rect(c,t.boxInk,14,13,2,2);
    rect(c,glint,14,13,1,1);
  }

  function shadow(c, x, y, width) {
    rect(c,'rgba(51,79,72,.22)',x+2,y,width-4,1);
    rect(c,'rgba(51,79,72,.22)',x,y+1,width,2);
    rect(c,'rgba(51,79,72,.22)',x+2,y+3,width-4,1);
  }

  function balloon(c,bomb,time,reduced) {
    const x=bomb.x*TILE, y=bomb.y*TILE;
    const hot=bomb.timer<.68;
    const stage=reduced?0:Math.floor(time*(hot?12:3))%2;
    const rx=hot?13:12, ry=hot?12+stage:12-stage;
    c.save();c.translate(x,y);
    shadow(c,3,25,26);
    const cy=17+(stage && !hot?1:0);
    art.oval(c,'#427e99',16,cy,rx+1,ry+1);
    art.oval(c,'#b8ebed',16,cy-1,rx,ry);
    art.oval(c,'#65bde1',16,cy,rx-1,ry-1);
    art.oval(c,'#4398cc',17,cy+3,rx-3,ry-5);
    art.oval(c,'rgba(144,217,238,.72)',14,cy-4,rx-4,ry-6);
    rect(c,'#e9fff3',8,cy-7,5,2);rect(c,'#f5fff8',7,cy-5,3,3);
    rect(c,'#c3f4f0',20,cy+6,4,2);rect(c,'#a2dcea',10,cy+7,4,1);
    rect(c,'#457d97',14,cy-ry-3,5,5);rect(c,hot?'#f3ab71':'#74c7d5',14,cy-ry-3,4,3);
    rect(c,hot?'#fff0af':'#d9f5e7',15,cy-ry-3,2,1);
    if(hot){if(stage)art.sparkle(c,'#fff4c4',22,3,2);else rect(c,'#efbb79',21,3,2,1);}
    c.restore();
  }

  function item(c,it,time) {
    const x=it.x*TILE,y=it.y*TILE;
    shadow(c,x+7,y+25,19);
    art.item(c,it.type,x+3,y+2+(time && Math.sin(time*3+it.x*.8)>0?1:0));
  }

  function blastLayer(c,blasts,time) {
    const points=new Set(blasts.map(b=>b.x+','+b.y));
    for(const b of blasts) {
      const x=b.x*TILE+16,y=b.y*TILE+16;
      // Old snapshots do not include ray edges. New snapshots distinguish
      // a true arm from two adjacent, independent detonations.
      const links=Number.isInteger(b.edges)?b.edges:
        [[1,0,1],[0,1,2],[-1,0,4],[0,-1,8]].reduce((mask,[dx,dy,bit])=>
          points.has((b.x+dx)+','+(b.y+dy))?mask|bit:mask,0);
      const decay=b.ttl<.13;
      const swell=b.ttl>.34?1:0;
      rect(c,decay?'rgba(145,228,233,.18)':'rgba(119,205,225,.32)',x-16,y-16,TILE,TILE);
      const foam=(b.x*7+b.y*3+Math.floor(time*17))%5;
      for(const [col,size] of [['#3c96ba',10],['#65c5e6',8],['#adebf0',5],['#f0ffef',3]]) {
        const r=Math.max(1,size-(decay?3:swell));
        art.oval(c,col,x,y,r+1,r);
        if(links&1)rect(c,col,x,y-r+1,16,2*r-1);
        if(links&2)rect(c,col,x-r+1,y,2*r-1,16);
        if(links&4)rect(c,col,x-16,y-r+1,16,2*r-1);
        if(links&8)rect(c,col,x-r+1,y-16,2*r-1,16);
      }
      rect(c,'#edfff4',x-10+foam,y-8,4,2);
      rect(c,'#c6f5f0',x+9,y+5+foam,2,3);
      if(!decay) {rect(c,'#edfef2',x+6+foam,y-11,2,2);rect(c,'#6dc3df',x-10,y+7+foam,2,2);}
    }
  }

  function paintPlayer(c,p,time,game,options) {
    const winner=game.result && game.result.winner===p.team;
    if(!p.alive && !(p.action==='defeat' && p.actionTime>0))return;
    const x=Math.round(p.x*TILE), y=Math.round(p.y*TILE);
    const reduced=options.reducedMotion;
    const walking=p.moving && !p.trapped && !reduced;
    const stride=walking?1+Math.floor(time*10)%2:0;
    let pose=Math.floor((time+p.id*.73)*7)%33===0 && !reduced?'blink':'idle';
    if(p.actionTime>0 && p.action)pose=p.action;
    if(p.trapped)pose='trapped';
    if(winner && p.alive)pose='victory';
    const bob=winner && !reduced?Math.floor(time*4)%2:0;
    c.save();c.translate(x,y);
    shadow(c,-12,8,24);
    if(p.boost>0) {
      rect(c,'#fff2a4',-12,7,5,2);rect(c,'#edc56f',-14,10,6,1);
    }
    if(p.trapped)art.oval(c,'rgba(108,193,217,.55)',0,-7,15.5,19);
    if(p.shield>0){
      art.oval(c,'rgba(125,202,236,.35)',0,-4,16,17);
      for(const [px,py] of [[-15,-9],[13,-10],[-13,3],[11,4]])rect(c,'#b1edf3',px,py,2,4);
      if(!reduced)art.sparkle(c,'#f2ffed',Math.floor(time*4)%2?12:-12,-16,2);
    }
    c.save();
    if(!p.alive)c.globalAlpha=Math.min(1,p.actionTime*3);
    else if(p.immune>0 && !p.trapped && !reduced)c.globalAlpha=Math.floor(time*6)%2?.72:1;
    const dir=pose==='defeat'||pose==='victory'||p.trapped?'down':(p.dir||'down');
    art.character(c,p.id,dir,stride,pose,-16,-32-bob+(pose==='defeat'?3:0));c.restore();
    if(p.trapped) {
      const arcs=[[-6,-26,12,1],[-11,-23,4,1],[-15,-17,2,4],[-16,-12,1,10],[-14,3,2,3],
        [-11,7,3,2],[-6,10,12,1],[10,6,3,2],[14,-6,1,9],[14,-14,1,6],[10,-22,3,2],[7,-24,3,1]];
      for(const [px,py,w,h] of arcs)rect(c,'#a8e8ee',px,py,w,h);
      rect(c,'#f2fff6',-11,-21,4,2);rect(c,'#e7fff0',-13,-19,2,3);
      rect(c,'#355873',-8,12,16,3);rect(c,p.trapped<1.5?'#f39d90':'#a2e5ed',-7,13,Math.ceil(Math.min(1,p.trapped/4.5)*14),1);
    }
    const emote=options.emotes?.[p.id];
    if(emote)art.emote(c,emote,8,-30);
    c.restore();
  }

  function dockStamp(c,t) {
    // A weathered anchor painted on the central harbor paving.
    const shade=t.rim[0];
    rect(c,shade,13,5,5,1);
    rect(c,shade,12,6,2,3);
    rect(c,shade,17,6,2,3);
    rect(c,shade,13,9,5,1);
    rect(c,shade,15,10,2,13);
    rect(c,shade,11,12,10,2);
    rect(c,shade,7,16,2,4);
    rect(c,shade,9,19,3,2);
    rect(c,shade,11,21,4,2);
    rect(c,shade,17,21,4,2);
    rect(c,shade,20,19,3,2);
    rect(c,shade,22,16,2,4);
    rect(c,shade,14,23,4,1);
  }

  function drawTerrain(c,tiles,key,left,top) {
    const t=themes[key], rows=tiles.length,cols=tiles[0].length;
    const spring=key==='sakura';
    if(spring) art.courtyard(c,c.canvas.width,c.canvas.height,left,top,TILE,rows);
    const stamp=document.createElement('canvas');
    stamp.width=stamp.height=30;
    const tile=stamp.getContext('2d');
    for(let y=0;y<rows;y++) for(let x=0;x<cols;x++) {
      const n=hash(x,y),value=tiles[y][x],exterior=x===0||y===0||x===cols-1||y===rows-1;
      const px=left+x*TILE,py=top+y*TILE;
      if(spring) {
        if(exterior)continue;
        art.grass(c,px,py,(x+y)%2,n);
        if(value==='#') art.stone(c,n%2,px,py);
        if(value==='+') {
          if(n%4<2)art.bush(c,n%2,px,py);
          else art.wood(c,false,px,py);
        }
        continue;
      }
      tile.clearRect(0,0,30,30);
      floor(tile,t,x,y,n,key);
      if(key==='harbor' && x===Math.floor(cols/2) && y===Math.floor(rows/2))dockStamp(tile,t);
      if(value==='#') {
        if(exterior)border(tile,x,y,cols,rows,n,key,t);
        else if(key==='garden' && n%3!==0)hedge(tile,n,true);
        else if(t.stone)stone(tile,t,n);
        else terrainFeature(tile,key,n);
      } else if(value==='+')crate(tile,t,key);
      // Preserve each original sprite at its authored density. Extend the
      // last ground pixels to pad heritage tiles to the common 32px grid.
      c.drawImage(stamp,px,py);
      c.drawImage(stamp,29,0,1,30,px+30,py,2,30);
      c.drawImage(stamp,0,29,30,1,px,py+30,30,2);
      c.drawImage(stamp,29,29,1,1,px+30,py+30,2,2);
    }
  }

  function drawBoard(canvas,game,options={}) {
    if(!canvas || !game?.tiles?.length)return;
    const tiles=game.tiles,requested=options.map||game.map||'sakura';
    const key=Object.hasOwn(themes,requested)?requested:'sakura';
    const left=key==='sakura'?16:0,top=key==='sakura'?24:0,bottom=key==='sakura'?10:0;
    const width=left*2+tiles[0].length*TILE,height=top+tiles.length*TILE+bottom;
    let cache=caches.get(canvas);
    if(!cache) {
      cache={terrain:document.createElement('canvas'),pushSprite:document.createElement('canvas'),key:''};
      caches.set(canvas,cache);
    }
    if(canvas.width!==width || canvas.height!==height){canvas.width=width;canvas.height=height;}
    canvas.style.imageRendering='pixelated';
    const signature=key+'_'+tiles.map(row=>typeof row==='string'?row:row.join('')).join('|');
    if(cache.key!==signature) {
      const fixedLayout=signature.replace(/X/g,'.');
      if(cache.fixedLayout!==fixedLayout) {
        cache.terrain.width=width;cache.terrain.height=height;
        drawTerrain(cache.terrain.getContext('2d'),tiles,key,left,top);
        cache.fixedLayout=fixedLayout;
      }
      if(cache.pushTheme!==key) {
        cache.pushSprite.width=cache.pushSprite.height=TILE;
        const sprite=cache.pushSprite.getContext('2d');
        if(key==='sakura')art.wood(sprite,true);else pushCrate(sprite,themes[key]);
        cache.pushTheme=key;
      }
      cache.pushables=[];
      for(let y=0;y<tiles.length;y++)for(let x=0;x<tiles[y].length;x++)
        if(tiles[y][x]==='X')cache.pushables.push({x,y});
      cache.key=signature;
    }
    const c=canvas.getContext('2d');
    c.imageSmoothingEnabled=false;c.drawImage(cache.terrain,0,0);
    const time=options.reducedMotion?0:Number.isFinite(options.time)?options.time:performance.now()/1000;
    c.save();c.translate(left,top);
    for(const box of cache.pushables) {
      const slide=game.pushes?.find(p=>p.x===box.x&&p.y===box.y&&p.ttl>0&&p.duration>0);
      let x=box.x,y=box.y;
      if(slide) {
        const remaining=Math.min(1,slide.ttl/slide.duration);
        x+=(slide.fromX-x)*remaining;y+=(slide.fromY-y)*remaining;
      }
      c.drawImage(cache.pushSprite,Math.round(x*TILE),Math.round(y*TILE));
    }
    for(const it of game.items||[])item(c,it,time);
    for(const b of game.bombs||[])balloon(c,b,time,options.reducedMotion);
    if(game.blasts?.length)blastLayer(c,game.blasts,time);
    const players=(game.players||[]).slice().sort((a,b)=>a.y-b.y);
    for(const player of players)paintPlayer(c,player,time,game,options);
    c.restore();
  }

  function drawPortrait(canvas,id,opts={}) {
    if(!canvas)return;
    if(canvas.width===300 && canvas.height===150)canvas.width=canvas.height=40;
    const w=canvas.width,h=canvas.height,c=canvas.getContext('2d');
    c.clearRect(0,0,w,h);
    if(opts.background)rect(c,opts.background,0,0,w,h);
    const scale=opts.face?Math.min(w/31,h/31):Math.min(w/32,h/44);
    art.character(c,id,opts.dir||'down',0,opts.blink?'blink':'idle',(w-32*scale)/2,
      opts.face?-4*scale:(h-44*scale)/2-2*scale,Math.round(32*scale),Math.round(48*scale));
    canvas.style.imageRendering='pixelated';
  }

  function drawItemIcon(canvas,type) {
    if(!canvas)return;
    if(canvas.width===300 && canvas.height===150)canvas.width=canvas.height=26;
    const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height,size=Math.min(w,h);
    c.clearRect(0,0,w,h);art.item(c,type,(w-size)/2,(h-size)/2,size,size);
    canvas.style.imageRendering='pixelated';
  }

  const thumbCache=new Map();
  const skylines={
    harbor:['#7ccce4','#d6eee0','#78bdb2','#57a8a8','#44a7b3'],
    garden:['#a8dace','#f2efd4','#b4cc92','#8fae79','#85af75'],
    market:['#f3b78d','#fff0c3','#dca882','#c48e73','#dfb381'],
    reef:['#86daca','#d6f3d6','#65c1bd','#55aaa9','#e2cc9a'],
    snow:['#a2d7e8','#f9f7e9','#a4c4d1','#7ea1b7','#d8ece8'],
    ruins:['#e7cca8','#fff0c4','#bcb295','#a19e85','#c0b895'],
    orchard:['#f4d2aa','#fff0cc','#b8c692','#97ac77','#b4c883'],
    lava:['#79596d','#ffbd80','#66526a','#4e4659','#bd6052']
  };

  function crateStamp(c,x,y,scale,key) {
    c.save();c.translate(x,y);c.scale(scale,scale);crate(c,themes[key],key);c.restore();
  }

  function marketStall(c,x,y) {
    rect(c,'#71564a',x+3,y+8,2,16);
    rect(c,'#71564a',x+23,y+8,2,16);
    rect(c,'#7a594a',x,y+17,27,9);
    rect(c,'#bc8b68',x+1,y+18,25,5);
    rect(c,'#dfa973',x+2,y+18,22,1);
    rect(c,'#c06d61',x,y+3,27,6);
    rect(c,'#e89676',x+2,y+1,23,5);
    for(const sx of [3,10,17]) {
      rect(c,'#f7db9f',x+sx,y+1,4,5);
      rect(c,'#f1c18e',x+sx-1,y+6,5,4);
    }
    for(const sx of [3,8,13,18]) {
      rect(c,sx%2?'#e9a961':'#8ca56f',x+sx,y+14,4,2);
      rect(c,'#fcda9a',x+sx+1,y+13,2,1);
    }
  }

  function drawPostcard(c,key) {
    if(key==='sakura'){
      rect(c,'#e5e3c9',0,0,72,44);
      art.oval(c,'#f7cda1',49,11,6,6);
      art.poly(c,'#a6b7a1',[[0,21],[12,14],[22,16],[34,6],[42,10],[57,19],[72,15],[72,27],[0,27]]);
      rect(c,'#a8bf86',0,24,72,20);rect(c,'#87bab4',0,32,72,12);
      art.shrine(c,27,12,.5);art.bridge(c,24,35,26,.85);art.tree(c,9,35,.53,false,4);
      art.tree(c,70,34,.42,false,6);return;
    }
    const [sky,sun,distant,near,ground]=skylines[key];
    rect(c,sky,0,0,72,44);
    silhouette(c,sun,51,3,10,[3,1,1,0,0,0,0,1,1,3]);
    if(key!=='reef' && key!=='lava') {
      rect(c,'rgba(255,255,240,.55)',5,9,14,2);
      rect(c,'rgba(255,255,240,.55)',9,7,7,2);
      rect(c,'rgba(255,255,240,.38)',30,6,9,1);
    }
    for(let x=0;x<72;x+=2) {
      const ridge=Math.round(16+5*Math.sin(x*.095+.2)+3*Math.sin(x*.2));
      const hill=Math.round(23+3*Math.sin(x*.12-2));
      rect(c,distant,x,ridge,2,40-ridge);
      rect(c,near,x,hill,2,40-hill);
    }
    rect(c,ground,0,30,72,14);
    if(key==='harbor') {
      for(let i=0;i<9;i++) rect(c,'#9ad7ca',(i*17)%66,31+(i*7)%12,4,1);
      rect(c,'#625b52',35,34,37,3);
      rect(c,'#c29065',35,33,37,2);
      for(const x of [39,54,69]) rect(c,'#796e57',x,35,2,7);
      rect(c,'#5d7a7c',16,12,7,18);
      rect(c,'#f6e8c3',16,13,6,16);
      rect(c,'#d37e69',16,17,6,4);
      rect(c,'#567e82',15,10,9,3);
      rect(c,'#f3cc8e',17,8,5,3);
      rect(c,'#d68065',16,6,7,2);
      rect(c,'#d68065',18,4,3,2);
    } else if(key==='market') {
      marketStall(c,7,14);
      crateStamp(c,42,26,.45,key);crateStamp(c,53,28,.5,key);
      rect(c,'#e8be86',0,40,72,2);
    } else if(key==='garden') {
      rect(c,'#a0bf85',0,26,72,18);
      rect(c,'#bdad88',29,29,14,15);
      rect(c,'#d0bc91',26,36,20,8);
      rect(c,'#e2cda2',27,39,18,1);
      for(const x of [4,14,48,59]) {
        c.save();c.translate(x,23+(x%4)); c.scale(.45,.45); hedge(c,x,true); c.restore();
      }
      for(const x of [5,12,19,48,53,64]) flower(c,x,33+x%3,x%2?'#f2b3a6':'#f7db9e');
      rect(c,'#7e956e',22,20,2,15);rect(c,'#7e956e',45,20,2,15);
      rect(c,'#6f916e',24,18,21,3);rect(c,'#c2cf91',26,17,17,2);
      flower(c,27,15,'#f4baaa'); flower(c,40,17,'#f1cf9f');
    } else if(key==='reef') {
      rect(c,'#b4d8bb',0,29,72,2);
      for(const x of [7,13,51,60]) {
        rect(c,'#caeee0',x,7+x%10,2,2);
        rect(c,'#8ecfc5',x+2,8+x%10,1,1);
      }
      c.save();c.translate(8,9);pixelSprite(c,coralRows,coralColors[0]);c.restore();
      c.save();c.translate(45,20);pixelSprite(c,coralRows,coralColors[1],1);c.restore();
      rect(c,'#eeb181',39,10,7,3); rect(c,'#f7c791',41,9,4,1);
      rect(c,'#ce8b76',37,9,2,5);rect(c,'#586e71',44,10,1,1);
    } else if(key==='snow') {
      c.save();c.translate(4,13);pixelSprite(c,spruceRows,spruceColors);c.restore();
      c.save();c.translate(24,16);pixelSprite(c,spruceRows,spruceColors,1);c.restore();
      for(let i=0;i<12;i++) rect(c,'#b77769',52-i,18+i,2*i+1,1);
      for(let i=0;i<9;i++) rect(c,'#e4a17e',51-i,21+i,i+1,1);
      for(let i=0;i<5;i++) rect(c,'#735c65',52-i,25+i,2*i+1,1);
      rect(c,'#b9d5d6',40,30,25,2);
    } else if(key==='ruins') {
      c.save();c.translate(7,11);pixelSprite(c,columnRows,columnColors);c.restore();
      c.save();c.translate(36,11);pixelSprite(c,columnRows,columnColors);c.restore();
      rect(c,'#927e64',9,8,54,6);
      rect(c,'#cdb68a',9,7,54,4);
      rect(c,'#e2cba1',11,7,49,1);
      for(const x of [12,15,18]) rect(c,'#8ca372',x,8+(x%4),2,5);
      rect(c,'#9b9278',7,40,57,2);
    } else if(key==='orchard') {
      for(const x of [7,45]) {
        c.save();c.translate(x,8+x%5);orchardTree(c,x);c.restore();
      }
      rect(c,'#987b60',0,30,72,2);
      for(const x of [2,14,29,44,58,69]) {
        rect(c,'#ac8b65',x,27,2,9);rect(c,'#e5bf82',x,27,2,2);
      }
      flower(c,20,37,'#f5cdb1');flower(c,51,36,'#f6d0bd');
    } else if(key==='lava') {
      for(let i=0;i<9;i++) rect(c,'#f59a65',i*17%66,32+i*5%12,6,1);
      for(const x of [10,14,44,47]) {
        const y=4+x%7;
        rect(c,'#947789',x,y,4,3);
        rect(c,'#a9848b',x-2,y-2,4,2);
      }
      c.save();c.translate(1,14);pixelSprite(c,kilnRows,kilnColors);c.restore();
      c.save();c.translate(40,18);pixelSprite(c,kilnRows,kilnColors,1);c.restore();
      rect(c,'#4a4554',0,40,34,4);rect(c,'#655361',34,42,17,2);
    }
  }

  function drawMapThumb(canvas,key) {
    if(!canvas) return;
    key=Object.hasOwn(themes,key)?key:'sakura';
    if(!thumbCache.has(key)) {
      const art=canvas.ownerDocument.createElement('canvas');
      art.width=72;art.height=44;
      drawPostcard(art.getContext('2d'),key);
      thumbCache.set(key,art);
    }
    const ctx=canvas.getContext('2d');
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(thumbCache.get(key),0,0,canvas.width,canvas.height);
    canvas.style.imageRendering='pixelated';
  }

  window.BubbleArt={drawBoard,drawPortrait,drawMapThumb,drawItemIcon};
}());
