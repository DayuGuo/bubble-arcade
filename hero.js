/* High-density menu artwork and crisp single-color process controls. */
(() => {
  'use strict';
  const {sheet} = window.BubbleAssets;
  const badge = sheet('badges');
  const ink='#102849';
  const glyphs = {
    volume: 'M3 9H7L12 5V19L7 15H3ZM16 8.5Q19 12 16 15.5M19 5Q25 12 19 19',
    mute: 'M3 9H7L12 5V19L7 15H3ZM16 9L22 15M22 9L16 15',
    smile: 'M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12M8 14Q12 19 16 14M9 9V10M15 9V10',
    gear: 'M9.6 2H14.4L15 4.6L17.4 6L20 5.3L22.3 9.4L20.3 11.3V13L22.3 14.6L20 18.8L17.4 18L15 19.4L14.4 22H9.6L9 19.4L6.6 18L4 18.8L1.7 14.6L3.7 13V11.3L1.7 9.4L4 5.3L6.6 6L9 4.6ZM15.4 12A3.4 3.4 0 1 1 8.6 12A3.4 3.4 0 1 1 15.4 12',
    pause: 'M8 5V19M16 5V19',
    expand: 'M3 9V3H9M15 3H21V9M21 15V21H15M9 21H3V15',
    shrink: 'M9 3V9H3M15 3V9H21M21 15H15V21M9 21V15H3',
  };
  const logoURL=window.BubbleAssetURL('assets/art/wordmark.webp');
  for(const logo of document.querySelectorAll('[data-game-logo]'))logo.src=logoURL;
  const cover = document.getElementById('cover-art');
  const phone = matchMedia('(max-aspect-ratio: 1/1)');
  function selectCover() {
    const name=phone.matches?'breaker-mobile':'breaker';
    cover.src=window.BubbleAssetURL('assets/art/'+name+'.webp');
  }
  selectCover();
  phone.addEventListener('change',selectCover);
  // An orientation switch may supersede the first decode while the page loads.
  async function coverReady() {
    const url=cover.src;
    try {await cover.decode();}
    catch(error){if(cover.src!==url)return coverReady();throw error;}
  }
  const ready = Promise.all([badge.load(),coverReady()]);

  function countdown(canvas, cue) {
    canvas.width=704; canvas.height=396;
    const ctx=canvas.getContext('2d');
    ctx.translate(352,198);ctx.rotate(-.095);ctx.transform(1,0,-.10,1,0,0);
    ctx.textAlign='center';ctx.font='1000 '+(cue==='GO!'?242:342)+'px "Arial Black",system-ui,sans-serif';
    ctx.lineJoin='round';
    for (const [y,w,color] of [[16,56,'white'],[0,56,'white'],[16,40,ink],[0,40,ink]]) {
      ctx.lineWidth=w;ctx.strokeStyle=color;ctx.strokeText(cue,0,117+y,578);
    }
    ctx.fillStyle='#ff8321';ctx.fillText(cue,0,130,578);
    ctx.fillStyle='#ffdf31';ctx.fillText(cue,0,115,578);
  }
  // A droplet for each team, and three hand-drawn reactions. These paths
  // also scale to the large, floating reactions on the title screen.
  const droplet = new Path2D('M24 3C19 10 6 18 6 29C6 51 42 51 42 29C42 18 29 10 24 3Z');
  const star = new Path2D('M21 6Q24 0 27 6L32 15L42 16Q48 17 43 22L36 29L38 40Q39 46 33 43L24 38L15 43Q9 46 10 40L12 29L5 22Q0 17 6 16L16 15Z');
  const highFive = new Path2D('M12 31L6 21Q4 14 10 17L15 22L10 10Q9 5 15 7L21 18L18 6Q18 1 23 4L27 17L27 7Q29 2 33 7L34 20L37 14Q40 10 43 16L39 31C35 44 19 46 12 31Z');
  const speech = new Path2D('M12 5H36Q44 5 44 14V29Q44 37 36 37H22L14 44V37H12Q4 37 4 29V14Q4 5 12 5Z');
  const face = new Path2D('M18 24V27M30 24V27M21 31Q24 34 27 31');
  const dance = new Path2D('M16 24L20 21L16 18M32 24L28 21L32 18M21 27Q24 30 27 27');
  const blush = new Path2D('M13 30H15M33 30H35');
  const palm = new Path2D('M18 25Q28 20 32 25M5 31L8 36M36 3L40 6');
  const sparkle = new Path2D('M13 21L14 19M17 16L18 15');
  function draw(ctx, name, x, y, width, height = width) {
    if(name==='heart'){
      ctx.save();
      ctx.imageSmoothingQuality = 'high';
      window.BubbleObjects.drawBadge(ctx,8,x,y,width);
      ctx.restore();
      return;
    }
    ctx.save();
    ctx.translate(x,y);ctx.scale(width/48,height/48);
    ctx.lineJoin=ctx.lineCap='round';
    const shape = name==='wave' ? highFive : name==='gg' ? speech :
      name==='cheer' || name==='cup' ? star : droplet;
    ctx.lineWidth=5;
    ctx.strokeStyle='#fff';ctx.stroke(shape);
    ctx.fillStyle=shape===droplet ? (name==='home' ? '#ff7463' : '#49daff') :
      shape===speech ? '#fff' : '#ffdc4c';
    ctx.fill(shape);
    ctx.strokeStyle=ink;ctx.lineWidth=2.4;
    ctx.stroke(shape);
    ctx.stroke(shape===highFive ? palm : shape===speech ? dance : face);
    if(shape===droplet) {
      ctx.strokeStyle='#fff';ctx.stroke(sparkle);
      ctx.strokeStyle=name==='home' ? '#bb2746' : '#087abc';ctx.stroke(blush);
    }
    ctx.restore();
  }
  function icon(canvas, name) {
    if (name==='cup' && document.body.dataset.mode==='adventure') {
      window.BubbleObjects.drawPowerIcon(canvas,'trophy');
      return;
    }
    canvas.width = canvas.height = 96;
    const ctx=canvas.getContext('2d');
    if(!glyphs[name] && name!=='clock'){draw(ctx,name,0,0,96);return;}
    ctx.scale(4,4);ctx.lineWidth=name==='pause'?5:2.35;
    ctx.strokeStyle=ink;ctx.lineJoin=ctx.lineCap='round';
    if(name==='clock'){
      ctx.fillStyle='#ffdf31';ctx.beginPath();ctx.arc(12,12,10,0,Math.PI*2);ctx.fill();ctx.stroke();
      ctx.stroke(new Path2D('M12 6V12L16 14'));
    }else ctx.stroke(new Path2D(glyphs[name]));
  }
  window.HudArt = { ready, draw, icon, countdown };
})();
