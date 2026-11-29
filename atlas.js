/* Original native-grid sprite atlas. Shared by the arena, portraits, items and scenery. */
(() => {
  'use strict';
  const palettes = [
    {deep:'#853e48',low:'#b94d4f',main:'#e96763',light:'#fc9680',rim:'#ffc5a2',trim:'#ffddb1',skin:'#ffcfaa',hair:'#6d433d'},
    {deep:'#364c81',low:'#4c6bb3',main:'#568fe8',light:'#8dbbfa',rim:'#c9e1fc',trim:'#fcce80',skin:'#ffd6ad',hair:'#604b48'},
    {deep:'#865a40',low:'#cc8a48',main:'#f4c95d',light:'#ffe28a',rim:'#fff1ba',trim:'#a38bb5',skin:'#eebc90',hair:'#69473d'},
    {deep:'#395f58',low:'#538963',main:'#79b86a',light:'#a8d082',rim:'#d1e49e',trim:'#e7b364',skin:'#f2c39a',hair:'#604f42'}
  ];
  const ink='#403e4b';
  function box(c,col,x,y,w,h) {c.fillStyle=col;c.fillRect(x,y,w,h);}
  function oval(c,col,x,y,rx,ry) {
    c.fillStyle=col;
    for(let row=Math.floor(y-ry);row<y+ry;row++) {
      const radius=rx*Math.sqrt(Math.max(0,1-((row+.5-y)/ry)**2));
      const left=Math.round(x-radius);
      c.fillRect(left,row,Math.round(x+radius)-left,1);
    }
  }
  function poly(c,col,points) {
    c.fillStyle=col;
    const ys=points.map(p=>p[1]), max=Math.max(...ys);
    for(let y=Math.min(...ys);y<max;y++) {
      const hits=[];
      points.forEach(([x1,y1],i)=>{
        const [x2,y2]=points[(i+1)%points.length],scan=y+.5;
        if((y1>scan)!==(y2>scan)) hits.push(x1+(scan-y1)*(x2-x1)/(y2-y1));
      });
      hits.sort((a,b)=>a-b);
      for(let i=0;i<hits.length-1;i+=2) {
        const start=Math.ceil(hits[i]-.5);
        c.fillRect(start,y,Math.ceil(hits[i+1]-.5)-start,1);
      }
    }
  }
  function steppedLine(c,col,x1,y1,x2,y2,w=1) {
    const steps=Math.max(Math.abs(x2-x1),Math.abs(y2-y1),1);
    for(let i=0;i<=steps;i++) box(c,col,Math.round(x1+(x2-x1)*i/steps),Math.round(y1+(y2-y1)*i/steps),w,w);
  }
  function sparkle(c,col,x,y,r) {
    box(c,col,x,y-r,1,2*r+1);box(c,col,x-r,y,2*r+1,1);
    if(r>2)box(c,col,x-1,y-1,3,3);
  }

  // Fixed 64px slots keep sources on integer pixels, including the 32×48 poses.
  const slots=new Map(), sheets=[];
  function sprite(c,key,w,h,painter,x,y,width=w,height=h) {
    let slot=slots.get(key);
    if(!slot) {
      const index=slots.size, sheetIndex=Math.floor(index/64);
      if(!sheets[sheetIndex]) {
        const page=document.createElement('canvas');page.width=page.height=512;
        sheets[sheetIndex]=page;
      }
      const page=sheets[sheetIndex], sx=(index%8)*64, sy=(Math.floor(index/8)%8)*64;
      const g=page.getContext('2d');g.save();g.translate(sx,sy);
      g.beginPath();g.rect(0,0,w,h);g.clip();painter(g);g.restore();
      slot={page,sx,sy};slots.set(key,slot);
    }
    c.imageSmoothingEnabled=false;
    c.drawImage(slot.page,slot.sx,slot.sy,w,h,Math.round(x),Math.round(y),width,height);
  }

  function faceGear(c,id,p,back) {
    const r=(co,x,y,w,h)=>box(c,co,x,y,w,h),e=(co,x,y,rx,ry)=>oval(c,co,x,y,rx,ry);
    if(id===0) {
      // Fox hood, pointed ears and ivory muzzle markings.
      for(const side of [0,1]) {
        c.save();if(side){c.translate(32,0);c.scale(-1,1);}
        poly(c,ink,[[3,16],[2,4],[4,2],[14,10],[12,15]]);
        poly(c,p.low,[[4,14],[4,5],[11,11],[10,14]]);
        poly(c,p.trim,[[5,7],[9,11],[5,11]]);
        c.restore();
      }
    } else if(id===1) {
      for(const x of [5,27]) {e(ink,x,10,4,5);e(p.main,x,10,3,4);e(p.low,x,10,2,2);}
      if(!back) {
        r(p.deep,3,15,26,2);
        for(const x of [8,17]) {
          r(ink,x+1,10,6,6);r(ink,x,11,8,4);
          r('#e8af69',x+1,11,6,4);r('#5baabc',x+2,11,4,3);
          r('#bbf1ed',x+2,11,3,1);r('#92d9df',x+2,12,1,1);
        }
        r('#ecbd72',15,12,3,2);
      }
    } else if(id===2) {
      poly(c,ink,[[11,9],[10,4],[13,4],[16,6],[16,2],[19,2],[20,7],[24,5],[23,10]]);
      poly(c,p.light,[[13,8],[12,5],[17,8],[17,4],[19,4],[19,8],[22,7],[21,9]]);
      if(!back) {
        for(const x of [10,21]) {r(p.deep,x,13,2,2);r(p.rim,x,12,1,1);}
        poly(c,'#a15e40',[[14,14],[19,14],[18,17],[16,18],[14,16]]);
        r('#ffaf5c',15,14,3,2);
      }
    } else {
      for(const x of [7,25]) {
        e(ink,x,9,4.5,5);e(p.main,x,9,3.5,4);r(p.light,x-2,6,3,1);
        if(!back){e('#f3eab7',x,9.5,2.5,2.5);r(ink,x,8,1,3);}
      }
      if(!back){r(p.low,14,14,1,1);r(p.low,18,14,1,1);}
    }
  }

  function character(c,id,dir='down',stride=0,pose='idle',x=0,y=0,width=32,height=48) {
    id=Number.isInteger(id)&&id>=0&&id<4?id:0;
    const key=['actor',id,dir,stride,pose].join('-');
    sprite(c,key,32,48,g=>{
      const p=palettes[id], back=dir==='up', side=dir==='right'?1:dir==='left'?-1:0;
      const r=(col,x,y,w,h)=>box(g,col,x,y,w,h);
      const e=(col,x,y,rx,ry)=>oval(g,col,x,y,rx,ry);
      const rise=pose==='victory'||pose==='rescue', duck=pose==='place', bob=stride===1||rise?-1:0;
      // Soft shoes, scarf ends and a short, slightly flared jacket.
      for(const [i,bx] of [8,18].entries()) {
        const offset=(stride===i+1?-2:0)+(rise?-1:0);
        r(ink,bx+1,35+bob,5,6);r(p.low,bx+2,35+bob,3,4);
        r(ink,bx,40+offset,7,3);r(ink,bx+1,43+offset,5,1);
        r('#725b55',bx+1,40+offset,5,2);r('#edca94',bx+1,42+offset,4,1);
      }
      g.save();g.translate(0,duck?2:bob);
      poly(g,ink,[[10,27],[22,27],[24,32],[23,38],[20,40],[10,40],[8,38],[8,32]]);
      poly(g,p.deep,[[11,28],[21,28],[23,32],[22,38],[11,39],[9,37],[10,31]]);
      poly(g,p.main,[[10,30],[20,29],[21,32],[20,37],[12,37],[10,36]]);
      if(back) {
        r('#665647',11,30,10,7);r(p.trim,12,30,8,4);r('#dca377',13,35,7,2);r('#f7dcab',15,33,3,1);
      }else{
        r(p.low,11,35,9,2);r(p.rim,14,34,2,2);
        poly(g,p.trim,[[9,28],[22,28],[22,31],[16,32],[11,31],[7,33],[6,32]]);
        r('#fff0c5',12,30,5,1);r('#866757',17,35,2,2);r(p.rim,17,35,1,1);
      }
      for(const [i,hx] of [4,22].entries()) {
        const hy=rise?26:duck?33:30+(stride===i+1?-1:0);
        e(ink,hx+3,hy+3,4,4);e(p.low,hx+3,hy+2,3,3);
        e(p.skin,hx+3,hy+(rise?0:4),2.5,2.5);r('#ffe2b3',hx+2,hy+(rise?-1:3),2,1);
      }
      // Big hood set slightly forward over the shoulders.
      g.save();g.translate(0,2);
      e(ink,16,18,14,13);e(p.deep,16,17.5,13,12.5);e(p.low,15.5,16.5,12.5,11.5);
      e(p.main,15,15,12,10);e(p.light,14,11,9,5);
      poly(g,p.main,[[6,13],[11,10],[16,9],[23,10],[25,14],[23,16],[10,17]]);
      r(p.rim,10,8,5,1);r(p.rim,8,9,2,1);
      faceGear(g,id,p,back);
      if(back) {
        e(p.main,16,19,10,7);r(p.low,7,23,17,2);r(p.deep,10,26,12,1);
        if(id===0) {r(p.rim,13,16,2,4);r(p.rim,17,16,2,3);}
        if(id===1) {r(p.deep,4,17,24,2);r('#deaa6a',14,17,4,2);}
      }else{
        g.save();g.translate(side,0);
        e(p.deep,16,21,11.5,8.5);e('#c1856e',16,21.5,10.5,7.5);
        e(p.skin,16,21,10,7);e('#ffe2b6',15,20,8.5,5);
        poly(g,p.hair,[[7,19],[8,16],[12,15],[21,15],[24,17],[23,19],[21,18],[20,19],[18,17],[15,17],[13,19],[12,17],[10,20],[10,18]]);
        const left=10+(side>0?2:0),right=19+(side<0?-2:0);
        for(const ex of [left,right]) {
          if(pose==='blink'||rise) {r(ink,ex,21,3,1);if(rise)r(ink,ex+1,20,1,1);}
          else if(pose==='defeat') {r(ink,ex,20,1,1);r(ink,ex+2,20,1,1);r(ink,ex+1,21,1,1);r(ink,ex,22,1,1);r(ink,ex+2,22,1,1);}
          else {r(ink,ex,20,3,3);r(ink,ex+1,23,2,1);r('#fff7db',ex,20,1,1);}
        }
        r('#e39e8f',8,23,3,1);r('#e39e8f',22,23,2,1);
        if(pose==='trapped'||pose==='defeat') {r('#ae786e',15+side,25,2,2);}
        else {r('#aa746b',15+side,25,3,1);if(rise)r('#da917e',16+side,26,1,1);}
        g.restore();
      }
      g.restore();g.restore();
    },x,y,width,height);
  }

  const itemStyles={
    capacity:['#528cae','#99d3e3'],power:['#468aa6','#9ce3e9'],speed:['#6f8656','#b8d990'],
    lightning:['#b9803e','#f6c768'],shield:['#5d82ac','#a2c9ec'],needle:['#a1687c','#e9acbb']
  };
  function symbol(c,type) {
    const r=(co,x,y,w,h)=>box(c,co,x,y,w,h), e=(co,x,y,rx,ry)=>oval(c,co,x,y,rx,ry), p=(co,...pts)=>poly(c,co,pts);
    if(type==='capacity') {
      e('#31658e',13,15,6.5,6);e('#53b6e4',13,14,5.5,5);e('#9ee5ed',12,12,4,2.5);
      r('#effff1',9,11,3,2);r('#d4f8ed',15,17,2,1);
      e('#44769a',19,8,3.5,3.5);e('#8bd6ea',19,8,2.5,2.5);r('#fff7d5',18,6,2,1);
    } else if(type==='power') {
      p('#356b97',[13,4],[16,8],[20,13],[20,17],[18,20],[15,22],[11,22],[7,19],[6,16],[7,13],[10,10]);
      p('#5cc7e7',[13,6],[15,10],[18,14],[18,18],[16,20],[11,20],[8,17],[9,13]);
      r('#a6edf0',10,13,2,4);r('#fbffef',10,13,2,2);r('#dbfaec',12,11,1,2);
    } else if(type==='speed') {
      p('#565e65',[7,9],[12,9],[12,7],[16,7],[16,12],[18,15],[22,16],[22,20],[20,21],[6,21],[5,19],[6,17]);
      p('#ed947e',[8,11],[13,11],[13,8],[15,8],[15,13],[18,16],[20,17],[20,18],[7,18]);
      r('#fff1c9',7,18,14,2);r('#fff1c9',12,11,4,1);r('#fff1c9',13,13,4,1);
      r('#f3d295',3,12,4,1);r('#fff2ca',3,15,3,1);
    }else if(type==='lightning') {
      p('#986334',[13,4],[21,4],[17,11],[21,11],[10,23],[12,15],[7,15]);
      p('#ffdf69',[14,5],[19,5],[15,12],[18,12],[12,19],[14,13],[9,13]);
      r('#fff5b3',14,6,3,1);
    }else if(type==='shield') {
      p('#38597f',[13,4],[17,7],[21,7],[21,14],[19,18],[15,21],[13,22],[8,18],[6,14],[6,7],[10,7]);
      p('#f2f4d9',[13,6],[17,8],[19,8],[19,14],[17,17],[13,20],[9,16],[8,13],[8,9]);
      p('#69bce4',[13,8],[17,10],[17,14],[15,17],[13,18],[10,15],[10,11]);
      p('#a8e1ef',[13,9],[13,17],[10,14],[10,11]);
    }else {
      steppedLine(c,'#534f61',6,20,18,8,2);steppedLine(c,'#e7edf0',7,19,16,10,1);
      p('#81516c',[13,9],[15,6],[18,4],[21,5],[22,8],[20,11],[17,13]);
      p('#f4c3ce',[15,9],[17,6],[20,6],[20,8],[17,11]);r('#a86f84',17,8,2,1);
      steppedLine(c,'#f5c379',20,5,22,3);r('#f7cd99',21,3,3,1);
    }
  }
  function item(c,type,x=0,y=0,w=26,h=26) {
    if(!Object.hasOwn(itemStyles,type))return;
    sprite(c,'item-'+type,26,26,g=>{
      const [dark,light]=itemStyles[type];
      const badge=(col,x,y,w,h)=>{box(g,col,x+2,y,w-4,h);box(g,col,x,y+2,w,h-4);};
      badge('#66534b',1,2,24,23);badge('#da9f59',2,1,22,23);badge('#fff0b2',2,1,21,20);
      badge('#8a7663',4,3,18,18);badge(dark,5,4,16,16);
      box(g,light,6,5,14,11);box(g,light,7,16,12,2);
      symbol(g,type);box(g,'#fff7c9',3,4,1,4);box(g,'#f6c77d',5,22,15,1);
    },x,y,w,h);
  }

  // Hand-layered lichen, masonry and blooms share the same northwest light.
  function petals(c,x,y,colors) {
    const [shadow,main,light,center]=colors;
    oval(c,shadow,x,y+1,4.5,4);oval(c,main,x-2,y,2.5,2);oval(c,main,x,y-2,2,2.5);
    oval(c,main,x+2,y,2.5,2);oval(c,main,x,y+2,2.5,2);
    box(c,light,x-2,y-2,2,1);box(c,light,x,y-3,1,2);box(c,center,x,y,2,1);
  }
  const blossom=['#ca7895','#f5a9bf','#ffcfce','#ffe09c'];
  const daisy=['#a6ae7e','#f1edc4','#fff7d6','#ecc266'];
  function leafClump(c,x,y,rx,ry,shade,main,light) {
    oval(c,shade,x,y,rx,ry);oval(c,main,x-1,y-2,rx-1,ry-1);
    box(c,light,x-Math.floor(rx*.5),y-Math.floor(ry*.65),Math.max(2,Math.round(rx*.65)),1);
    if(rx>5){box(c,light,x-Math.floor(rx*.5)-2,y-Math.floor(ry*.65)+1,3,1);}
  }
  function bush(c,variant,x=0,y=0) {
    sprite(c,'bush-'+variant,32,32,g=>{
      oval(g,'#829557',16,27,14,4);oval(g,'#556c52',16,21,14,8);
      [[8,21,7,7],[21,21,8,8],[9,14,7,7],[19,12,8,8],[24,16,6,7],[14,19,9,8]].forEach(([x,y,w,h],i)=>{
        leafClump(g,x,y,w,h,'#648257',i%2?'#8bae61':'#98b968','#bad17b');
      });
      const colors=variant===1?blossom:daisy;
      for(const [x,y] of [[9,14],[18,10],[21,18],[13,21]])petals(g,x,y,colors);
      box(g,'#afca72',5,21,2,2);box(g,'#d3d68a',23,10,2,1);
    },x,y);
  }
  function stone(c,variant,x=0,y=0) {
    sprite(c,'stone-'+variant,32,32,g=>{
      const r=(col,x,y,w,h)=>box(g,col,x,y,w,h),p=(col,...pts)=>poly(g,col,pts);
      oval(g,'#8f9d62',17,27,15,4);
      p('#626373',[1,6],[5,2],[24,2],[29,6],[30,24],[27,28],[4,29],[1,25]);
      p('#8a8795',[2,15],[27,13],[28,25],[25,27],[5,28],[2,25]);
      p('#aaa5ad',[3,19],[25,19],[25,24],[21,26],[5,26],[3,24]);
      p('#b5b1b7',[2,7],[5,3],[23,3],[27,6],[27,17],[24,20],[4,20],[2,17]);
      p('#c5bfc1',[4,7],[6,4],[22,4],[25,6],[25,15],[22,17],[5,17],[4,15]);
      r('#e2d6d0',6,4,15,1);r('#dcd1cd',4,6,4,2);r('#d9d0cc',3,8,1,8);
      r('#96929d',26,8,1,11);r('#777884',5,21,18,1);
      if(variant===0){r('#a7a3ab',18,5,1,3);r('#a7a3ab',17,8,2,1);r('#d8cfc9',19,5,1,3);}
      else{r('#cecbc6',9,13,3,1);r('#b1adaf',11,14,4,1);r('#88868e',18,24,4,1);}
    },x,y);
  }
  function wood(c,push,x=0,y=0) {
    sprite(c,'garden-box-'+push,32,32,g=>{
      const r=(col,x,y,w,h)=>box(g,col,x,y,w,h),d='#98613f',p='#ce965f', l='#efbb7e',h='#ffdaa0',edge='#6c5147';
      oval(g,'#8e9c60',17,27,14,4);
      r(edge,2,4,27,21);r(edge,3,2,25,26);r(edge,5,27,21,2);
      r(d,3,5,25,20);r(p,4,4,23,16);r(l,5,3,19,2);r(h,5,3,15,1);
      for(const bx of [10,17,23]){r(d,bx,5,1,14);r(l,bx+1,5,1,13);}
      r(edge,3,20,25,1);r(p,4,21,22,4);r(d,5,25,19,2);
      r('#dfaa72',6,22,7,1);r('#dfaa72',16,23,4,1);
      const slat=(flipped)=>{
        g.save();if(flipped){g.translate(31,0);g.scale(-1,1);}
        poly(g,d,[[4,6],[6,5],[25,17],[26,21],[22,20],[4,9]]);
        poly(g,l,[[4,5],[7,5],[26,17],[26,19],[23,18],[4,7]]);
        steppedLine(g,h,5,5,24,17);g.restore();
      };
      slat(false);if(push)slat(true);
      r(l,3,18,24,2);r(h,4,18,22,1);r(l,3,6,2,12);r(d,26,5,2,13);
      if(push){for(const [bx,by] of [[3,3],[23,3],[3,19],[23,19]]){r('#626b6d',bx,by,5,3);r('#aab4a5',bx,by,4,1);r('#dddac0',bx+1,by+1,1,1);}}
      else{for(const bx of [5,24]){r(edge,bx,6,1,1);r(edge,bx,19,1,1);}}
    },x,y);
  }
  function seeded(seed) {
    let value=seed>>>0;
    return ()=>{value=(Math.imul(value,1664525)+1013904223)>>>0;return value/4294967296;};
  }

  // Rasterize scenery at native size before scaling. Fractional transforms
  // on individual rectangles would otherwise blur the outlying foliage.
  const scenery=new Map();
  function sceneryStamp(c,key,w,h,anchorX,anchorY,x,y,scale,paint) {
    let sheet=scenery.get(key);
    if(!sheet) {
      sheet=document.createElement('canvas');sheet.width=w;sheet.height=h;
      const ctx=sheet.getContext('2d');ctx.translate(anchorX,anchorY);paint(ctx);
      scenery.set(key,sheet);
    }
    c.imageSmoothingEnabled=false;
    c.drawImage(sheet,Math.round(x-anchorX*scale),Math.round(y-anchorY*scale),
      Math.round(w*scale),Math.round(h*scale));
  }
  function tree(c,x,y,scale=1,green=false,variation=0) {
    sceneryStamp(c,'tree-'+green+'-'+variation,76,64,38,59,x,y,scale,ctx=>paintTree(ctx,green,variation));
  }
  function paintTree(c,green,variation) {
    // The canopy is assembled from overlapping masses, with petal clusters
    // on the lit side of each branch; a few gaps reveal the crooked trunk.
    const twig='#6e5254', bark='#ac806f', ridge='#d59f87';
    const b=(co,...pts)=>poly(c,co,pts);
    oval(c,'#727e69',0,0,19,4);
    b(twig,[-9,1],[-5,-5],[-4,-15],[-9,-24],[-18,-30],[-20,-36],[-17,-33],[-8,-29],
      [-13,-42],[-10,-40],[-3,-27],[0,-20],[7,-27],[12,-37],[15,-36],[12,-26],[20,-31],
      [19,-28],[10,-23],[3,-15],[3,-5],[8,1],[0,0]);
    b(bark,[-6,-1],[-4,-7],[-3,-17],[-9,-26],[-17,-31],[-9,-28],[-5,-25],[-7,-33],[0,-19],
      [9,-26],[5,-21],[0,-14],[0,-5],[3,-1]);
    steppedLine(c,ridge,-3,-4,-1,-15);steppedLine(c,bark,4,-20,18,-31);
    const clusters=[[-20,-30,11,8],[-12,-37,14,11],[6,-41,16,12],[18,-32,13,10],
      [3,-28,13,9],[-24,-37,10,7],[-12,-45,12,9],[3,-46,12,10],[21,-38,10,8],[-9,-35,12,8]];
    const palette=green?['#537366','#678a70','#83a273','#a1b783','#c2c98e']:['#96647b','#b87a91','#dd98ae','#f5adc0','#ffd1ce'];
    const rng=seeded(1801+variation*941);
    for(const [tx,ty,rx,ry] of clusters) {
      const xx=tx+Math.round(rng()*3)-1, yy=ty+Math.round(rng()*3)-1;
      oval(c,palette[0],xx,yy+2,rx,ry);oval(c,palette[1],xx,yy+1,rx,ry);
      oval(c,palette[2],xx-1,yy-1,rx-1,ry-1);
      oval(c,palette[3],xx-3,yy-2,rx*.63,ry*.61);
      for(let i=0;i<Math.floor(rx*.85);i++){
        const a=rng()*Math.PI*2, q=Math.sqrt(rng()), dx=Math.round(Math.cos(a)*rx*q*.87), dy=Math.round(Math.sin(a)*ry*q*.87);
        const col=dy<0||dx<-2?palette[4]:palette[1];
        if(i%3===0){box(c,col,xx+dx,yy+dy,3,1);box(c,col,xx+dx+1,yy+dy-1,1,2);}
        else {box(c,col,xx+dx,yy+dy,1+Math.floor(rng()*3),1);}
      }
    }
  }

  function shrine(c,x,y,scale=1) {
    sceneryStamp(c,'shrine',82,42,0,0,x,y,scale,paintShrine);
  }
  function paintShrine(c) {
    const r=(col,x,y,w,h)=>box(c,col,x,y,w,h),p=(col,...pts)=>poly(c,col,pts);
    // The building is anchored on a granite foundation.
    r('#686c73',4,34,71,6);r('#afa5a4',3,33,72,5);r('#d7c6b5',5,33,67,2);
    r('#825244',8,16,63,17);r('#db9474',10,18,60,14);r('#f3c9a0',14,19,52,12);
    for(const bx of [12,34,44,65]){r('#975b4d',bx,16,3,18);r('#c67a5d',bx,18,1,14);}
    for(const bx of [19,53]) {
      r('#946e60',bx,19,9,10);r('#f6d3a3',bx+1,20,7,8);r('#c28d73',bx+4,20,1,9);r('#c28d73',bx,24,9,1);
    }
    r('#635151',36,19,8,14);r('#bc715e',39,20,2,12);r('#e7c481',41,25,1,2);
    p('#5c5662',[0,15],[6,14],[16,7],[22,2],[60,2],[68,11],[78,14],[80,12],[78,18],[71,20],[8,20],[2,18]);
    p('#837b88',[2,15],[8,14],[17,7],[22,3],[59,3],[68,12],[75,15],[72,17],[8,17]);
    p('#aba1a6',[11,13],[21,5],[58,5],[63,11],[65,13]);
    for(let n=0;n<8;n++){
      const tx=18+5*n;steppedLine(c,'#746f7b',tx+3,6,tx-3,14);
      steppedLine(c,'#b8aab0',tx+4,6,tx-1,13);
    }
    r('#544d5b',3,17,73,2);r('#a08788',7,16,64,1);r('#b2a2a6',20,2,42,2);
    r('#6c626c',21,1,40,1);r('#b8a3a6',19,1,3,1);r('#b8a3a6',61,1,3,1);
  }
  function lantern(c,x,y) {
    box(c,'#655454',x,y-3,1,4);box(c,'#695353',x-4,y,9,2);
    oval(c,'#a75c54',x+.5,y+6,5.5,5.5);oval(c,'#e59672',x+.5,y+5.5,4.5,4.5);
    box(c,'#f8bb87',x-2,y+2,2,6);box(c,'#c37965',x+2,y+2,1,7);
    box(c,'#79574f',x-3,y+10,7,2);box(c,'#e3ac68',x,y+12,1,3);
  }
  function bridge(c,x,y,total=38,scale=1) {
    sceneryStamp(c,'bridge-'+total,total,26,0,10,x,y,scale,ctx=>paintBridge(ctx,total));
  }
  function paintBridge(c,total) {
    const curve=t=>Math.round(5*Math.sin(Math.PI*t/(total-1)));
    for(let bx=0;bx<total;bx++) {
      const cy=-curve(bx), plank=bx%5;
      box(c,'#805d54',bx,cy+4,1,9);box(c,plank===0?'#bf8c6c':'#e2b48b',bx,cy+2,1,7);
      box(c,plank===0?'#a77559':'#c99572',bx,cy+9,1,3);
      for(const yy of [-2,10]){box(c,'#935951',bx,cy+yy,1,2);box(c,'#d5836c',bx,cy+yy,1,1);}
    }
    for(const bx of [1,Math.floor(total/2),total-3])for(const yy of [-4,8]) {
      const cy=yy-curve(bx);box(c,'#87574f',bx,cy,3,7);box(c,'#d58c72',bx,cy,2,6);
      box(c,'#f1b68a',bx,cy,3,1);
    }
  }
  function canal(c,w,h,seed) {
    box(c,'#70b6b7',0,0,w,h);
    const rng=seeded(seed);
    for(let i=0;i<Math.round(w*h/94);i++) {
      const x=Math.floor(rng()*w),y=Math.floor(rng()*h), len=2+Math.floor(rng()*10);
      const tone=['#83c3c0','#93cdc4','#65abae','#9dd2ca'][i%4];
      box(c,tone,x,y,len,1);if(i%6===0)box(c,tone,x+len-1,y-1,3,1);
    }
  }
  function lilies(c,x,y) {
    for(const [dx,dy,r] of [[0,0,5],[7,3,3],[-5,6,3]]) {
      oval(c,'#59938a',x+dx,y+dy+1,r,2.5);oval(c,'#93b885',x+dx,y+dy,r,2);
      box(c,'#b4cb99',x+dx-2,y+dy-1,2,1);box(c,'#78b6b2',x+dx+1,y+dy,2,1);
    }
    box(c,'#e9a8ba',x,y-3,3,2);box(c,'#fbc9cf',x,y-4,1,2);
  }
  function bank(c,x,y,w,h,vertical=false) {
    const len=vertical?h:w, width=vertical?w:h;
    const draw=(color,d,offset,l,depth)=>{if(vertical)box(c,color,x+offset,y+d,depth,l);else box(c,color,x+d,y+offset,l,depth);};
    draw('#627b80',0,0,len,width);draw('#898b96',0,1,len,width-2);draw('#c0b6b8',0,1,len,width-5);
    draw('#e0d4c7',0,1,len,1);draw('#a09ca6',0,width-3,len,1);
    for(let n=0;n<len;n+=14) {
      const k=(n/14%3===0?2:0);
      draw('#8c8996',n+k,1,1,width-3);draw('#d5c9c4',n+k+1,2,1,Math.max(1,width-6));
    }
  }
  function courtyard(c,w,h,ox,oy,tile,rows) {
    canal(c,w,h,79);
    const left=ox+tile,top=oy+tile,right=w-ox-tile,bottom=oy+tile*(rows-1);
    // Banks and trees are clipped to the outside of the playable rectangle.
    c.save();c.beginPath();c.rect(0,0,w,h);c.rect(left,top,right-left,bottom-top);c.clip('evenodd');
    // Outer garden paths carry the trees and buildings. A continuous moat
    // remains visible between the shore and the inner granite retaining wall.
    const topWater=top-21,sideWater=left-23,bottomWater=bottom+25;
    box(c,'#acc18c',0,0,w,topWater);box(c,'#a8bd85',0,topWater,sideWater,h-topWater);
    box(c,'#a8bc86',w-sideWater,topWater,sideWater,h-topWater);
    box(c,'#b4c28f',0,bottomWater,w,h-bottomWater);
    bank(c,0,topWater-4,w,6);bank(c,0,bottomWater,w,5);
    bank(c,sideWater-4,topWater,5,bottomWater-topWater,true);
    bank(c,w-sideWater,topWater,5,bottomWater-topWater,true);
    // Weathered stepping stones and low hedges along the outer promenade.
    const verge=seeded(282);
    for(let i=0;i<90;i++) {
      const x=Math.floor(verge()*w), y=Math.floor(verge()*h);
      const onGrass=y<topWater-6 || x<sideWater-6 || x>w-sideWater+6 || y>bottomWater+6;
      if(onGrass){box(c,'#99ad7e',x,y,5,1);box(c,'#c5cc9c',x+2,y-1,3,1);}
    }
    for(const side of [0,1]){
      const sx=side?w-16:2;
      for(let y=topWater+14;y<bottomWater-8;y+=21){
        const xx=sx+(y%3);
        oval(c,'#899985',xx+5,y+1,6,3);oval(c,'#c6c1a7',xx+5,y,6,2.5);
        box(c,'#ded0b4',xx+2,y-1,4,1);
        if(y%4===0)petals(c,sx+9,y+7,daisy);
      }
    }
    for(let x=35;x<w-18;x+=49) {
      const y=bottomWater+9+(x%3);
      leafClump(c,x,y,6,3,'#718d67','#9cad75','#bfd093');
      box(c,'#f3d5bf',x+1,y-1,2,1);box(c,'#cc98a5',x,y+1,2,1);
    }
    bank(c,left-6,top-7,right-left+12,8);bank(c,left-6,bottom,right-left+12,9);
    bank(c,left-6,top,6,bottom-top,true);bank(c,right,top,6,bottom-top,true);
    box(c,'#88a79a',left-8,top+5,2,bottom-top-5);box(c,'#88a79a',right+6,top+5,2,bottom-top-5);
    box(c,'#658f97',left-5,bottom+9,right-left+13,2);
    const center=Math.round(w/2);
    shrine(c,center-38,-1,.94);
    // Lacquered rail and a small stone lantern on the shrine approach.
    for(const dx of [-83,44]) {
      box(c,'#8d6358',center+dx,23,39,2);box(c,'#bc8170',center+dx,22,39,1);
      for(let n=0;n<4;n++){box(c,'#926359',center+dx+n*11,20,2,9);box(c,'#ce9b77',center+dx+n*11,20,1,6);}
    }
    // Tiny stone approach and hanging lanterns flank the entrance.
    for(let j=0;j<3;j++){box(c,'#929098',center-11-j,35+j*2,23+j*2,2);box(c,'#d0beb4',center-11-j,35+j*2,22+j*2,1);}
    for(const x of [center-50,center+50]) {
      box(c,'#8b6759',x,2,3,20);box(c,'#cb9673',x,3,1,17);
      box(c,'#8b6759',x-5,3,12,2);lantern(c,x-4,7);
    }
    for(const x of [26,93,w-92,w-27])tree(c,x,27,.83,x===93||x===w-92,x);
    tree(c,30,34,1,false,2);tree(c,w-40,24,1.12,false,8);
    tree(c,1,75,.85,false,3);tree(c,w+1,h*.45,.82,true,5);
    tree(c,2,h*.48,.58,true,1);tree(c,w-4,h*.78,.72,false,9);
    const tx=w-17,ty=98;
    box(c,'#6c7474',tx-4,ty+8,10,3);box(c,'#a6aaa0',tx-2,ty,6,9);
    box(c,'#737b79',tx-4,ty-7,10,8);box(c,'#f3d697',tx-2,ty-6,6,5);
    poly(c,'#727c79',[[tx-7,ty-7],[tx-4,ty-10],[tx,ty-13],[tx+2,ty-13],[tx+8,ty-7]]);
    box(c,'#bfc1a9',tx,ty-15,2,3);
    tree(c,15,h+6,1.04,false,6);tree(c,w-8,h+10,1.15,false,9);
    lilies(c,33,Math.round(h*.37));lilies(c,w-34,90);lilies(c,center+63,bottom+17);
    lilies(c,w-36,h-73);lilies(c,64,bottom+16);
    bridge(c,1,Math.round(h*.61),left-6);
    // Small windblown petals land at the water's edge.
    const random=seeded(65);
    for(let i=0;i<140;i++) {
      const x=Math.floor(random()*w),y=Math.floor(random()*h);
      if(i%3===0){box(c,'#f3c6ce',x,y,3,1);box(c,'#dfa9b8',x+1,y+1,1,1);}
    }
    c.restore();
  }

  function grass(c,x,y,parity,seed) {
    const rng=seeded(seed+307), dark=parity?'#a4ba6c':'#b0c375',light=parity?'#c0d582':'#d4df91';
    box(c,parity?'#b1c972':'#c0d480',x,y,32,32);
    box(c,dark,x,y+31,32,1);box(c,dark,x+31,y,1,31);
    for(let i=0;i<3;i++) {
      const gx=x+3+Math.floor(rng()*24),gy=y+3+Math.floor(rng()*24);
      if(i===0 && seed%4===0) {
        box(c,dark,gx,gy,4,1);box(c,dark,gx-1,gy-2,1,2);box(c,light,gx+2,gy-1,1,2);
      }else{box(c,i%2?light:dark,gx,gy,i+1,1);}
    }
    if(seed%4===1) {
      const gx=x+6+seed%16,gy=y+5+seed%18;
      box(c,dark,gx,gy,2,1);box(c,dark,gx+2,gy-1,2,1);box(c,light,gx+4,gy-2,2,1);
    }
    if(seed%13===0) {
      const gx=x+9+seed%12,gy=y+10+seed%9;
      box(c,'#eee1bb',gx,gy,2,1);box(c,'#e7c6bd',gx+1,gy+1,2,1);
    }
  }

  const emotes={wave:['.a..a...','aa.aa.a.','aa.aa.aa','aaaaaaaa','.aaaaaaa','..aaaaa.','...aaa..'],heart:['.aa.aa.','aaaaaaa','aaaaaaa','.aaaaa.','..aaa..','...a...'],
    cheer:['...a...','..aaa..','aaaaaaa','.aaaaa.','..aaa..','.aa.aa.'],gg:['.aa..aa','a...a..','a.a.a.a','a.a.a.a','.aa..aa']};
  function emote(c,id,x,y) {
    if(!Object.hasOwn(emotes,id))return;
    const cols={wave:'#de9b56',heart:'#df7c88',cheer:'#dba552',gg:'#608e82'};
    box(c,'#585461',x-9,y-7,18,12);box(c,'#585461',x-7,y-9,14,16);
    box(c,'#fff0d6',x-8,y-6,16,10);box(c,'#fff0d6',x-7,y-8,14,13);
    box(c,'#585461',x-1,y+7,3,2);box(c,'#fff0d6',x-1,y+6,2,2);
    emotes[id].forEach((row,iy)=>[...row].forEach((v,ix)=>{if(v==='a')box(c,cols[id],x-4+ix,y-5+iy,1,1);}));
  }
  window.GardenAtlas={character,item,stone,wood,bush,grass,courtyard,emote,tree,shrine,bridge,lantern,lilies,canal,box,poly,oval,sparkle,seeded};
})();
