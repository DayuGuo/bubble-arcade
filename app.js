(async () => {
  'use strict';
  const loading = document.getElementById('loading-art');
  try {
    await Promise.all([window.BubbleArt.ready, document.querySelector('[data-game-logo]').decode()]);
  } catch (error) {
    loading.firstElementChild.textContent = '庭院素材载入失败，请重新载入。';
    const retry = document.getElementById('retry-art');
    retry.hidden = false;
    retry.addEventListener('click', () => location.reload());
    console.error(error);
    return;
  }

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
  const modes = {practice: '单人练习', team: '组队战', solo: '大乱斗', duo: '双人合作', versus: '双人对战', four: '四人乱斗'};
  const names = ['赤狐', '蓝獭', '金雀', '青蛙'];
  const itemGuide = {
    capacity: ['水泡 +1', '多放一个水泡，最多可同时放置 5 个。'],
    power: ['炸弹', '拾取后，水柱向四个方向各延伸 1 格，最远 8 格。'],
    speed: ['跑鞋', '提高本局的基础移动速度。'],
    shield: ['盾牌', '抵挡水柱，持续 6 秒。'],
    needle: ['自救针', '被困时按放泡键，消耗一枚即可脱身。'],
  };
  const emoticons = {wave:'你好', heart:'比心', cheer:'加油', gg:'好局'};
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
  let audio, music;
  let soundEnabled = true;
  let resumeAfterPanels = false;
  let lastTime = 0, lastPaint = 0;
  let rosterState = '', inventoryState = '';
  const effects = {
    start: [[420,.08], [580,.09], [810,.12]],
    drop: [[310,.065], [190,.05]], burst: [[155,.055], [98,.07]],
    push: [[145,.055],[118,.045]], count: [[450,.065]], go: [[780,.10]],
    airdrop: [[840,.045],[640,.06]],
    item: [[610,.06],[840,.09]], trap: [[460,.07],[260,.12]],
    rescue: [[390,.06],[630,.09]], ko: [[220,.065],[130,.1]],
    win: [[460,.085],[580,.09],[740,.16]], lose: [[340,.08],[270,.08],[195,.13]],
  };

  function unlockAudio() {
    if (!soundEnabled) return;
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (Audio && !audio) {
        audio = new Audio();
        music = window.createBubbleMusic(audio, BubbleGame.FIRST_DROP);
        audio.addEventListener('statechange', syncMusic);
      }
      if (audio && (audio.state === 'suspended' || audio.state === 'interrupted')) audio.resume().catch(() => {});
    } catch { /* Browsers may disable audio on a local page. */ }
  }

  function syncMusic() {
    const playing = phase === 'playing' && !game?.countdown && !document.hidden &&
      soundEnabled && audio?.state === 'running' && (!net.session || net.status === 'connected');
    music?.(playing, game?.stats.elapsed || 0, soundEnabled ? volume : 0);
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

  const icon = window.HudArt.icon;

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
      const art=document.createElement('canvas'); art.width=192; art.height=108; art.setAttribute('aria-hidden','true');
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
    const botSeats=net.session ? net.state?.players.filter(p=>p.bot).map(p=>p.seat) : undefined;
    game = BubbleGame.createGame({mode, map, botSeats, sound:playSound});
    inspectedSeat=null;
    emotes.clear();
    rosterState='';inventoryState='';
    renderKeys(); mapThumbnail(); refreshHud(); paint(0);
  }

  function updateRoster() {
    const selected=inspectedSeat??mySeat();
    const state=game.players.map(p=>[p.alive,!!p.trapped,p.items,p.bot,p.shield>0,
      ...BubbleGame.itemTypes.map(type=>p.pickups?.[type] || 0)].join(':')).join('|')+'|'+selected+'|'+mySeat();
    if(state===rosterState)return;
    rosterState=state;
    const roster=$('roster');
    while(roster.children.length>game.players.length)roster.lastElementChild.remove();
    for(const p of game.players) {
      const status=!p.alive?'出局':p.trapped?'受困':p.shield>0?'护盾':p.bot?'机器人':p.id===mySeat()?'你':'玩家';
      let el=roster.children[p.id];
      if(!el) {
        el=document.createElement('button');el.type='button';el.dataset.seat=p.id;
        const av=document.createElement('canvas');av.width=96;av.height=96;av.className='avatar';av.setAttribute('aria-hidden','true');
        const text=document.createElement('span'), name=document.createElement('b'), count=document.createElement('span');
        name.textContent='P'+(p.id+1);count.className='picked';
        el.setAttribute('aria-controls','bag-dialog');text.append(name,document.createElement('small'));
        el.append(av,text,count);roster.append(el);BubbleArt.drawPortrait(av,p.id,{face:true});
      }
      const display=[status,p.items,p.id===selected,p.bot].join('|');
      if(el.dataset.display===display)continue;
      el.dataset.display=display;
      el.dataset.bot=String(p.bot);
      el.className='player'+(!p.alive?' dead':p.trapped?' trapped':'');
      el.setAttribute('aria-pressed',String(p.id===selected));
      el.querySelector('small').textContent=status;
      el.lastElementChild.textContent='拾取 '+p.items;
      el.title=names[p.id]+(p.bot && status!=='机器人'?' · 机器人':'')+' · '+status+' · 查看道具口袋';
    }
    updateFieldInventory();
  }

  function itemImage(type) {
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=24;canvas.setAttribute('aria-hidden','true');
    BubbleArt.drawItemIcon(canvas,type);
    return canvas;
  }

  function createPickupRow(player) {
    const row=document.createElement('button');
    row.className='pickup-row';row.type='button';row.dataset.seat=player.id;row.dataset.bot=String(player.bot);
    row.setAttribute('aria-controls','bag-dialog');
    row.setAttribute('aria-haspopup','dialog');
    const owner=document.createElement('span'), seat=document.createElement('b'), label=document.createElement('small');
    owner.className='pickup-owner';seat.textContent='P'+(player.id+1);
    label.textContent=player.bot?'机器人':net.session && player.id===mySeat()?'你':'拾取';
    owner.append(seat,label);row.append(owner);
    for(const [type,[name]] of Object.entries(itemGuide)) {
      const slot=document.createElement('span'), text=document.createElement('span');
      slot.className='pickup-slot';slot.dataset.item=type;
      text.className='pickup-name';text.textContent=name;
      slot.append(itemImage(type),text,document.createElement('b'));row.append(slot);
    }
    return row;
  }

  function updateFieldInventory() {
    const hud=$('field-inventory');
    const roomCapacity=net.session ? net.state?.players.length || 0 : 0;
    const participants=game.players.filter(p=>!p.bot || p.id<roomCapacity);
    const ownIndex=participants.findIndex(p=>p.id===mySeat());
    if(ownIndex>0)participants.unshift(participants.splice(ownIndex,1)[0]);
    const seats=participants.map(p=>[p.id,p.bot,!!net.session && p.id===mySeat()].join(':')).join(',');
    if(hud.dataset.seats!==seats) {
      hud.replaceChildren(...participants.map(createPickupRow));
      hud.dataset.seats=seats;
    }
    const collected=[];
    for(const [i,player] of participants.entries()) {
      const row=hud.children[i], summary=[];
      const counts=BubbleGame.itemTypes.map(type=>player.pickups?.[type] || 0).join(',');
      if(row.dataset.counts===counts)continue;
      row.dataset.counts=counts;
      for(const slot of row.querySelectorAll('.pickup-slot')) {
        const type=slot.dataset.item, name=itemGuide[type][0], count=player.pickups?.[type] || 0;
        if(count)summary.push(name+' '+count+' 件');
        if(slot.dataset.count===String(count))continue;
        if(phase==='playing' && (player.id===mySeat() || sharedKeyboard()) && count>Number(slot.dataset.count)) {
          collected.push('P'+(player.id+1)+' 拾取'+name+'，累计 '+count+' 件');
        }
        slot.dataset.count=String(count);
        slot.lastElementChild.textContent=String(count);
        slot.title=name+' · 已拾取 '+count+' 件';
      }
      row.setAttribute('aria-label','P'+(player.id+1)+' '+names[player.id]+(player.bot?'（机器人）':'')+'的道具口袋，'+(summary.join('，') || '尚未拾取'));
    }
    if(collected.length)$('pickup-notice').textContent=collected.join('。');
  }

  function updatePocket() {
    const p=game.players[inspectedSeat??mySeat()] || game.players[0];
    const shield=Math.ceil(p.shield || 0);
    const key=[p.id,p.bot,p.items,p.needles,shield,p.power,p.capacity,p.speed,...Object.keys(itemGuide).map(type=>p.pickups?.[type]||0)].join('|');
    if(key===inventoryState)return;
    inventoryState=key;
    $('inventory-label').textContent='P'+(p.id+1)+' '+names[p.id]+(p.bot?' · 机器人':p.id===mySeat()?' · 你':'');
    $('bag-total').textContent='共拾取 '+p.items+' 件';
    for(const tile of $('inventory').children) {
      const count=p.pickups?.[tile.dataset.item]||0;
      tile.lastElementChild.textContent=String(count);
      tile.dataset.owned=String(count>0);
    }
    $('abilities').textContent='水泡容量 '+p.capacity+' · 射程 '+p.power+' · 速度 Lv.'+(1+Math.round((p.speed-3.55)/.42));
    const active=[];
    if(shield)active.push('护盾 '+shield+' 秒');
    if(p.needles)active.push('可用自救针 ×'+p.needles);
    $('effect-state').hidden=!active.length;$('effect-state').textContent=active.join(' · ');
  }

  function updateScores() {
    const scoreboard=$('scoreboard'), practice=mode==='practice';
    if(scoreboard.classList.contains('practice')!==practice) {
      scoreboard.classList.toggle('practice',practice);
      scoreboard.setAttribute('aria-label',practice?'单人练习已用时间':'本局击败数和剩余时间');
    }
    if(practice)return;
    const teamPlay=mode==='duo'||mode==='team';
    const own=game.players[mode==='four'?mySeat():0];
    const leader=game.players.filter(p=>p!==own).reduce((best,p)=>p.kos>best.kos?p:best);
    const sides=teamPlay ? [0,1].map(team=>game.players.filter(p=>p.team===team).reduce((sum,p)=>sum+p.kos,0)) :
      [own.kos,leader.kos];
    const labels=teamPlay?['一队','二队']:mode==='four'?['你 · P'+(own.id+1),'最高对手 · P'+(leader.id+1)]:
      mode==='solo'?['P1','最高对手']:['P1','P2'];
    for(const [i,id] of ['score-home','score-away'].entries()) {
      const node=$(id);
      if(node.dataset.label===labels[i] && node.dataset.score===String(sides[i]))continue;
      const emblem=document.createElement('canvas'), score=document.createElement('b');
      emblem.setAttribute('aria-hidden','true');
      if(mode==='four'){
        emblem.width=emblem.height=64;BubbleArt.drawPortrait(emblem,i?leader.id:own.id,{face:true});
      }else icon(emblem,i?'away':'home');
      score.textContent=sides[i];node.replaceChildren(emblem,score);
      node.dataset.label=labels[i];node.dataset.score=sides[i];
      node.title=labels[i]+'击败 '+sides[i]+' 人';node.setAttribute('aria-label',node.title);
    }
  }

  let introText='';
  function updateRoundIntro() {
    const node=$('round-intro');
    const showIntro=phase==='playing' && mode!=='practice';
    const value=showIntro && game.countdown>0 ? String(Math.ceil(game.countdown)) :
      showIntro && game.stats.elapsed<.42 ? 'GO!' : '';
    if(value===introText)return;
    introText=value;node.hidden=!value;
    if(!value)return;
    $('round-digit').textContent=value;
    const label=value==='GO!'?'开战！':sharedKeyboard()?'看好 1P 和 2P 的位置':'你是 '+(mySeat()+1)+'P · '+names[mySeat()];
    $('round-call').textContent=label;
    announce(value==='GO!'?'开战':value+'，'+label);
    playSound(value==='GO!'?'go':'count');
  }

  function refreshHud() {
    syncMusic();
    if(document.body.dataset.mode!==mode)document.body.dataset.mode=mode;
    updateRoundIntro();
    const practice=mode==='practice';
    const seconds=practice?Math.floor(game.stats.elapsed):Math.max(0,Math.ceil(game.timeLeft));
    const time=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
    if($('clock').textContent!==time) $('clock').textContent=time;
    $('clock').parentElement.classList.toggle('urgent',!practice && seconds<=15);
    updateRoster();updateScores();updatePocket();
    const p=game.players[mySeat()] || game.players[0];
    const localName=names[p.id], teams=mode==='duo'||mode==='team';
    const spawn=mode==='versus' && p.id===1?'右上角':['左上角','左下角','右上角','右下角'][p.id];
    const playerStatus=!p.alive?(teams && !game.result?'你已出局，队友仍可争取胜利。':'你已出局。'):p.trapped?
      (p.needles?'你被困住了，按放泡键使用自救针。':teams?'你被困住了，等待队友救援。':'你被水泡困住了！'):(p.id+1)+'P '+localName+' · 出生在'+spawn;
    if($('live-player').textContent!==playerStatus)$('live-player').textContent=playerStatus;
    const dropLabel=$('touch-drop').lastElementChild;
    const action=p.trapped && p.needles?'用自救针':'放水泡';
    if(dropLabel.textContent!==action){
      dropLabel.textContent=action;
      $('touch-drop').classList.toggle('use-needle',action==='用自救针');
    }
  }

  function paint(time) {
    let visible = game;
    if (interpolation && net?.session && phase==='playing') {
      const fraction=Math.min(1, (performance.now()-interpolation.at)/interpolation.duration);
      Object.assign(visualGame,game);
      visualGame.players=game.players.map((p,i)=>{
        const from=interpolation.from[i];
        // A catch-up frame may skip a turn around a wall. Only blend nearby
        // positions; drawing a line through a crate misrepresents the path.
        if(!from || Math.abs(p.x-from.x)+Math.abs(p.y-from.y)>1)return p;
        return {...p, x:from.x+(p.x-from.x)*fraction, y:from.y+(p.y-from.y)*fraction};
      });
      if(interpolation.slides.length) {
        visualGame.pushes=interpolation.slides.map(({push,from,to})=>({
          ...push,ttl:from+(to-from)*fraction,
        }));
      }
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
  function playerInput(seat) {
    const input={dx:0,dy:0,drop:drops.delete(seat)};
    for(const [id,dx,dy] of pressed.values()){
      if(id===seat){input.dx=dx;input.dy=dy;}
    }
    return input;
  }
  function sendRoomInput() {
    if(net?.session && phase==='playing' && !document.hidden && document.hasFocus())net.setInput(playerInput(0));
  }
  function releaseControl(key) {
    if(pressed.delete(key))sendRoomInput();
  }
  function changePhase(value) {
    clearInput(); phase=value;document.body.dataset.phase=phase;updateRoundIntro();syncMusic();
    const practice=mode==='practice';
    const badge=$('phase-badge');badge.dataset.phase=phase;
    badge.lastElementChild.textContent={ready:'准备中',playing:practice?'练习中':'对战中',paused:'已暂停',ended:'已结束'}[phase];
    $('field-pause').hidden=phase!=='playing';
    $('match-room').hidden=!net.session || phase==='ready';
    if(phase==='playing' && $('room-panel').open)$('room-panel').close();
    if(phase==='playing')window.scrollTo(0,0);
    $('setup').hidden=phase!=='ready';$('live-panel').hidden=phase==='ready';
    $('setting-title').lastElementChild.textContent=phase==='ready'?'对局设置':'对局信息';
    $('live-desc').textContent=maps[map][0]+' · '+modes[mode];
    $('board-overlay').hidden=phase==='ready'||phase==='playing';
    const resumeLabel=practice?'继续练习':'继续对战';
    const restartLabel=practice?'再练一次':'再来一局';
    const pauseLabel=practice?'暂停练习':'暂停对战';
    $('field-pause').title=pauseLabel;
    $('field-pause').setAttribute('aria-label',pauseLabel);
    $('pause').textContent=phase==='paused'?resumeLabel:phase==='ended'?restartLabel:pauseLabel;
    $('practice-restart').hidden=!practice || phase!=='paused';
    if(phase==='paused'||phase==='ended') {
      const outcome=BubbleGame.outcomeFor(game,mySeat());
      const own=game.players[mySeat()] || game.players[0];
      const resultTitle=practice?'练习结束':({win:'你赢了！',lose:'惜败，再来一局？',draw:'平局！'}[outcome]);
      $('overlay-title').textContent=phase==='paused'?(practice?'练习暂停':'对局暂停'):resultTitle;
      const summary='用时 '+Math.ceil(game.stats.elapsed)+' 秒 · 拾取 '+own.items+' 件';
      $('overlay-text').textContent=phase==='paused'?'按 Esc 或点下方按钮继续。':summary+(practice?
        ' · 破坏 '+own.crates+' 个障碍':' · 击败 '+own.kos+' 人 · 救援 '+own.rescues+' 次');
      $('overlay-primary').textContent=phase==='paused'?resumeLabel:restartLabel;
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
    playSound('start');announce((mode==='practice'?'练习':'对战')+'开始，你是左上角的'+names[0]+'。');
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
    if(mode==='practice'){
      selectView(!offline);
      $('practice-start').focus({preventScroll:true});
      return;
    }
    newGame();changePhase('ready');$('quick-start').focus({preventScroll:true});
  }
  function openPanel(id) {
    const panel=$(id), previous=document.querySelector('dialog[open]');
    if(previous===panel)return;
    clearInput();
    if(phase==='playing' && !net.session){pause();resumeAfterPanels=true;}
    if(previous)previous.close();
    $('field-notice').hidden=true;
    panel.showModal();
  }
  function openHelp(){openPanel('guide-dialog');}

  function frame(stamp) {
    // The local simulation subdivides elapsed time. Keep the clock and fuses
    // on time at low frame rates, while bounding catch-up after a device stalls.
    const dt=lastTime ? Math.min(1,(stamp-lastTime)/1000) : 1/60;
    lastTime=stamp;
    if(phase==='playing') {
      if(net?.session) {
        // Reapply a held direction after GO, reconnect or an authority change.
        sendRoomInput();
      } else {
        game.update(dt,[playerInput(0),playerInput(1)]);refreshHud();
        if(game.result){changePhase('ended');$('overlay-primary').focus({preventScroll:true});}
      }
    }
    const paintInterval=phase==='playing'?1000/60:160;
    const intervals=Math.floor((stamp-lastPaint+.5)/paintInterval);
    if ((phase==='playing' || phase==='ended' || phase==='ready') && intervals>0) {
      // Carry the remainder so a 75/90/144 Hz display still draws 60 frames a second.
      lastPaint+=intervals*paintInterval;
      paint(phase==='playing'?game.stats.elapsed:phase==='ready'?stamp/1000:game.stats.elapsed);
    }
    window.requestAnimationFrame(frame);
  }

  function toggleSound(event) {
    soundEnabled=!soundEnabled;
    try{localStorage.setItem('bubble-arcade-audio',String(soundEnabled));}catch{}
    renderSound();if(soundEnabled){unlockAudio();playSound('item',0);}syncMusic();
    if(phase==='playing' && event.detail>0)$('board').focus({preventScroll:true});
  }
  function renderSound() {
    const button=$('sound-toggle'), label=soundEnabled?'关闭游戏声音':'开启游戏声音';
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
    const notice=$('field-notice');
    notice.textContent=message || '';
    notice.hidden=!message || $('room-panel').open;
  }

  function renderTransport() {
    const route=net.transport || {kind:'server'};
    const names={direct:'设备直连', 'bot-host':'本机对战 · 三名电脑', 'local-server':'本机服务器入口', 'lan-server':'局域网服务器', server:'房间服务器'};
    if(net.state?.lanHosted) {
      names['local-server']='本机房间服务器';
      names.server='房主电脑';
    }
    const routeName=names[route.kind] || '房间服务器';
    const rtt=Number.isFinite(route.rttMs)?' · '+Math.round(route.rttMs)+' ms':'';
    const waiting=net.state?.phase==='lobby' || net.state?.phase==='paused';
    let text=routeName+rtt;
    let detail=route.kind==='bot-host'?'本机响应操作，房间服务器同步保存对局':'当前对战数据线路与实测往返时间';
    if(net.state?.lanHosted && route.kind==='local-server')detail='这台电脑正在运行房间服务器。这里显示本机到服务的往返时间。';
    if(net.state?.lanHosted && route.kind==='lan-server')detail='对局由房主电脑同步。这里显示这台设备到房主的往返时间。';
    if(roomStatus==='reconnecting') {
      text='正在重连…';
      detail='正在恢复房间连接';
    } else if(waiting && route.peerStatus==='ready') {
      text='设备直连已就绪';
      detail='对局开始或继续时，两台设备可以直接同步操作';
    } else if(waiting && route.peerStatus==='connecting') {
      text='正在尝试设备直连…';
      detail='正在检查两台设备能否直接通信';
    } else if(route.peerStatus==='retrying' && route.kind!=='direct') {
      text=(waiting?routeName:text)+' · 正在重试直连';
      detail='游戏使用服务器同步，并在后台重新尝试设备直连';
    }
    for(const node of [$('transport'),$('match-room')]) {
      if(node.textContent!==text)node.textContent=text;
      node.dataset.route=route.kind;
      node.title=detail;
    }
  }

  function renderRoomSeats(seats, session, canManage, pending) {
    const list=$('room-seats');
    while(list.children.length>seats.length)list.lastElementChild.remove();
    for(const player of seats) {
      const id='P'+(player.seat+1);
      let row=list.children[player.seat];
      if(!row) {
        row=document.createElement('div');row.className='room-seat';row.dataset.seat=player.seat;
        const portrait=document.createElement('canvas');
        portrait.width=portrait.height=64;portrait.setAttribute('aria-hidden','true');
        const detail=document.createElement('div'), footer=document.createElement('div');
        footer.className='seat-status';footer.append(document.createElement('small'));
        detail.append(document.createElement('b'),footer);row.append(portrait,detail);list.append(row);
        BubbleArt.drawPortrait(portrait,player.seat,{face:true});
      }
      const kind=player.bot?'bot':player.connected?'human':player.occupied?'offline':'empty';
      row.dataset.kind=kind;
      row.querySelector('b').textContent=id+' '+(player.occupied?names[player.seat]:'空位');
      const footer=row.querySelector('.seat-status'), label=footer.firstElementChild;
      const editing=canManage && player.seat>0 && (player.bot || !player.occupied);
      const role=player.seat===0?'房主':'玩家';
      label.textContent=kind==='empty'?'等待加入':kind==='bot'?'机器人':kind==='offline'?'等待重连':
        role+(player.seat===session.seat?' · 你':'');
      label.hidden=editing && kind==='empty';
      let button=footer.querySelector('button');
      if(!editing){button?.remove();continue;}
      if(!button) {
        button=document.createElement('button');button.type='button';
        button.className='seat-action';button.dataset.botSeat=player.seat;footer.append(button);
      }
      button.dataset.bot=String(!player.bot);button.disabled=pending;
      button.textContent=player.bot?'移除':'添加机器人';
      button.setAttribute('aria-label',player.bot?'移除 '+id+' 的机器人':'给 '+id+' 添加机器人');
    }
  }

  function renderInvites(session) {
    const urls=session.inviteUrls || (session.inviteUrl ? [session.inviteUrl] : []);
    const select=$('invite-address');
    const optionsChanged=select.options.length!==urls.length || urls.some((url,i)=>select.options[i].value!==url);
    if (optionsChanged) {
      const alternate=select.selectedIndex>0 ? select.value : '';
      select.replaceChildren(...urls.map((url,i)=>new Option((i ? '备用 · ' : '推荐 · ')+new URL(url).host,url)));
      if (urls.includes(alternate)) select.value=alternate;
    }
    $('invite-network').hidden=urls.length<2;
    $('invite-link').value=select.value;
    $('copy-invite').disabled=!select.value;
    $('invite-tip').hidden=!!select.value;
  }

  function renderRoomControls() {
    const session=net?.session, state=net?.state;
    const guest=!!session && session.seat!==0;
    const seats=state?.players || [];
    const capacity=netMode==='four'?4:2;
    const present=seats.filter(p=>p.bot || p.connected).length;
    const missing=!!session && present<capacity;
    const reconnecting=roomStatus==='reconnecting' && !!session;
    $('play-tabs').hidden=!!session;
    $('local-tab').setAttribute('aria-pressed',String(!onlineView));
    $('net-tab').setAttribute('aria-pressed',String(onlineView));
    $('local-modes').hidden=onlineView;
    $('room-modes').hidden=!onlineView;
    $('room-modes').disabled=guest || busy || reconnecting;
    const needsFour=seats.some(p=>p.seat>=2 && p.occupied && !p.bot);
    for(const radio of document.querySelectorAll('[name="room-mode"]')){
      radio.checked=radio.value===netMode;
      radio.disabled=needsFour && radio.value!=='four';
      radio.parentElement.title=radio.disabled?'P3、P4 的真人玩家离房后可以切换双人玩法':'';
    }
    $('map').disabled=guest || busy || reconnecting;
    document.querySelectorAll('.map-tile').forEach(b=>b.disabled=$('map').disabled);
    $('offline-tip').hidden=!(onlineView && offline);
    $('join-form').hidden=!onlineView || offline || !!session;
    $('join-form').querySelector('button').disabled=busy;
    $('room-banner').hidden=!session;
    $('match-room').hidden=!session || phase==='ready';
    renderTransport();
    $('local-tab').disabled=busy;
    $('net-tab').disabled=busy;
    $('back-lobby').hidden=guest;
    $('back-lobby').textContent=session?'返回房间换地图':'返回大厅';
    if(session) {
      $('room-code').textContent=session.code;
      $('room-name').textContent=(capacity===4?'四人房':'双人房')+' · '+present+'/'+capacity;
      renderInvites(session);
      renderRoomSeats(seats,session,!guest && state?.phase==='lobby',busy || reconnecting);
      $('bot-invite-tip').hidden=state?.phase!=='lobby' || !seats.some(p=>p.bot);
    }
    let action=mode==='practice'?'开始练习':'开始对战';
    if(onlineView) {
      if(offline) action='请先启动联机服务';
      else if(!session)action=capacity===4?'创建四人房':'创建双人房';
      else if(reconnecting)action='正在重连…';
      else if(missing)action='等待入座 · '+present+'/'+capacity;
      else if(guest)action='等待房主开局';
    }
    $('start-label').textContent=action;
    $('start').disabled=busy || guest || missing || reconnecting || (onlineView&&offline);
    $('practice-start').hidden=!!session;
    $('practice-start').disabled=busy;
    $('four-start').hidden=!onlineView || offline || !!session;
    $('four-start').disabled=busy;
    $('quick-start').hidden=!onlineView && mode==='practice';
    $('quick-start').disabled=$('start').disabled;
    $('quick-start').textContent=onlineView && !offline && !session?'创建双人房':action;
    $('pause').disabled=$('overlay-primary').disabled=busy || (!!session && (missing || reconnecting || (guest && phase==='ended')));
    if(guest && phase==='ended') $('pause').textContent=$('overlay-primary').textContent='等待房主再来一局';
    if(phase==='paused' && session && state?.reason==='disconnect') {
      $('overlay-title').textContent=missing?'等待好友重连':'好友已重连';
      $('overlay-text').textContent=missing?'对局已保留，等待好友返回（'+present+'/'+capacity+'）。':'玩家已到齐，可以继续对战。';
    }
  }

  function selectView(chooseOnline, startLocal=false) {
    if(net?.session && !chooseOnline)return;
    onlineView=chooseOnline;
    mode=onlineView ? netMode : document.querySelector('[name="mode"]:checked').value;
    interpolation=null;visualGame=null;
    showMessage('');
    if(startLocal)startGame();
    else {newGame();changePhase('ready');}
    renderRoomControls();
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

  // The tile array switches at push time. Interpolate the crate from its
  // last drawn position alongside the players, including its final partial
  // step when the server no longer sends an active slide.
  function crateSlides(previous,next,drawn) {
    const tracks=[];
    const before=previous.pushes || [], after=next.pushes || [];
    function track(push,to) {
      const visible=(drawn || before).find(p=>p.x===push.x && p.y===push.y &&
        p.fromX===push.fromX && p.fromY===push.fromY);
      tracks.push({push,from:visible?.ttl ?? (to===0?push.ttl:push.duration),to});
    }
    for(const push of after)track(push,push.ttl);
    for(const push of before) {
      if(next.tiles[push.y][push.x]==='X' && !after.some(p=>p.x===push.x && p.y===push.y))track(push,0);
    }
    return tracks;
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
        slides:crateSlides(game,state.game,visualGame?.pushes),
      } : null;
      if(!visualGame || freshRound)visualGame={};
      game=state.game;
      if(!interpolation)Object.assign(visualGame,game);
    } else if(phaseChange||oldMode!==mode||oldMap!==map||state.players.some(p=>!!p.bot!==game?.players[p.seat]?.bot)) {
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
      ...state.players.map(p=>[p.connected,p.occupied,!!p.bot].join(':'))].join('-');
    if(signature!==lobbySignature) {lobbySignature=signature;renderRoomControls();}
    if(firstRoom && incoming==='ready')openRoom();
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
  function openRoom(){
    openPanel('room-panel');
    // The Mac may have switched Wi-Fi since this room was created.
    void net.refreshInvites?.().catch(()=>{});
  }
  $('settings-open').addEventListener('click',openRoom);
  $('match-room').addEventListener('click',openRoom);
  $('field-pause').addEventListener('click',pause);
  $('friends-link').addEventListener('click',openRoom);
  for(const button of document.querySelectorAll('[data-close]')) {
    button.addEventListener('click',()=>$(button.dataset.close).close());
  }
  for(const dialog of document.querySelectorAll('dialog')){
    dialog.addEventListener('close',()=>{
      if(document.querySelector('dialog[open]'))return;
      if(resumeAfterPanels){
        resumeAfterPanels=false;
        if(phase==='paused' && !document.hidden && !net.session)resume();
      }
      if(phase==='playing')$('board').focus({preventScroll:true});
    });
  }
  document.querySelectorAll('[name="room-mode"]').forEach(r=>r.addEventListener('change',e=>{
    const selected=e.target.value;
    if(net.session)roomAction(()=>net.configure({mode:selected,map}));
    else {netMode=mode=selected;newGame();renderRoomControls();}
  }));
  $('room-seats').addEventListener('click',e=>{
    const button=e.target.closest('button[data-bot-seat]');
    if(button && !button.disabled)roomAction(()=>net.configure({botSeat:Number(button.dataset.botSeat),bot:button.dataset.bot==='true'}));
  });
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
  $('invite-address').addEventListener('change',()=>{ $('invite-link').value=$('invite-address').value; });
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
  net.on('invites',renderInvites);
  net.on('transport',renderTransport);
  function showEmote({seat,id}) {
    if(!Object.hasOwn(emoticons,id) || !game?.players[seat])return;
    emotes.set(seat,{id,until:performance.now()+2300});
    announce(names[seat]+'：'+emoticons[id]);
    if(phase==='paused')paint(game.stats.elapsed);
  }
  net.on('emote',showEmote);
  net.on('status',status=>{
    roomStatus=status;syncMusic();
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
    volume=Number($('volume').value);$('volume-value').value=volume+'%';remember('volume',volume);syncMusic();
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
  for(const [id,label] of Object.entries(emoticons)) {
    const button=document.createElement('button');button.type='button';button.dataset.emote=id;
    const symbol=document.createElement('canvas');symbol.setAttribute('aria-hidden','true');
    icon(symbol,id);button.append(symbol,document.createTextNode(label));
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
  $('preferences').addEventListener('click',()=>openPanel('pref-dialog'));
  $('close-prefs').addEventListener('click',()=>$('pref-dialog').close());
  function inspectPickups(e) {
    const player=e.target.closest('button[data-seat]');
    if(!player)return;
    inspectedSeat=Number(player.dataset.seat);updateRoster();updatePocket();
    openPanel('bag-dialog');
  }
  $('roster').addEventListener('click',inspectPickups);
  $('field-inventory').addEventListener('click',inspectPickups);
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
  document.querySelectorAll('[name="mode"]').forEach(r=>r.addEventListener('change',e=>{if(phase==='ready'){mode=e.target.value;newGame();renderRoomControls();}}));
  $('start').addEventListener('click',startGame);
  $('practice-start').addEventListener('click',()=>{
    if(busy || net.session || phase!=='ready')return;
    document.querySelector('[name="mode"][value="practice"]').checked=true;
    selectView(false,true);
  });
  $('practice-restart').addEventListener('click',()=>{if(mode==='practice' && phase==='paused')startGame();});
  $('quick-start').addEventListener('click',()=>{
    if(onlineView && !net.session){
      if(netMode==='four'){netMode='versus';selectView(true);}
      openRoom();
    }
    startGame();
  });
  $('four-start').addEventListener('click',()=>{
    if(busy || offline || net.session || phase!=='ready')return;
    netMode='four';selectView(true);openRoom();startGame();
  });
  $('pause').addEventListener('click',()=>phase==='ended'?startGame():phase==='playing'?pause():resume());
  $('overlay-primary').addEventListener('click',()=>phase==='ended'?startGame():resume());
  $('back-lobby').addEventListener('click',returnLobby);
  function visitLobby(){
    if(phase==='playing')pause();
    else if(phase==='paused'||phase==='ended')returnLobby();
    else window.scrollTo({top:0});
  }
  $('lobby-link').addEventListener('click',visitLobby);

  document.querySelectorAll('[data-help]').forEach(b=>b.addEventListener('click',openHelp));
  for(const id of ['got-it','close-help']) $(id).addEventListener('click',()=>$('guide-dialog').close());
  $('guide-dialog').addEventListener('click',e=>{if(e.target===$('guide-dialog')){const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close();}});

  window.addEventListener('keydown',e=>{
    if(document.querySelector('dialog[open]') || e.metaKey || e.ctrlKey || e.altKey)return;
    if(!$('emote-menu').hidden && e.code==='Escape'){e.preventDefault();closeEmotes();$('emote-toggle').focus();return;}
    if(e.code==='Escape' && (phase==='playing'||phase==='paused')){e.preventDefault();if(!e.repeat){if(phase==='playing')pause();else resume();}return;}
    if(phase!=='playing')return;
    const movement=(sharedKeyboard()?duoKeys:teamKeys)[e.code];
    const bomb=e.code==='Space'?0:sharedKeyboard()&&(e.code==='Enter'||e.code==='NumpadEnter')?1:null;
    if(!movement && bomb===null)return;
    if((e.code==='Space'||e.code==='Enter') && e.target.closest?.('button,a,select,input'))return;
    e.preventDefault();if(e.repeat)return;
    if(movement)pressed.set(e.code,movement);else drops.add(bomb);
    sendRoomInput();
  });
  window.addEventListener('keyup',e=>releaseControl(e.code));
  window.addEventListener('blur',()=>{clearInput();if(phase==='playing' && !net?.session)pause();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){clearInput();if(phase==='playing' && !net?.session)pause();}syncMusic();});
  // An invited guest can reach a running match before their first gesture.
  for (const event of ['pointerdown','keydown']) document.addEventListener(event,()=>{
    if(phase==='playing' && audio?.state!=='running')unlockAudio();
  }, {capture:true, passive:true});
  const offsets={up:[0,0,-1],down:[0,0,1],left:[0,-1,0],right:[0,1,0]};
  document.querySelectorAll('[data-move],#touch-drop').forEach(b=>{
    b.addEventListener('pointerdown',e=>{
      if(phase!=='playing')return;
      e.preventDefault();b.setPointerCapture(e.pointerId);
      if(b.dataset.move)pressed.set('touch'+e.pointerId,offsets[b.dataset.move]);
      else drops.add(0);
      sendRoomInput();
    });
    for(const e of ['lostpointercapture','pointerup','pointercancel'])b.addEventListener(e,p=>releaseControl('touch'+p.pointerId));
  });
  buildGallery();
  selectView(onlineView);
  loading.hidden=true;
  requestAnimationFrame(frame);
  if(!offline) connectOnOpen();
})();
