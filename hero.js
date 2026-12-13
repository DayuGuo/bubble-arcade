/* High-density menu artwork and crisp single-color process controls. */
(() => {
  'use strict';
  const {sheet} = window.BubbleAssets;
  const badge = sheet('badges'), emotes=sheet('hud-icons');
  const cells = { home:6, away:7, wave:9, cheer:11, gg:0, logo:7, cup:11 };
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
  const ready = Promise.all([emotes.load(),badge.load(), coverReady()]);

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
  function draw(ctx, name, x, y, width, height = width) {
    if(name==='heart'){
      window.BubbleObjects.drawBadge(ctx,8,x,y,width);
      return;
    }
    const index = cells[name];
    if(index === undefined)return;
    ctx.drawImage(emotes.image, index%6*96, Math.floor(index/6)*96,96,96,
      Math.round(x),Math.round(y),width,height);
  }
  function icon(canvas, name) {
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
