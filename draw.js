/* Original pixel art for the arena and its four little navigators. */
(function () {
  'use strict';

  const TILE = 30;
  const caches = new WeakMap();
  const ink = '#23374a';
  const themes = {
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
  const suits = [
    {edge:'#234e86', dark:'#306bb1', mid:'#4d99e5', bright:'#86c5ff', pale:'#c7ecff', mark:'#ffe3a1', hair:'#74513e', skin:'#ffd6a1'},
    {edge:'#1d5e64', dark:'#218580', mid:'#3db5a7', bright:'#84dcca', pale:'#cefae2', mark:'#d8f69a', hair:'#584840', skin:'#f4c493'},
    {edge:'#874455', dark:'#bc536a', mid:'#e37684', bright:'#ffa5a3', pale:'#ffdfc7', mark:'#ffedaa', hair:'#724637', skin:'#ffd2a2'},
    {edge:'#815030', dark:'#b97336', mid:'#e8a34d', bright:'#ffcd7c', pale:'#fff0ba', mark:'#9cdddb', hair:'#65473e', skin:'#dfac83'}
  ];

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

  function visorEmblem(c, id, p) {
    if (id===0) {
      rect(c, p.dark, 13, 4, 5, 4);
      rect(c, p.pale, 15, 3, 2, 5);
      rect(c, p.pale, 13, 5, 6, 1);
    } else if (id===1) {
      rect(c, p.edge, 15, 0, 2, 5);
      rect(c, '#70aa73', 11, 0, 4, 2);
      rect(c, '#9dd78b', 11, 0, 2, 1);
      rect(c, '#4b936c', 13, 2, 3, 1);
      rect(c, p.pale, 17, 4, 2, 2);
    } else if (id===2) {
      rect(c, p.edge, 4, 2, 4, 5);
      rect(c, p.edge, 23, 2, 4, 5);
      rect(c, p.mid, 5, 2, 2, 3);
      rect(c, p.mid, 24, 2, 2, 3);
      rect(c, p.pale, 6, 3, 1, 1);
      rect(c, p.pale, 24, 3, 1, 1);
    } else {
      rect(c, p.edge, 7, 5, 17, 3);
      rect(c, '#775d47', 10, 4, 5, 5);
      rect(c, '#775d47', 17, 4, 5, 5);
      rect(c, '#8fcecf', 11, 5, 3, 3);
      rect(c, '#8fcecf', 18, 5, 3, 3);
      rect(c, '#d8edce', 11, 5, 2, 1);
      rect(c, '#d8edce', 18, 5, 2, 1);
    }
  }

  // Character coordinate space is 30×30, with a slightly oversized hood and short feet.
  function navigator(c,id,dir,step,blink) {
    id = ((id || 0) % 4 + 4) % 4;
    const p = suits[id];
    const side = dir === 'left' ? -1 : dir === 'right' ? 1 : 0;
    const back = dir==='up';
    const leftFoot = step===1 ? -1 : 0, rightFoot = step===2 ? -1 : 0;
    rect(c, ink, 8, 25+leftFoot, 6, 4);
    rect(c, ink, 17, 25+rightFoot, 6, 4);
    rect(c, p.edge, 8, 26+leftFoot, 5, 2);
    rect(c, p.edge, 18, 26+rightFoot, 5, 2);
    rect(c, p.pale, 8, 27+leftFoot, 4, 1);
    rect(c, p.pale, 19, 27+rightFoot, 3, 1);
    rect(c, ink, 8, 18, 15, 8);
    rect(c, ink, 10, 24, 11, 3);
    rect(c, p.dark, 9, 19, 13, 6);
    rect(c, p.mid, 11, 20, 9, 5);
    rect(c, p.bright, 12, 21, 6, 2);
    rect(c, p.edge, 11, 25, 8, 1);
    rect(c, ink, 5, 20+leftFoot, 5, 5);
    rect(c, ink, 21, 20+rightFoot, 5, 5);
    rect(c, p.mid, 6, 20+leftFoot, 3, 4);
    rect(c, p.mid, 22, 20+rightFoot, 3, 4);
    rect(c, p.skin, 6, 23+leftFoot, 3, 1);
    rect(c, p.skin, 22, 23+rightFoot, 3, 1);
    if (!back) {
      rect(c, '#f2dcad', 11, 20, 8, 2);
      rect(c, p.mark, 17, 22, 2, 2);
    } else {
      rect(c, p.edge, 11, 20, 9, 5);
      rect(c, p.bright, 12, 21, 7, 2);
    }
    const bob=step===2 ? -1 : 0;
    c.save(); c.translate(0,bob);
    silhouette(c, ink, 3, 1, 25, [8,5,4,3,2,1,1,0,0,0,0,0,0,0,1,1,2,3,4,6,8]);
    silhouette(c, p.edge, 4, 2, 23, [7,4,3,2,1,1,0,0,0,0,0,0,0,0,1,2,3,4,7]);
    silhouette(c, p.mid, 5, 2, 21, [6,3,2,1,1,0,0,0,0,0,0,0,0,1,1,2,3,5]);
    rect(c,p.bright,10,3,9,2);
    rect(c,p.bright,7,5,5,2);
    rect(c,p.pale,8,5,3,1);
    rect(c,p.bright,6,7,2,2);
    rect(c,p.dark,23,6,2,10);
    rect(c,p.edge,24,11,2,5);
    if (back) {
      rect(c,p.bright,10,6,3,5);
      rect(c,p.dark,7,15,16,2);
      rect(c,p.edge,11,18,9,1);
      visorEmblem(c,id,p);
      c.restore(); return;
    }
    visorEmblem(c,id,p);
    const fx=7+side;
    silhouette(c,p.edge,fx-1,9,19,[4,2,1,0,0,0,0,1,2,3,5]);
    silhouette(c,'#cc916d',fx,10,17,[3,1,0,0,0,0,0,1,2,4]);
    silhouette(c,p.skin,fx,10,17,[4,2,1,0,0,0,0,1,3]);
    rect(c,p.hair,fx+3,10,10,1);
    rect(c,p.hair,fx+2,11,3,1);
    rect(c,p.hair,fx+6,11,3,1);
    rect(c,p.hair,fx+10,11,1,2);
    const eyes = side === -1 ? [fx+2,fx+8] : side === 1 ? [fx+6,fx+12] : [fx+3,fx+11];
    eyes.forEach((x) => {
      rect(c,'#483d3f',x,blink ? 15 : 13,2,blink ? 1 : 4);
      if (!blink) rect(c,'#fff4d1',x,13,1,1);
    });
    rect(c,'#eaaa86',fx+1,16,2,1);
    rect(c,'#eaaa86',fx+13,16,2,1);
    const mouth=fx+7+side*2;
    rect(c,'#a46c5d',mouth,17,3,1);
    rect(c,p.bright,4,11,2,4);
    c.restore();
  }

  function shadow(c, x, y, width) {
    rect(c,'rgba(51,79,72,.22)',x+2,y,width-4,1);
    rect(c,'rgba(51,79,72,.22)',x,y+1,width,2);
    rect(c,'rgba(51,79,72,.22)',x+2,y+3,width-4,1);
  }

  function balloon(c, bomb, time) {
    const hot=bomb.timer<0.7;
    const beat=hot && Math.floor(time*10)%2===1;
    c.save(); c.translate(bomb.x*TILE,bomb.y*TILE);
    shadow(c,4,23,23);
    if (beat) c.translate(0,-1);
    silhouette(c,'#245875',3,5,24,[8,6,4,3,2,1,1,0,0,0,0,0,0,0,1,1,2,3,4,6,8]);
    silhouette(c,'#35a2cf',4,6,22,[7,5,3,2,1,1,0,0,0,0,0,0,0,1,1,2,3,5,7]);
    silhouette(c,'#6ed6e5',5,6,19,[6,4,3,2,1,1,0,0,0,0,0,0,1,1,2,3,5]);
    rect(c,'#a1edf0',7,11,4,5);
    rect(c,'#e7fff2',8,10,4,2);
    rect(c,'#effff7',7,12,2,2);
    rect(c,'#a1edf0',12,8,3,1);
    rect(c,'#2787b5',12,23,9,1);
    rect(c,beat ? '#ffce79' : '#28759a',13,3,4,4);
    rect(c,beat ? '#ffedaa' : '#a7ecde',12,3,5,1);
    c.restore();
  }

  function item(c,it,time) {
    c.save(); c.translate(it.x*TILE,it.y*TILE);
    shadow(c,7,22,16);
    c.translate(0,Math.sin(time*3+it.x*.8)>0?0:1);
    const type = it.type;
    const color = type==='power' ? '#ecaa67' : type==='speed' ? '#8dbe83' : '#75c6d0';
    silhouette(c,'#496d65',5,5,20,[4,2,1,0,0,0,0,0,0,0,0,0,0,1,2,4]);
    silhouette(c,color,6,5,18,[4,2,1,0,0,0,0,0,0,0,0,0,1,2,4]);
    rect(c,'#ecf2cb',8,7,13,1);
    if(type==='power') {
      rect(c,'#aa633e',13,7,5,3);
      rect(c,'#fff2b5',14,8,3,3);
      silhouette(c,'#9b603d',10,11,10,[3,2,1,0,0,0,1]);
      rect(c,'#f4c66c',12,13,6,3);
      rect(c,'#fff2b5',12,12,2,2);
    } else if(type==='speed') {
      rect(c,'#48735b',10,10,5,6);
      rect(c,'#48735b',9,15,12,3);
      rect(c,'#f4f1ca',11,10,3,5);
      rect(c,'#d1e4b4',13,13,5,3);
      rect(c,'#f3f0d5',10,16,10,1);
    } else {
      silhouette(c,'#477d8a',10,8,10,[4,3,2,1,0,0,0,1,2,3]);
      silhouette(c,'#9be0de',11,9,8,[3,2,1,0,0,0,1]);
      rect(c,'#edffed',12,12,2,2);
    }
    c.restore();
  }

  function blastLayer(c,blasts,time) {
    const points=new Set(blasts.map(b => b.x+','+b.y));
    for(const b of blasts) {
      const near=(dx,dy)=>points.has((b.x+dx)+','+(b.y+dy));
      const x=b.x*TILE+15, y=b.y*TILE+15;
      const north=near(0,-1),south=near(0,1),west=near(-1,0),east=near(1,0);
      const small=b.ttl<.12 ? 1 : 0;
      const sparkle=(b.x+b.y+Math.floor(time*12))%5;
      const layers=[['#299cc1',9],['#59d2e4',7],['#a8eff1',4],['#edfff5',2]];
      for(const [color,size] of layers) {
        const r=Math.max(1,size-small);
        rect(c,color,x-r+2,y-r,r*2-3,r*2+1);
        rect(c,color,x-r,y-r+2,r*2+1,r*2-3);
        if(north) rect(c,color,x-r+1,y-15,r*2-1,15);
        if(south) rect(c,color,x-r+1,y,r*2-1,15);
        if(west) rect(c,color,x-15,y-r+1,15,r*2-1);
        if(east) rect(c,color,x,y-r+1,15,r*2-1);
      }
      rect(c,'#e5fff7',x-8+sparkle,y-7,3,1);
      rect(c,'#74d6dc',x+7,y+6+sparkle,2,2);
    }
  }

  function trappedBubble(c,front) {
    if(!front) {
      c.globalAlpha=.50;
      silhouette(c,'#71cedd',0,0,30,[10,7,5,4,3,2,2,1,1,1,0,0,0,0,0,0,0,0,0,1,1,1,2,2,3,4,5,7,10]);
      c.globalAlpha=1;
      return;
    }
    const arcs=[[9,0,12,1],[6,1,4,1],[3,4,2,2],[1,7,2,3],[0,10,1,10],[1,20,2,3],[4,25,2,2],[8,27,5,1],[10,28,10,1],[21,26,4,1],[26,22,2,3],[28,18,1,5],[29,10,1,9],[25,3,2,3],[21,1,3,1]];
    for(const [x,y,w,h] of arcs) rect(c,'#76d9e2',x,y,w,h);
    rect(c,'#effff9',5,5,4,2);
    rect(c,'#effff9',4,7,2,3);
    rect(c,'#c7ffff',10,3,4,1);
    rect(c,'#c7ffff',23,23,3,2);
  }

  function directionOf(player) {
    const d=player.dir;
    if(typeof d === 'string') return d;
    if(d && d.x) return d.x>0?'right':'left';
    if(d && d.y) return d.y>0?'down':'up';
    return 'down';
  }

  function paintPlayer(c,p,time,cache) {
    if(!p.alive) return;
    const before=cache.tracking.get(p.id);
    const dx=before ? p.x-before.x : 0,dy=before ? p.y-before.y : 0;
    const moving=Math.abs(dx)+Math.abs(dy)>.001;
    const lastMove=moving ? time : before ? before.lastMove : -1;
    cache.tracking.set(p.id,{x:p.x,y:p.y,lastMove});
    const walking=p.moving || (time-lastMove<.12 && time>=lastMove);
    const stride=walking && !p.trapped ? Math.floor(time*10)%3 : 0;
    const blink=Math.floor((time+p.id*1.19)*8)%35===0;
    c.save(); c.translate(Math.round(p.x*TILE)-15,Math.round(p.y*TILE)-16);
    shadow(c,4,26,23);
    if(p.trapped) trappedBubble(c,false);
    c.save();
    if (p.immune>0 && Math.floor(time*11)%2===1) c.globalAlpha=.65;
    navigator(c,p.id,directionOf(p),stride,blink);
    c.restore();
    if(p.trapped) {
      trappedBubble(c,true);
      rect(c,'#355873',8,28,15,3);
      rect(c,p.trapped<1.5 ? '#f39880' : '#a2e5ed',9,29,Math.ceil(Math.min(1,p.trapped/4.5)*13),1);
    }
    if(cache.twoPlayers && !p.bot) {
      // Mark both local humans, even when the heads turn and obscure their crests.
      rect(c,ink,0,-4,12,8);
      rect(c,p.id===0?'#88d9ff':'#ffe2a0',1,-3,10,6);
      c.save(); c.translate(3,-2);
      const glyph = p.id===0 ? ['xx..x.','x.x.x.','xx..x.','x...x.','x..xxx'] : ['xx.xxx','x.x..x','xx.xxx','x..x..','x..xxx'];
      pixelSprite(c,glyph,{x:ink},1); c.restore();
    }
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

  function drawTerrain(c,tiles,key) {
    const t = themes[key];
    const rows = tiles.length, cols = tiles[0].length;
    for(let y=0;y<rows;y++) for(let x=0;x<cols;x++) {
      const n=hash(x,y), value=tiles[y][x];
      c.save(); c.translate(x*TILE,y*TILE);
      floor(c,t,x,y,n,key);
      if(key==='harbor' && x===Math.floor(cols/2) && y===Math.floor(rows/2)) dockStamp(c,t);
      if(value==='#') {
        if(x===0 || y===0 || x===cols-1 || y===rows-1) border(c,x,y,cols,rows,n,key,t);
        else if(key==='garden' && n%3!==0) hedge(c,n,true);
        else if(t.stone) stone(c,t,n);
        else terrainFeature(c,key,n);
      } else if(value==='+') crate(c,t,key);
      c.restore();
    }
  }

  function drawBoard(canvas,game,options={}) {
    if(!canvas || !game || !game.tiles || !game.tiles.length) return;
    const tiles=game.tiles;
    const width=tiles[0].length*TILE,height=tiles.length*TILE;
    let cache=caches.get(canvas);
    if(!cache) {
      const terrain=canvas.ownerDocument.createElement('canvas');
      cache={terrain,pushSprite:canvas.ownerDocument.createElement('canvas'),tracking:new Map(),key:''};
      caches.set(canvas,cache);
    }
    if(canvas.width!==width || canvas.height!==height) {
      canvas.width=width;canvas.height=height;
    }
    canvas.style.imageRendering='pixelated';
    const requested=options.map || game.map || 'harbor';
    const key=Object.hasOwn(themes,requested)?requested:'harbor';
    const signature=key+'_'+tiles.map(row=>typeof row==='string'?row:row.join('')).join('|');
    if(cache.key!==signature) {
      // The moving crate layer leaves the cached floor intact while a box slides.
      const fixedLayout=signature.replace(/X/g,'.');
      if(cache.fixedLayout!==fixedLayout) {
        cache.terrain.width=width;cache.terrain.height=height;
        drawTerrain(cache.terrain.getContext('2d'),tiles,key);
        cache.fixedLayout=fixedLayout;
      }
      if(cache.pushTheme!==key) {
        cache.pushSprite.width=TILE;cache.pushSprite.height=TILE;
        pushCrate(cache.pushSprite.getContext('2d'),themes[key]);
        cache.pushTheme=key;
      }
      cache.pushables=[];
      for(let y=0;y<tiles.length;y++) for(let x=0;x<tiles[y].length;x++)
        if(tiles[y][x]==='X') cache.pushables.push({x,y});
      cache.key=signature;
    }
    if(cache.game!==game) {
      cache.game=game;
      cache.tracking.clear();
      cache.twoPlayers=(game.players || []).filter(p=>!p.bot).length===2;
    }
    const c=canvas.getContext('2d');
    c.imageSmoothingEnabled=false;
    c.drawImage(cache.terrain,0,0);
    const time=Number.isFinite(options.time)?options.time:performance.now()/1000;
    for(const box of cache.pushables) {
      const slide=game.pushes?.find(p=>p.x===box.x && p.y===box.y && p.ttl>0 && p.duration>0);
      let x=box.x,y=box.y;
      if(slide) {
        const remaining=Math.min(1,slide.ttl/slide.duration);
        x+=(slide.fromX-x)*remaining;
        y+=(slide.fromY-y)*remaining;
      }
      c.drawImage(cache.pushSprite,Math.round(x*TILE),Math.round(y*TILE));
    }
    for(const it of game.items || []) item(c,it,time);
    for(const b of game.bombs || []) balloon(c,b,time);
    if(game.blasts && game.blasts.length) blastLayer(c,game.blasts,time);
    const players=(game.players || []).slice().sort((a,b)=>a.y-b.y);
    for(const p of players) paintPlayer(c,p,time,cache);
  }

  function drawPortrait(canvas,id,opts={}) {
    if(!canvas) return;
    // An untouched <canvas> is 300×150; replace this with a square native sprite.
    if(canvas.width===300 && canvas.height===150) canvas.width=canvas.height=60;
    const w=canvas.width,h=canvas.height;
    const c=canvas.getContext('2d');
    c.save();
    c.clearRect(0,0,w,h);
    if(opts.background) rect(c,opts.background,0,0,w,h);
    c.imageSmoothingEnabled=false;
    const unit=Math.min(w/(opts.face?27:30),h/(opts.face?23:31));
    c.translate((w-30*unit)/2,opts.face?unit*.2:(h-30*unit)/2);
    c.scale(unit,unit);
    navigator(c,id,opts.dir || 'down',0,Boolean(opts.blink));
    c.restore();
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
    key=Object.hasOwn(themes,key)?key:'harbor';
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

  window.BubbleArt={drawBoard,drawPortrait,drawMapThumb};
}());
