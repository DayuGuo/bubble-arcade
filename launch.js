/* Title-screen selection, local party preview and the water balloon easter egg. */
'use strict';
window.createLaunch = function({names,chooseMap,ready,playSound,unlockAudio}) {
  const $=id=>document.getElementById(id);
  const modes=[...document.querySelectorAll('[data-play-mode]')];
  const party=$('lineup'), bots=$('play-bots');
  const select=button=>{
    for(const mode of modes)mode.classList.toggle('selected',mode===button);
  };
  function stamp(canvas,index) {
    canvas.width=canvas.height=144;
    const ctx=canvas.getContext('2d');
    ctx.imageSmoothingQuality='high';
    BubbleObjects.drawBadge(ctx,index,0,0,144);
  }
  for(const [index,button] of modes.entries()){
    stamp(button.querySelector('canvas'),index);
    button.addEventListener('focus',()=>select(button));
    button.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')select(button);});
  }
  select(modes[0]);
  function key(event) {
    const index=modes.findIndex(button=>button.classList.contains('selected'));
    const delta={ArrowUp:-1,ArrowDown:1,KeyW:-1,KeyS:1}[event.code];
    if(delta) {
      event.preventDefault();
      modes[(index+delta+modes.length)%modes.length].focus({preventScroll:true});
    } else if(event.key==='Enter' && (modes.includes(event.target)||event.target===document.body)){
      event.preventDefault();
      if(!event.repeat)modes[index].click();
    }
  }

  const seats=names.map((name,i)=>{
    const seat=document.createElement('span'), face=document.createElement('canvas'), tag=document.createElement('b');
    face.width=face.height=128;face.setAttribute('aria-hidden','true');
    BubbleArt.drawPortrait(face,i);
    seat.dataset.seat=i;seat.append(face,tag);
    return seat;
  });
  function lineup(mode,humans,computers){
    const total=mode==='teams'?4:mode==='battle'?humans+computers:humans;
    const players=seats.slice(0,total);
    for (const [i,seat] of players.entries()){
      seat.lastChild.textContent=i<humans?'P'+(i+1)+' '+names[i]:'电脑';
      seat.title=(i<humans?'P'+(i+1):'电脑')+' · '+names[i];
      seat.classList.toggle('bot',i>=humans);
    }
    if(mode==='teams'){
      const vs=document.createElement('i');vs.textContent='VS';players.splice(2,0,vs);
    }
    party.replaceChildren(...players);
    $('play-dialog').dataset.mode=mode;
    const modeButton=modes.find(button=>button.dataset.playMode===mode);
    stamp($('play-icon'),modes.indexOf(modeButton));
    document.querySelector('[data-bots="-1"]').disabled=computers===0;
    document.querySelector('[data-bots="1"]').disabled=computers>=4-humans;
  }
  for(const button of document.querySelectorAll('[data-bots]')){
    button.addEventListener('click',()=>{
      bots.value=String(Number(bots.value)+Number(button.dataset.bots));
      bots.dispatchEvent(new Event('change',{bubbles:true}));
    });
  }

  const dice=$('map-shuffle');
  dice.addEventListener('click',()=>{
    const chosen=document.querySelector('.map-tile[aria-pressed=true]')?.dataset.map;
    const pool=BubbleAdventure.mapIds.filter(id=>id!==chosen);
    if(!document.body.classList.contains('still'))dice.firstElementChild.animate(
      [{transform:'rotate(0)'},{transform:'rotate(360deg)'}],{duration:310,easing:'ease-out'});
    unlockAudio();playSound('item',0);chooseMap(pool[Math.floor(Math.random()*pool.length)]);
  });

  // A click anywhere on the sea tosses a real game bubble. No idle game loop.
  const foam=$('foam');
  let throws=0;
  function toss(x,y,emote){
    if(foam.childElementCount>=8)return;
    const bubble=document.createElement('canvas');
    bubble.width=bubble.height=144;
    bubble.style.left=x+'px';bubble.style.top=y+'px';
    if(emote)HudArt.draw(bubble.getContext('2d'),emote,6,6,132);
    else BubbleObjects.bubble(bubble.getContext('2d'),{timer:++throws%5?2:.5},10,2,124,0,true);
    foam.append(bubble);
    if(document.body.classList.contains('still')){
      setTimeout(()=>bubble.remove(),520);
      return;
    }
    const dx=Math.round(Math.random()*100-50);
    const splash=bubble.animate([
      {transform:'scale(.3)'},
      {transform:'translate('+dx+'px,-65px) scale(1.15)',offset:.45},
      {transform:'translate('+dx+'px,-75px) scale(1)',offset:.82},
      {transform:'translate('+dx+'px,-80px) scale(1.45)',opacity:0}
    ],{duration:emote?1100:640,easing:'ease-out'});
    splash.onfinish=()=>bubble.remove();
  }
  $('cover-art').addEventListener('click',e=>{
    if(!ready())return;
    toss(e.clientX,e.clientY);unlockAudio();playSound('pop');
  });
  return {key,lineup,toss};
};
