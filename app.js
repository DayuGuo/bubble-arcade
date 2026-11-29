(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const maps = {
    sakura: ['春日庭院', 'Spring Courtyard'],
    harbor: ['海风码头', 'Breezy Harbor'],
    garden: ['薄荷花园', 'Mint Garden'],
    market: ['日落集市', 'Sunset Market'],
    reef: ['珊瑚浅滩', 'Coral Cove'],
    snow: ['雪松营地', 'Cedar Camp'],
    ruins: ['遗迹回廊', 'Mosaic Ruins'],
    orchard: ['蜜桃果园', 'Peach Orchard'],
    lava: ['熔岩工坊', 'Ember Works'],
  };
  const modes = {team: '组队战', solo: '大乱斗', duo: '双人合作', versus: '双人对战'};
  const names = ['赤狐', '蓝獭', '金雀', '青蛙'];
  const itemGuide = {
    capacity: ['水泡', '增加同时能放置的水泡数量。'],
    power: ['水滴', '增加十字水柱的射程。'],
    speed: ['跑鞋', '提高本局的基础移动速度。'],
    lightning: ['闪电', '加速 40%，持续 5 秒。'],
    shield: ['盾牌', '抵挡水柱，持续 6 秒。'],
    needle: ['自救针', '被困时按放泡键，消耗一枚即可脱身。'],
  };
  const emoticons = {wave:['👋','你好'], heart:['♥','比心'], cheer:['★','加油'], gg:['GG','好局']};
  const emotes = new Map();
  let inspectedSeat = null, volume = 65, reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let conflictingInvite = '', lastEmoteAt = -Infinity;
  const teamKeys = {
    ArrowUp: [0,0,-1], ArrowDown: [0,0,1], ArrowLeft: [0,-1,0], ArrowRight: [0,1,0],
    KeyW: [0,0,-1], KeyS: [0,0,1], KeyA: [0,-1,0], KeyD: [0,1,0],
  };
  const duoKeys = {...teamKeys, ArrowUp: [1,0,-1], ArrowDown: [1,0,1], ArrowLeft: [1,-1,0], ArrowRight: [1,1,0]};
  const pressed = new Map();
  const drops = new Set();
  let phase = 'ready';
  let mode = 'team';
  let map = 'sakura';
  let game;
  const net = window.BubbleNet;
  const offline = location.protocol === 'file:';
  let onlineView = !offline;
  let netMode = 'versus';
  let busy = false;
  let roomStatus = '';
  let lobbySignature = '';
  let roomRound = null;
  let lastSound = null;
  let interpolation = null;
  let visualGame = null;
  const mySeat = () => net?.session?.seat ?? 0;
  const sharedKeyboard = () => !onlineView && (mode === 'duo' || mode === 'versus');
  let audio;
  let soundEnabled = true;
  let helpResume = false;
  let lastTime = 0, lastPaint = 0;
  let rosterState = '', inventoryState = '';
  const effects = {
    start: [[420,.08], [580,.09], [810,.12]],
    drop: [[310,.065], [190,.05]], burst: [[155,.055], [98,.07]],
    push: [[145,.055],[118,.045]], count: [[450,.065]], go: [[780,.10]],
    item: [[610,.06],[840,.09]], trap: [[460,.07],[260,.12]],
    rescue: [[390,.06],[630,.09]], ko: [[220,.065],[130,.1]],
    win: [[460,.085],[580,.09],[740,.16]], lose: [[340,.08],[270,.08],[195,.13]],
  };

  function unlockAudio() {
    if (!soundEnabled) return;
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (Audio && !audio) audio = new Audio();
      if (audio?.state === 'suspended') audio.resume().catch(() => {});
    } catch { /* Browsers may disable audio on a local page. */ }
  }

  function playSound(event, id) {
    if (!soundEnabled || !volume || !audio || audio.state !== 'running') return;
    if (event === 'end') event = id === 'win' ? 'win' : 'lose';
    if (['item','trap','rescue'].includes(event) && id !== mySeat() && !(sharedKeyboard() && id === 1)) return;
    const notes = effects[event];
    if (!notes) return;
    let at = audio.currentTime;
    for (const [hz, duration] of notes) {
      const oscillator = audio.createOscillator(), gain = audio.createGain();
      oscillator.type = event === 'burst' ? 'triangle' : 'square';
      oscillator.frequency.value = hz;
      gain.gain.setValueAtTime(.0001, at);
      gain.gain.exponentialRampToValueAtTime((event === 'drop' ? .018 : .034) * volume / 65, at + .008);
      gain.gain.exponentialRampToValueAtTime(.0001, at + duration);
      oscillator.connect(gain); gain.connect(audio.destination);
      oscillator.start(at); oscillator.stop(at + duration + .01);
      at += duration;
    }
  }

  function icon(canvas, name) {
    const ctx = canvas.getContext('2d');
    const size = name === 'logo' ? 24 : 16;
    canvas.width = size; canvas.height = size;
    const rect = (x,y,w,h,c) => {ctx.fillStyle=c;ctx.fillRect(x,y,w,h);};
    const navy = '#263c56', sky = '#4ebae6', white = '#f8ffff', pale = '#c7ecfa';
    if (name === 'logo') {
      const colors = {n:'#243d58',b:'#1881b9',a:'#34b0e7',l:'#8ae4fb',w:'#f8ffff',t:'#ffd65d'};
      const rows = [
        '.................nn.....','................nttn....','..........nnn....nn.....','........nnbbbnn.........',
        '......nnbbaaabbnn.......','.....nbbaaaaaalabn......','....nbaalllalllaabn.....','...nbaalwwwlalaaaabn....',
        '...naalwwlllaaaaaabn....','..nbalwwlllaaaaaaaabn...','..nallwllaaaaaaaaaabn...',
        '..nalllaaaaaaaaaaaabn...','..nallaaaaaaaaaaaaabn...','..naaaaaaaaaaaaaaabbn...',
        '..nbaaaaaaaaaaaaalbbn...','...nbaaaaaaaaaaaalbn....','...nbbaaaaaaaaallbbn....',
        '....nbbaaaaaalllbbn.....','.....nbbbaaaaabbbn......','......nnbbbbbbbnn.......',
        '........nnnnnnn.........',
      ];
      rows.forEach((row,y) => [...row].forEach((c,x) => { if (colors[c]) rect(x,y+1,1,1,colors[c]); }));
      return;
    }
    if (name === 'volume' || name === 'mute') {
      rect(2,6,3,4,pale); rect(5,5,2,6,pale); rect(7,3,2,10,white);
      if(name === 'volume') {
        rect(10,5,1,2,pale);rect(11,7,1,2,pale);rect(10,9,1,2,pale);
        rect(12,3,1,2,pale);rect(13,5,1,2,pale);rect(14,7,1,2,pale);rect(13,9,1,2,pale);rect(12,11,1,2,pale);
      } else { for(let i=0;i<5;i++){rect(10+i,6+i,1,1,'#f4bb97');rect(10+i,10-i,1,1,'#f4bb97');} }
    } else if(name === 'smile') {
      rect(3,2,10,12,pale);rect(2,4,12,8,pale);rect(5,5,2,2,navy);rect(10,5,2,2,navy);
      rect(5,9,1,1,navy);rect(6,10,4,1,navy);rect(10,9,1,1,navy);
    } else if(name === 'gear') {
      rect(6,1,4,14,pale);rect(1,6,14,4,pale);rect(3,3,10,10,pale);
      rect(5,5,6,6,navy);rect(7,6,2,4,pale);rect(6,7,4,2,pale);
    } else if(name === 'bag') {
      rect(4,1,8,2,navy);rect(4,3,2,3,navy);rect(10,3,2,3,navy);
      rect(2,5,12,9,navy);rect(4,14,8,1,navy);rect(3,6,10,6,'#c99560');
      rect(4,8,8,4,'#efd4a7');rect(6,7,4,3,'#8b6953');rect(7,7,2,2,'#f4c95d');
    } else if(name === 'expand' || name === 'shrink') {
      for(const [x,y,dx,dy] of [[2,2,1,1],[13,2,-1,1],[2,13,1,-1],[13,13,-1,-1]]) {
        for(let n=0;n<5;n++){rect(x+n*dx,y+(name==='shrink'?3:0)*dy,1,2,pale);rect(x+(name==='shrink'?3:0)*dx,y+n*dy,2,1,pale);}
      }
    } else if (name === 'pad') {
      rect(4,3,8,1,navy);rect(2,4,12,2,navy);rect(1,6,14,6,navy);rect(2,12,4,1,navy);rect(10,12,4,1,navy);
      rect(3,5,10,6,sky);rect(2,7,12,4,sky);rect(3,6,5,1,pale);
      rect(4,7,1,3,navy);rect(3,8,3,1,navy);rect(10,8,2,2,'#fdcf58');rect(12,6,1,2,'#fbf7d8');
    } else if(name === 'tune') {
      for(const [y,x] of [[3,5],[7,10],[11,5]]) {rect(1,y+1,14,2,navy);rect(x-1,y-1,4,5,navy);rect(x,y,2,3,sky);}
    } else if(name === 'map') {
      rect(1,3,5,11,navy);rect(6,2,5,11,navy);rect(11,3,4,11,navy);
      rect(2,4,3,8,'#9ad2ac');rect(6,3,4,8,'#ffdf83');rect(11,4,3,8,'#79c9db');rect(7,5,2,2,'#b65e42');
    } else if(name === 'keyboard') {
      rect(1,3,14,10,navy);rect(2,4,12,8,'#aacbe1');rect(3,5,10,6,'#e9f2f4');
      for(let x=3;x<=12;x+=3){rect(x,6,2,1,navy);rect(x,8,2,1,navy);}rect(5,10,6,1,navy);
    } else if(name === 'clock') {
      rect(6,1,5,2,'#f3cd68');rect(7,3,3,2,pale);rect(4,5,8,1,white);rect(3,6,10,6,white);rect(4,12,8,1,white);
      rect(5,6,6,6,'#365371');rect(7,7,1,3,'#ffe28d');rect(8,9,2,1,'#ffe28d');
    } else if(name === 'play') {
      for(let i=0;i<7;i++)rect(3+i,2+i,1,13-2*i,navy);
    } else if(name === 'pause') {
      rect(3,2,4,12,navy);rect(9,2,4,12,navy);rect(4,3,1,9,sky);rect(10,3,1,9,sky);
    } else if(name === 'cup') {
      rect(1,2,14,5,navy);rect(2,3,12,3,'#ffc44d');rect(3,4,10,2,'#fff8d1');rect(4,2,8,6,'#e9a228');
      rect(5,2,6,6,'#ffcd4a');rect(5,3,2,4,'#fff29b');rect(6,8,4,2,navy);rect(7,10,2,2,'#c58a30');rect(4,12,8,2,navy);
    }
  }

  function mapThumbnail() {
    BubbleArt.drawMapThumb($('map-thumb'), map);
    $('map-name').textContent = maps[map][0];
    $('map-en').textContent = maps[map][1];
    $('map').value=map;
    $('arena-title').textContent=maps[map][0];
    document.querySelectorAll('.map-tile').forEach(button =>
      button.setAttribute('aria-pressed', String(button.dataset.map===map)));
  }

  function buildGallery() {
    $('map-count').textContent=Object.keys(maps).length+' 张地图';
    for(const [key, [name]] of Object.entries(maps)) {
      $('map').add(new Option(name, key));
      const button=document.createElement('button');
      button.type='button'; button.className='map-tile'; button.dataset.map=key;
      const art=document.createElement('canvas'); art.width=80; art.height=44; art.setAttribute('aria-hidden','true');
      const title=document.createElement('span');title.textContent=name;
      button.append(art,title); $('map-gallery').append(button);
      BubbleArt.drawMapThumb(art,key);
      button.addEventListener('click',()=>selectMap(key));
    }
  }

  function keyRow(action, keys, alternate) {
    const row = document.createElement('div'); row.className = 'key-row';
    const text = document.createElement('span'); text.textContent = action;
    const list = document.createElement('span'); list.className = 'key-list';
    for(const key of keys){const k=document.createElement('kbd'); k.textContent=key;list.append(k);}
    if(alternate){const or=document.createElement('small');or.textContent='或';list.append(or);
      const k=document.createElement('kbd');k.className='alt-key';k.textContent=alternate;list.append(k);}
    row.append(text,list); return row;
  }

  function renderKeys() {
    const guide=$('key-guide');
    if(sharedKeyboard()) guide.replaceChildren(keyRow('1P 移动 / 水球',['WASD','空格']),keyRow('2P 移动 / 水球',['↑↓←→','Enter']),keyRow('暂停 / 继续',['Esc']));
    else guide.replaceChildren(keyRow('移动角色',['↑','←','↓','→'],'WASD'),keyRow('放泡 / 自救',['Space']),keyRow('暂停 / 继续',['Esc']));
    $('guide-keys').textContent=sharedKeyboard() ? '1P 用 WASD 移动、空格放水球。2P 用方向键移动、回车放水球。Esc 暂停。' :
      '方向键或 WASD 移动，空格放水球，Esc 暂停。触屏设备也可使用场地下方的方向键。';
  }

  function newGame() {
    game = BubbleGame.createGame({mode, map, sound:playSound});
    inspectedSeat=null;
    emotes.clear();
    rosterState='';inventoryState='';
    renderKeys(); mapThumbnail(); refreshHud(); paint(0);
  }

  function updateRoster() {
    const selected=inspectedSeat??mySeat();
    const state=game.players.map(p=>[p.alive,!!p.trapped,p.items,p.bot,p.shield>0,p.boost>0].join(':')).join('|')+'|'+selected+'|'+mySeat();
    if(state===rosterState)return;
    rosterState=state;
    const roster=$('roster');
    const focused=roster.contains(document.activeElement)?document.activeElement.dataset.seat:null;
    roster.replaceChildren();
    for(const p of game.players) {
      const status=!p.alive?'出局':p.trapped?'受困':p.shield>0?'护盾':p.boost>0?'加速':p.bot?'CPU':p.id===mySeat()?'你':'玩家';
      const el=document.createElement('button');
      el.type='button';el.dataset.seat=p.id;el.className='player'+(!p.alive?' dead':p.trapped?' trapped':'');
      el.setAttribute('aria-pressed',String(p.id===selected));
      const av=document.createElement('canvas');av.width=32;av.height=32;av.className='avatar';av.setAttribute('aria-hidden','true');
      const text=document.createElement('span'), name=document.createElement('b'), tag=document.createElement('small'), count=document.createElement('span');
      name.textContent=names[p.id];tag.textContent='P'+(p.id+1)+' · '+status;
      count.className='picked';count.textContent='拾取 '+p.items;
      el.title='查看'+names[p.id]+'的道具口袋';el.setAttribute('aria-controls','inventory');
      text.append(name,tag);el.append(av,text,count);roster.append(el);BubbleArt.drawPortrait(av,p.id,{face:true});
      if(String(p.id)===focused)el.focus({preventScroll:true});
    }
  }

  function itemImage(type) {
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=24;canvas.setAttribute('aria-hidden','true');
    BubbleArt.drawItemIcon(canvas,type);
    return canvas;
  }

  function updatePocket() {
    const p=game.players[inspectedSeat??mySeat()] || game.players[0];
    const boost=Math.ceil(p.boost || 0), shield=Math.ceil(p.shield || 0);
    const key=[p.id,p.items,p.needles,boost,shield,p.power,p.capacity,p.speed,...Object.keys(itemGuide).map(type=>p.pickups?.[type]||0)].join('|');
    if(key===inventoryState)return;
    inventoryState=key;
    $('inventory-label').textContent='P'+(p.id+1)+' '+names[p.id]+(p.id===mySeat()?' · 你':'');
    $('bag-total').textContent='共拾取 '+p.items+' 件';
    for(const tile of $('inventory').children) {
      const count=p.pickups?.[tile.dataset.item]||0;
      tile.lastElementChild.textContent=String(count);
      tile.dataset.owned=String(count>0);
    }
    $('abilities').textContent='水泡容量 '+p.capacity+' · 射程 '+p.power+' · 速度 Lv.'+(1+Math.round((p.speed-3.55)/.42));
    const active=[];
    if(boost)active.push('加速 '+boost+' 秒');
    if(shield)active.push('护盾 '+shield+' 秒');
    if(p.needles)active.push('可用自救针 ×'+p.needles);
    $('effect-state').hidden=!active.length;$('effect-state').textContent=active.join(' · ');
  }

  function updateScores() {
    const teamPlay=mode==='duo'||mode==='team';
    const others=game.players.slice(1);
    const sides=teamPlay ? [0,1].map(team=>game.players.filter(p=>p.team===team).reduce((sum,p)=>sum+p.kos,0)) :
      [game.players[0].kos,Math.max(...others.map(p=>p.kos))];
    const labels=teamPlay?['一队','二队']:mode==='solo'?['P1','最高对手']:['P1','P2'];
    for(const [i,id] of ['score-home','score-away'].entries()) {
      const node=$(id);
      if(node.firstChild?.textContent===labels[i] && node.lastChild.textContent===String(sides[i]))continue;
      const label=document.createElement('small'), score=document.createElement('b');
      label.textContent=labels[i];score.textContent=sides[i];node.replaceChildren(label,score);
      node.title=labels[i]+'击败 '+sides[i]+' 人';node.setAttribute('aria-label',node.title);
    }
  }

  const countGlyphs = {
    '1':['00100','01100','00100','00100','00100','00100','01110'],
    '2':['01110','11011','00011','00110','01100','11000','11111'],
    '3':['11110','00011','00011','01110','00011','00011','11110'],
    G:['01111','11000','11000','11011','11001','11001','01111'],
    O:['01110','11011','11011','11011','11011','11011','01110'],
    '!':['1','1','1','1','1','0','1'],
  };
  let introText='';
  function updateRoundIntro() {
    const node=$('round-intro');
    const value=phase==='playing' && game.countdown>0 ? String(Math.ceil(game.countdown)) :
      phase==='playing' && game.countdown===0 && game.stats.elapsed<.42 ? 'GO!' : '';
    if(value===introText)return;
    introText=value;node.hidden=!value;
    if(!value)return;
    const glyphs=[...value].map(letter=>countGlyphs[letter]);
    const width=glyphs.reduce((sum,g)=>sum+g[0].length+1, -1);
    const digits=$('round-digit');digits.width=width+5;
    const ctx=digits.getContext('2d');
    const strokes=[];
    let pos=2;
    for(const glyph of glyphs) {
      for(let y=0;y<glyph.length;y++)for(let x=0;x<glyph[y].length;x++)if(glyph[y][x]==='1')strokes.push([pos+x,y+1]);
      pos+=glyph[0].length+1;
    }
    ctx.clearRect(0,0,digits.width,digits.height);
    ctx.fillStyle='#1d3551';for(const [x,y] of strokes)ctx.fillRect(x-1,y-1,3,4);
    for(const [x,y] of strokes){ctx.fillStyle=y<4?'#fff2a0':'#ffca4a';ctx.fillRect(x,y,1,1);}
    const label=value==='GO!'?'开战！':sharedKeyboard()?'看好 1P 和 2P 的位置':'你是 '+(mySeat()+1)+'P · '+names[mySeat()];
    $('round-call').textContent=label;
    announce(value==='GO!'?'开战':value+'，'+label);
    playSound(value==='GO!'?'go':'count');
  }

  function refreshHud() {
    updateRoundIntro();
    const seconds=Math.max(0,Math.ceil(game.timeLeft));
    const time=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
    if($('clock').textContent!==time) $('clock').textContent=time;
    $('clock').parentElement.classList.toggle('urgent',seconds<=15);
    updateRoster();updateScores();updatePocket();
    const p=game.players[mySeat()] || game.players[0];
    const localName=names[p.id], teams=mode==='duo'||mode==='team';
    const spawn=p.id===0?'左上角':mode==='versus'?'右上角':'左下角';
    const playerStatus=!p.alive?(teams && !game.result?'你已出局，队友仍可争取胜利。':'你已出局。'):p.trapped?
      (p.needles?'你被困住了，按放泡键使用自救针。':teams?'你被困住了，等待队友救援。':'你被水泡困住了！'):(p.id+1)+'P '+localName+' · 出生在'+spawn;
    if($('live-player').textContent!==playerStatus)$('live-player').textContent=playerStatus;
    const dropLabel=$('touch-drop').lastElementChild;
    const action=p.trapped && p.needles?'用自救针':'放水泡';
    if(dropLabel.textContent!==action)dropLabel.textContent=action;
  }

  function paint(time) {
    let visible = game;
    if (interpolation && net?.session && phase==='playing') {
      const fraction=Math.min(1, (performance.now()-interpolation.at)/interpolation.duration);
      Object.assign(visualGame,game);
      visualGame.players=game.players.map((p,i)=>{
        const from=interpolation.from[i];
        return from ? {...p, x:from.x+(p.x-from.x)*fraction, y:from.y+(p.y-from.y)*fraction} : p;
      });
      visible=visualGame;
    }
    const shown={};
    for(const [seat,entry] of emotes) {
      if(entry.until>performance.now())shown[seat]=entry.id;
      else emotes.delete(seat);
    }
    const board=$('board');
    BubbleArt.drawBoard(board,visible,{time,map,reducedMotion,emotes:shown});
    const ratio=String(board.width/board.height);
    if(document.body.style.getPropertyValue('--board-ratio')!==ratio)document.body.style.setProperty('--board-ratio',ratio);
  }
  function announce(text){$('announce').textContent=text;}
  function clearInput(){
    pressed.clear();drops.clear();
    if(net?.session)net.setInput({dx:0,dy:0,drop:false});
  }
  function changePhase(value) {
    clearInput(); phase=value;document.body.dataset.phase=phase;updateRoundIntro();
    const badge=$('phase-badge');badge.dataset.phase=phase;
    badge.lastElementChild.textContent={ready:'准备中',playing:'对战中',paused:'已暂停',ended:'已结束'}[phase];
    $('setup').hidden=phase!=='ready';$('live-panel').hidden=phase==='ready';
    $('setting-title').lastElementChild.textContent=phase==='ready'?'对局设置':'对局信息';
    $('live-desc').textContent=maps[map][0]+' · '+modes[mode];
    $('board-overlay').hidden=phase==='ready'||phase==='playing';
    $('pause').textContent=phase==='paused'?'继续对战':phase==='ended'?'再来一局':'暂停对战';
    if(phase==='paused'||phase==='ended') {
      const outcome=BubbleGame.outcomeFor(game,mySeat());
      const own=game.players[mySeat()] || game.players[0];
      $('overlay-title').textContent=phase==='paused'?'对局暂停':({win:'你赢了！',lose:'惜败，再来一局？',draw:'平局！'}[outcome]);
      $('overlay-text').textContent=phase==='paused'?'按 Esc 或点下方按钮继续。':'用时 '+Math.ceil(game.stats.elapsed)+' 秒 · 拾取 '+own.items+' 件 · 击败 '+own.kos+' 人 · 救援 '+own.rescues+' 次';
      $('overlay-primary').textContent=phase==='paused'?'继续对战':'再来一局';
      icon($('overlay-icon'),phase==='paused'?'pause':outcome==='win'?'cup':'logo');
      announce($('overlay-title').textContent);
    }
  }

  function startGame() {
    unlockAudio();
    if(onlineView) {
      if(offline){$('offline-tip').hidden=false;return;}
      if(net.session)roomAction(()=>net.start());
      else roomAction(()=>net.create({mode:netMode,map}));
      return;
    }
    newGame();changePhase('playing');lastTime=0;
    playSound('start');announce('对战开始，你是左上角的'+names[0]+'。');
    $('board').focus({preventScroll:true});
    if(window.innerWidth<=740)$('arena').scrollIntoView({block:'start'});
  }

  function resume() {
    if(phase!=='paused')return;
    if(net?.session){roomAction(()=>net.resume());return;}
    changePhase('playing');lastTime=0;$('board').focus({preventScroll:true});
  }
  function pause() {
    if(phase!=='playing')return;
    if(net?.session){roomAction(()=>net.pause());return;}
    changePhase('paused');$('overlay-primary').focus({preventScroll:true});
  }
  function returnLobby() {
    if(net?.session){if(mySeat()===0)roomAction(()=>net.lobby());else showMessage('请等房主返回房间，或点「离开」退出。');return;}
    newGame();changePhase('ready');$('start').focus({preventScroll:true});
  }
  function openHelp(){
    helpResume=phase==='playing' && !net?.session;
    clearInput();
    if(helpResume) pause();
    $('guide-dialog').showModal();
  }

  function frame(stamp) {
    const dt=lastTime ? Math.min(.06,(stamp-lastTime)/1000) : 1/60;
    lastTime=stamp;
    if(phase==='playing') {
      const inputs=[{dx:0,dy:0,drop:drops.has(0)},{dx:0,dy:0,drop:drops.has(1)}];
      for(const [id,dx,dy] of pressed.values()){inputs[id].dx=dx;inputs[id].dy=dy;}
      drops.clear();
      if(net?.session) {
        if(!document.hidden && document.hasFocus())net.setInput(inputs[0]);
      } else {
        game.update(dt,inputs);refreshHud();
        if(game.result){changePhase('ended');$('overlay-primary').focus({preventScroll:true});}
      }
    }
    if ((phase==='playing' || phase==='ended' || phase==='ready') && stamp-lastPaint >= (phase==='playing'?15:160)) {
      lastPaint=stamp;paint(phase==='playing'?game.stats.elapsed:phase==='ready'?stamp/1000:game.stats.elapsed);
    }
    window.requestAnimationFrame(frame);
  }

  function toggleSound(event) {
    soundEnabled=!soundEnabled;
    try{localStorage.setItem('bubble-arcade-audio',String(soundEnabled));}catch{}
    renderSound();if(soundEnabled){unlockAudio();playSound('item',0);}
    if(phase==='playing' && event.detail>0)$('board').focus({preventScroll:true});
  }
  function renderSound() {
    const button=$('sound-toggle'), label=soundEnabled?'关闭音效':'开启音效';
    icon(button.firstElementChild,soundEnabled?'volume':'mute');button.setAttribute('aria-pressed',String(soundEnabled));button.setAttribute('aria-label',label);button.title=label;
  }
  function fullscreenState() {
    const full=!!(document.fullscreenElement||document.webkitFullscreenElement);
    const label=full?'退出全屏':'进入全屏';
    $('fullscreen').setAttribute('aria-label',label);$('fullscreen').title=label;$('fullscreen').lastElementChild.textContent=label;icon($('fullscreen').firstElementChild,full?'shrink':'expand');
  }

  function showMessage(message) {
    const element=$('room-message');
    element.textContent=message || '';
    element.hidden=!message;
  }

  function renderTransport() {
    const node=$('transport'), route=net.transport || {kind:'server'};
    const names={direct:'设备直连', 'local-server':'本机服务器入口', 'lan-server':'局域网服务器', server:'房间服务器'};
    const rtt=Number.isFinite(route.rttMs)?' · '+Math.round(route.rttMs)+' ms':'';
    const text=roomStatus==='reconnecting'?'正在重连…':(names[route.kind]||'房间服务器')+rtt;
    if(node.textContent!==text)node.textContent=text;
    node.dataset.route=route.kind;
    node.title='当前对战数据线路与实测往返时间';
  }

  function renderRoomControls() {
    const session=net?.session, state=net?.state;
    const guest=!!session && session.seat===1;
    const missing=!!session && !state?.players.every(p=>p.connected && p.occupied);
    const reconnecting=roomStatus==='reconnecting' && !!session;
    $('play-tabs').hidden=!!session;
    $('local-tab').setAttribute('aria-pressed',String(!onlineView));
    $('net-tab').setAttribute('aria-pressed',String(onlineView));
    $('local-modes').hidden=onlineView;
    $('room-modes').hidden=!onlineView;
    $('room-modes').disabled=guest || busy || reconnecting;
    $('map').disabled=guest || busy || reconnecting;
    document.querySelectorAll('.map-tile').forEach(b=>b.disabled=$('map').disabled);
    $('offline-tip').hidden=!(onlineView && offline);
    $('join-form').hidden=!onlineView || offline || !!session;
    $('join-form').querySelector('button').disabled=busy;
    $('room-banner').hidden=!session;
    renderTransport();
    $('local-tab').disabled=busy;
    $('net-tab').disabled=busy;
    $('back-lobby').hidden=guest;
    $('back-lobby').textContent=session?'返回房间换地图':'返回大厅';
    if(session) {
      $('room-code').textContent=session.code;
      $('invite-link').value=session.inviteUrl || '';
      $('copy-invite').disabled=!session.inviteUrl;
      $('invite-tip').hidden=!!session.inviteUrl;
      const seats=$('room-seats');seats.replaceChildren();
      for(const player of state?.players || []) {
        const el=document.createElement('span');
        const role=player.seat===0?'房主':'好友';
        el.className=player.connected?'connected':'';
        el.textContent=player.occupied ? role+(player.seat===session.seat?'（你）':'')+(player.connected?'':' · 已断线') : '等待好友加入';
        seats.append(el);
      }
    }
    let action='开始对战';
    if(onlineView) {
      if(offline) action='请先启动联机服务';
      else if(!session)action='创建双人房';
      else if(reconnecting)action='正在重连…';
      else if(guest)action='等待房主开局';
      else if(missing)action='等待好友加入…';
    }
    $('start-label').textContent=action;
    $('start').disabled=busy || guest || missing || reconnecting || (onlineView&&offline);
    $('quick-start').disabled=$('start').disabled;
    $('quick-start').textContent=onlineView && !session?'建房':'▶ 开始';
    $('pause').disabled=$('overlay-primary').disabled=busy || (!!session && (missing || reconnecting || (guest && phase==='ended')));
    if(guest && phase==='ended') $('pause').textContent=$('overlay-primary').textContent='等待房主再来一局';
    if(phase==='paused' && session && state?.reason==='disconnect') {
      $('overlay-title').textContent=missing?'等待好友重连':'好友已重连';
      $('overlay-text').textContent=missing?'对局已保留，好友返回后可以继续。':'两位玩家已到齐，可以继续对战。';
    }
  }

  function selectView(chooseOnline) {
    if(net?.session && !chooseOnline)return;
    onlineView=chooseOnline;
    mode=onlineView ? netMode : document.querySelector('[name="mode"]:checked').value;
    interpolation=null;visualGame=null;
    showMessage('');newGame();changePhase('ready');renderRoomControls();
  }

  async function roomAction(operation) {
    if(busy)return;
    busy=true;showMessage('');renderRoomControls();
    try { await operation(); }
    catch(error) { showMessage(error.message || '连接房间失败，请重试。'); }
    finally { busy=false;renderRoomControls(); }
  }

  function selectMap(key) {
    if(phase!=='ready' || !maps[key] || (net?.session && mySeat()!==0))return;
    if(net?.session)roomAction(()=>net.configure({map:key,mode:netMode}));
    else {map=key;newGame();}
  }

  function handleRoom(state) {
    if(!state || !net.session)return;
    const oldMode=mode,oldMap=map;
    onlineView=true;netMode=mode=state.mode;map=state.map;
    $('map').value=map;
    const radio=document.querySelector('[name="room-mode"][value="'+mode+'"]');
    if(radio)radio.checked=true;
    const incoming=state.phase==='lobby'?'ready':state.phase;
    const firstRoom=lobbySignature==='';
    const freshRound=state.round!==roomRound;
    if(freshRound){inspectedSeat=null;emotes.clear();}
    const phaseChange=incoming!==phase || firstRoom;
    const now=performance.now();
    if(state.game) {
      const oldVisual=visualGame?.players || game?.players;
      interpolation=(!phaseChange && !freshRound && oldVisual) ? {
        from:oldVisual.map(p=>({x:p.x,y:p.y})), at:now,
        duration:Math.min(100,Math.max(28,now-(interpolation?.at??now-50))),
      } : null;
      if(!visualGame || freshRound)visualGame={};
      game=state.game;
      if(!interpolation)Object.assign(visualGame,game);
    } else if(phaseChange||oldMode!==mode||oldMap!==map||firstRoom) {
      interpolation=null;visualGame=null;newGame();
    }
    roomRound=state.round;
    if(phaseChange || (freshRound && state.game)) {
      changePhase(incoming);renderKeys();mapThumbnail();
      if(phase==='playing'){
        unlockAudio();
        if(freshRound || firstRoom)playSound('start');
        $('board').focus({preventScroll:true});
        if(window.innerWidth<=740)$('arena').scrollIntoView({block:'start'});
      } else if(phase==='ended') {
        announce($('overlay-title').textContent);
      }
    }
    if(state.game) {
      refreshHud();
      if(phase!=='playing')paint(game.stats.elapsed);
    }
    const sounds=state.sounds || [];
    for(const sound of sounds){
      if(lastSound!==null && sound.id>lastSound) {
        const detail=sound.name==='end'?BubbleGame.outcomeFor(game,mySeat()):sound.detail;
        playSound(sound.name,detail);
      }
    }
    if(sounds.length)lastSound=sounds[sounds.length-1].id;
    else if(lastSound===null)lastSound=0;
    const signature=[state.code,state.round,state.phase,state.reason,mode,map,
      ...state.players.map(p=>Number(p.connected)+':'+Number(p.occupied))].join('-');
    if(signature!==lobbySignature) {lobbySignature=signature;renderRoomControls();}
    if(firstRoom && incoming==='ready' && window.innerWidth<=740)
      $('room-banner').scrollIntoView({block:'nearest'});
  }

  function clearRoom() {
    lastSound=null;roomRound=null;roomStatus='';lobbySignature='';
    $('invite-link').hidden=true;
    $('switch-invite').hidden=true;conflictingInvite='';
    selectView(true);
    if(!offline && location.search) {
      const url=new URL(location.href);url.searchParams.delete('room');history.replaceState(null,'',url);
    }
  }

  async function connectOnOpen() {
    const invitation=net.roomFromUrl();
    if(invitation)$('join-code').value=invitation;
    await roomAction(async()=>{
      // A reload reclaims its seat; a fresh invitation joins as the guest.
      const restored=await net.reconnect();
      if(invitation && (!restored || !net.session))await net.join(invitation);
      else if(restored && invitation && net.session.code!==invitation) {
        conflictingInvite=invitation;$('switch-invite').hidden=false;
        showMessage('已恢复房间 '+net.session.code+'。这份邀请属于 '+invitation+'。');
      }
    });
  }

  $('local-tab').addEventListener('click',()=>selectView(false));
  $('net-tab').addEventListener('click',()=>selectView(true));
  $('friends-link').addEventListener('click',()=>{
    if(phase==='playing' && !net?.session){pause();return;}
    if(phase!=='ready' && !net?.session)returnLobby();
    if(!net?.session)selectView(true);
    document.querySelector('.settings').scrollIntoView({block:'nearest'});
  });
  document.querySelectorAll('[name="room-mode"]').forEach(r=>r.addEventListener('change',e=>{
    const selected=e.target.value;
    if(net.session)roomAction(()=>net.configure({mode:selected,map}));
    else {netMode=mode=selected;newGame();}
  }));
  $('join-form').addEventListener('submit',e=>{
    e.preventDefault();unlockAudio();
    let input=$('join-code').value.trim();
    if(/^https?:\/\//i.test(input)) {
      try {
        const url=new URL(input);
        input=url.searchParams.get('room')||'';
        if(url.origin!==location.origin){showMessage('这份邀请来自另一台服务器，请直接在浏览器打开邀请链接。');return;}
      } catch {input='';}
    }
    const code=input.toUpperCase();
    if(!/^[A-Z2-9]{6}$/.test(code)){showMessage('请输入 6 位房间码，或粘贴邀请链接。');return;}
    roomAction(()=>net.join(code));
  });
  $('switch-invite').addEventListener('click',()=>roomAction(async()=>{
    const code=conflictingInvite;
    await net.leave();
    clearRoom();
    $('join-code').value=code;
    await net.join(code);
  }));
  $('leave-room').addEventListener('click',()=>roomAction(async()=>{
    await net.leave();clearRoom();
  }));
  $('copy-invite').addEventListener('click',async()=>{
    const field=$('invite-link');
    if(!net?.session)return;
    try{
      if(navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(field.value);
      else {
        field.hidden=false;field.select();
        if(!document.execCommand('copy'))throw Error('manual');
      }
      field.hidden=true;showMessage('已复制邀请链接，发给好友即可加入。');
    }catch {field.hidden=false;field.select();showMessage('请复制上方的邀请链接，发给好友。');}
  });
  net.on('state',handleRoom);
  net.on('transport',renderTransport);
  function showEmote({seat,id}) {
    if(!Object.hasOwn(emoticons,id) || !game?.players[seat])return;
    emotes.set(seat,{id,until:performance.now()+2300});
    announce(names[seat]+'：'+emoticons[id][1]);
    if(phase==='paused')paint(game.stats.elapsed);
  }
  net.on('emote',showEmote);
  net.on('status',status=>{
    roomStatus=status;
    if(status==='expired' || status==='closed') {
      clearRoom();
      if(status==='expired')showMessage('房间已关闭或已过期，可以重新创建或加入。');
    } else {
      if(status==='reconnecting'){clearInput();showMessage('连接中断，正在尝试重连…');}
      if(status==='connected'){lastSound=null;showMessage('');}
      renderRoomControls();
    }
  });

  document.querySelectorAll('[data-icon]').forEach(c=>icon(c,c.dataset.icon));
  window.drawGardenBanner($('hero-art'));
  const remember=(key,value)=>{try{localStorage.setItem('bubble-arcade-'+key,String(value));}catch{}};
  try {
    soundEnabled=localStorage.getItem('bubble-arcade-audio')!=='false';
    const level=localStorage.getItem('bubble-arcade-volume');
    if(level!==null && Number.isFinite(Number(level)))volume=Math.max(0,Math.min(100,Number(level)));
    const motion=localStorage.getItem('bubble-arcade-reduce-motion');
    if(motion!==null)reducedMotion=motion==='true';
  }catch{}
  $('volume').value=volume;$('volume-value').value=volume+'%';
  $('volume').addEventListener('input',()=>{
    volume=Number($('volume').value);$('volume-value').value=volume+'%';remember('volume',volume);
  });
  $('volume').addEventListener('change',()=>{unlockAudio();playSound('count');});
  $('reduce-motion').checked=reducedMotion;
  $('reduce-motion').addEventListener('change',()=>{
    reducedMotion=$('reduce-motion').checked;remember('reduce-motion',reducedMotion);
    paint(game.stats.elapsed);
  });
  const closeEmotes=()=>{$('emote-menu').hidden=true;$('emote-toggle').setAttribute('aria-expanded','false');};
  $('emote-toggle').addEventListener('click',()=>{
    const menu=$('emote-menu');menu.hidden=!menu.hidden;
    $('emote-toggle').setAttribute('aria-expanded',String(!menu.hidden));
    if(!menu.hidden)menu.firstChild.focus({preventScroll:true});
  });
  document.addEventListener('click',event=>{if(!event.target.closest('.emote-tool'))closeEmotes();});
  for(const [id,[glyph,label]] of Object.entries(emoticons)) {
    const button=document.createElement('button');button.type='button';button.dataset.emote=id;
    button.textContent=glyph+' '+label;
    button.addEventListener('click',async()=>{
      closeEmotes();$('board').focus({preventScroll:true});
      if(performance.now()-lastEmoteAt<1200)return;
      lastEmoteAt=performance.now();
      if(net.session) {
        try{await net.emote(id);}catch(error){showMessage(error.message||'表情发送失败。');}
      } else showEmote({seat:mySeat(),id});
    });
    $('emote-menu').append(button);
  }
  $('preferences').addEventListener('click',()=>{
    helpResume=phase==='playing' && !net.session;clearInput();
    if(helpResume)pause();
    $('pref-dialog').showModal();
  });
  $('close-prefs').addEventListener('click',()=>$('pref-dialog').close());
  $('pref-dialog').addEventListener('close',()=>{if(helpResume && !document.hidden)resume();helpResume=false;});
  $('roster').addEventListener('click',e=>{
    const player=e.target.closest('button[data-seat]');
    if(!player)return;
    inspectedSeat=Number(player.dataset.seat);updateRoster();updatePocket();
    if(window.matchMedia('(max-width:700px)').matches && phase!=='playing')document.querySelector('.satchel').scrollIntoView({block:'nearest'});
    else if(phase==='playing')$('board').focus({preventScroll:true});
  });
  for(const [type,[name,detail]] of Object.entries(itemGuide)) {
    const item=document.createElement('div');item.className='inventory-item';item.dataset.item=type;item.title=detail;
    const label=document.createElement('span');label.textContent=name;
    item.append(itemImage(type),label,document.createElement('b'));$('inventory').append(item);
    const entry=document.createElement('div'), title=document.createElement('b');
    entry.className='guide-item';title.textContent=name;
    entry.append(itemImage(type),title,document.createTextNode(detail));$('guide-items').append(entry);
  }
  renderSound();$('sound-toggle').addEventListener('click',toggleSound);
  if(!(document.documentElement.requestFullscreen||document.documentElement.webkitRequestFullscreen)) $('fullscreen').hidden=true;
  $('fullscreen').addEventListener('click',async(event)=>{
    try{
      if(document.fullscreenElement||document.webkitFullscreenElement) await (document.exitFullscreen||document.webkitExitFullscreen).call(document);
      else await (document.documentElement.requestFullscreen||document.documentElement.webkitRequestFullscreen).call(document.documentElement);
    }catch{announce('当前浏览器未开启全屏权限。');}
    if(phase==='playing' && event.detail>0)$('board').focus({preventScroll:true});
  });
  for(const event of ['fullscreenchange','webkitfullscreenchange']) document.addEventListener(event,fullscreenState);
  $('map').addEventListener('change',e=>selectMap(e.target.value));
  document.querySelectorAll('[name="mode"]').forEach(r=>r.addEventListener('change',e=>{if(phase==='ready'){mode=e.target.value;newGame();}}));
  $('start').addEventListener('click',startGame);
  $('quick-start').addEventListener('click',startGame);
  $('pause').addEventListener('click',()=>phase==='ended'?startGame():phase==='playing'?pause():resume());
  $('overlay-primary').addEventListener('click',()=>phase==='ended'?startGame():resume());
  $('back-lobby').addEventListener('click',returnLobby);
  function visitLobby(){
    if(phase==='playing')pause();
    else if(phase==='paused'||phase==='ended')returnLobby();
    else window.scrollTo({top:0});
  }
  $('lobby-link').addEventListener('click',visitLobby);
  document.querySelector('.brand').addEventListener('click',visitLobby);
  document.querySelectorAll('[data-help]').forEach(b=>b.addEventListener('click',openHelp));
  for(const id of ['got-it','close-help']) $(id).addEventListener('click',()=>$('guide-dialog').close());
  $('guide-dialog').addEventListener('close',()=>{if(helpResume && !document.hidden)resume();helpResume=false;});
  $('guide-dialog').addEventListener('click',e=>{if(e.target===$('guide-dialog')){const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close();}});

  window.addEventListener('keydown',e=>{
    if($('guide-dialog').open || $('pref-dialog').open || e.metaKey || e.ctrlKey || e.altKey)return;
    if(!$('emote-menu').hidden && e.code==='Escape'){e.preventDefault();closeEmotes();$('emote-toggle').focus();return;}
    if(e.code==='Escape' && (phase==='playing'||phase==='paused')){e.preventDefault();if(!e.repeat){if(phase==='playing')pause();else resume();}return;}
    if(phase!=='playing')return;
    const movement=(sharedKeyboard()?duoKeys:teamKeys)[e.code];
    const bomb=e.code==='Space'?0:sharedKeyboard()&&(e.code==='Enter'||e.code==='NumpadEnter')?1:null;
    if(!movement && bomb===null)return;
    if((e.code==='Space'||e.code==='Enter') && e.target.closest?.('button,a,select,input'))return;
    e.preventDefault();if(e.repeat)return;
    if(movement)pressed.set(e.code,movement);else drops.add(bomb);
  });
  window.addEventListener('keyup',e=>pressed.delete(e.code));
  window.addEventListener('blur',()=>{clearInput();if(phase==='playing' && !net?.session)pause();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){clearInput();if(phase==='playing' && !net?.session)pause();}});
  const offsets={up:[0,0,-1],down:[0,0,1],left:[0,-1,0],right:[0,1,0]};
  document.querySelectorAll('[data-move],#touch-drop').forEach(b=>{
    b.addEventListener('pointerdown',e=>{
      if(phase!=='playing')return;
      e.preventDefault();b.setPointerCapture(e.pointerId);
      if(b.dataset.move)pressed.set('touch'+e.pointerId,offsets[b.dataset.move]);
      else drops.add(0);
    });
    for(const e of ['lostpointercapture','pointerup','pointercancel'])b.addEventListener(e,p=>pressed.delete('touch'+p.pointerId));
  });
  buildGallery();
  selectView(onlineView);
  requestAnimationFrame(frame);
  if(!offline) connectOnOpen();
})();
