(async () => {
  'use strict';
  const $ = id => document.getElementById(id);
  const loading = $('loading-art');
  try {
    const groups = [
      ['地图', window.WorldArt.ready], ['角色', window.ActorArt.ready],
      ['水泡与道具', window.BubbleObjects.ready],
      ['界面', Promise.all([window.HudArt.ready, document.querySelector('[data-game-logo]').decode()])]
    ];
    const pending = new Set(groups.map(([name]) => name));
    const progress = $('loading-progress');
    progress.max = groups.length;
    await Promise.all([window.BubbleArt.ready, ...groups.map(async ([name, ready]) => {
      await ready;
      if (!$('retry-art').hidden) return;
      pending.delete(name);
      progress.value = groups.length - pending.size;
      $('loading-count').textContent = progress.value + ' / ' + groups.length;
      if (pending.size === 1) $('loading-status').textContent = '正在载入' + [...pending][0] + '…';
    })]);
  } catch (error) {
    loading.dispatchEvent(new CustomEvent('booterror', {detail:'游戏素材未能载入，请重试。'}));
    console.error(error);
    return;
  }
  if (!$('retry-art').hidden) return;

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
  const modes = {practice: '单人练习', team: '组队战', solo: '大乱斗', duo: '双人合作', versus: '双人对战', three: '三人乱斗', four: '四人乱斗', lan: '局域网混战', teams: '组队 2v2'};
  const roomNames = {versus:'双人房', duo:'双人合作房', three:'三人房', four:'四人房', lan:'局域网房间', teams:'2v2 房间'};
  const freeModes=['versus','three','four'];
  const teamNames=['红队','蓝队'];
  const names = ['卷卷', '一一', '泡泡', '嘿嘿'];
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
  let sharedActions = [{code:'KeyF', label:'F'}, {code:'KeyM', label:'M'}];
  const namedDropKeys = {Space:'空格', Enter:'回车', NumpadEnter:'小键盘回车'};
  const printableCodes = /^(Key[A-Z]|Digit\d|Numpad(?:\d|Add|Subtract|Multiply|Divide|Decimal|Comma|Equal)|Bracket(?:Left|Right)|Intl(?:Backslash|Ro|Yen)|Minus|Equal|Backslash|Semicolon|Quote|Backquote|Comma|Period|Slash)$/;
  function dropKeyLabel(binding) {
    if (!binding || typeof binding.code!=='string' || Object.hasOwn(duoKeys,binding.code)) return '';
    if (Object.hasOwn(namedDropKeys,binding.code)) return namedDropKeys[binding.code];
    if (!printableCodes.test(binding.code) || typeof binding.label!=='string' || !/^[^\s\p{C}]$/u.test(binding.label)) return '';
    const label = /^[a-z]$/.test(binding.label) ? binding.label.toUpperCase() : binding.label;
    return (binding.code.startsWith('Numpad') ? '小键盘 ' : '') + label;
  }
  function duoKeyHint() {
    return 'P1 · WASD + '+dropKeyLabel(sharedActions[0])+'　P2 · 方向键 + '+dropKeyLabel(sharedActions[1]);
  }
  function duoInstructions() {
    return 'P1 用 WASD 移动、'+dropKeyLabel(sharedActions[0])+' 放泡或自救。P2 用方向键移动、'+dropKeyLabel(sharedActions[1])+' 放泡或自救。';
  }
  const pressed = new Map();
  const drops = new Set();
  const dpad = $('dpad');
  const touchDrop = $('touch-drop');
  let padPointer = null, padButton = null;
  let dropPointer = null;
  let phase = 'ready';
  let mode = 'team';
  let map = 'sakura';
  let game;
  const net = window.BubbleNet;
  const offline = location.protocol === 'file:';
  const nativeHost = /\bBubbleArcadeHost\b/.test(navigator.userAgent);
  const desktopPointer = matchMedia('(hover: hover) and (pointer: fine)');
  const mobileBrowser = /Android|iPad|iPhone|iPod|Mobile/i.test(navigator.userAgent) ||
    (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1);
  const canShareKeyboard = () => desktopPointer.matches && !mobileBrowser && !nativeHost;
  let netMode = 'versus';
  let lastFreeMode = 'versus';
  let busy = false;
  let roomStatus = '';
  let lobbySignature = '';
  let roomRound = null;
  let lastSound = null;
  let interpolation = null;
  let visualGame = null;
  const mySeat = () => net?.session?.seat ?? 0;
  const sharedKeyboard = () => !net.session && phase !== 'ready' && (mode === 'duo' || mode === 'versus');
  const playerAtSeat = id => game.players.find(player => player.id === id);
  const selectedBots = () => Array.from({length:Number($('lan-bots').value)}, (_,i) => i+1);
  const lanTeams = () => document.querySelector('[name="lan-rule"]:checked').value==='teams';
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
    BubbleArt.drawMapThumb($('map-open-thumb'), map);
    $('map-name').textContent = maps[map][0];
    $('map-en').textContent = maps[map][1];
    $('arena-title').textContent=maps[map][0];
    document.querySelectorAll('.map-tile').forEach(button =>
      button.setAttribute('aria-pressed', String(button.dataset.map===map)));
  }

  function buildGallery() {
    $('map-count').textContent=Object.keys(maps).length+' 张地图';
    for(const [key, [name]] of Object.entries(maps)) {
      const button=document.createElement('button');
      button.type='button'; button.className='map-tile'; button.dataset.map=key;
      const art=document.createElement('canvas'); art.width=192; art.height=108; art.setAttribute('aria-hidden','true');
      const title=document.createElement('span');title.textContent=name;
      const mark=document.createElement('span');mark.className='map-mark';mark.textContent='✓';mark.setAttribute('aria-hidden','true');
      button.append(art,title,mark); $('map-gallery').append(button);
      BubbleArt.drawMapThumb(art,key);
      button.addEventListener('click',()=>selectMap(key));
    }
  }

  function newGame() {
    const roomSeats=net.state?.players;
    const botSeats=net.session ? roomSeats?.filter(p=>p.bot).map(p=>p.seat) : mode==='lan' ? selectedBots() : undefined;
    const seats=roomSeats?.filter(p=>p.occupied && !p.bot).map(p=>p.seat);
    game = BubbleGame.createGame({mode, map, seats, botSeats, sound:playSound});
    inspectedSeat=null;
    emotes.clear();
    rosterState='';inventoryState='';
    mapThumbnail(); refreshHud(); paint(0);
  }

  function updateRoster() {
    const selected=inspectedSeat??mySeat();
    const state=game.players.map(p=>[p.id,p.alive,!!p.trapped,p.items,p.bot,p.shield>0,
      ...BubbleGame.itemTypes.map(type=>p.pickups?.[type] || 0)].join(':')).join('|')+'|'+selected+'|'+mySeat();
    if(state===rosterState)return;
    rosterState=state;
    const roster=$('roster');
    while(roster.children.length>game.players.length)roster.lastElementChild.remove();
    for(const [position,p] of game.players.entries()) {
      const status=!p.alive?'出局':p.trapped?'受困':p.shield>0?'护盾':p.bot?'机器人':mode==='teams'?teamNames[p.team]:p.id===mySeat()?'你':'玩家';
      const teamLabel=mode==='teams' ? (p.id===mySeat()?'你':p.team===playerAtSeat(mySeat())?.team?'队友':'对手') : '';
      let el=roster.children[position];
      if(el?.dataset.seat!==String(p.id)) {
        const previous=el;
        el=document.createElement('button');el.type='button';el.dataset.seat=p.id;
        const av=document.createElement('canvas');av.width=96;av.height=96;av.className='avatar';av.setAttribute('aria-hidden','true');
        const text=document.createElement('span'), name=document.createElement('b'), count=document.createElement('span');
        count.className='picked';
        el.setAttribute('aria-controls','bag-dialog');text.append(name,document.createElement('small'));
        el.append(av,text,count);
        if(previous)previous.replaceWith(el);else roster.append(el);
        BubbleArt.drawPortrait(av,p.id,{face:true});
      }
      const display=[status,p.items,p.id===selected,p.bot,teamLabel].join('|');
      if(el.dataset.display===display)continue;
      el.dataset.display=display;
      el.dataset.bot=String(p.bot);
      el.className='player'+(!p.alive?' dead':p.trapped?' trapped':'');
      el.setAttribute('aria-pressed',String(p.id===selected));
      el.querySelector('b').textContent='P'+(p.id+1);
      el.querySelector('small').textContent=teamLabel || status;
      el.lastElementChild.textContent=teamLabel && (!p.alive || p.trapped || p.shield>0) ? status : '拾取 '+p.items;
      const identity=['P'+(p.id+1)+' '+names[p.id]];
      if(teamLabel)identity.push(teamNames[p.team],teamLabel);
      if(p.bot && status!=='机器人')identity.push('机器人');
      if(!identity.includes(status))identity.push(status);
      el.title=identity.concat('拾取 '+p.items+' 件','查看道具口袋').join(' · ');
      el.setAttribute('aria-label',el.title);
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
    const participants=game.players.filter(p=>mode==='lan' || mode==='teams' || !p.bot || p.id<roomCapacity);
    const ownIndex=participants.findIndex(p=>p.id===mySeat());
    if(ownIndex>0)participants.unshift(participants.splice(ownIndex,1)[0]);
    const seats=participants.map(p=>[p.id,p.bot,!!net.session && p.id===mySeat()].join(':')).join(',');
    if(hud.dataset.seats!==seats) {
      document.body.classList.toggle('multi-inventory',participants.length>=3);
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
    const p=playerAtSeat(inspectedSeat??mySeat()) || game.players[0];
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
    const scoreboard=$('scoreboard'), practice=game.timeLeft===null;
    if(scoreboard.classList.contains('practice')!==practice) {
      scoreboard.classList.toggle('practice',practice);
      scoreboard.setAttribute('aria-label',practice?'单人练习已用时间':'本局击败数和剩余时间');
    }
    if(practice)return;
    const teamPlay=mode==='duo'||mode==='team'||mode==='teams';
    const bySeat=mode==='three'||mode==='four'||mode==='lan';
    const own=bySeat ? playerAtSeat(mySeat()) || game.players[0] : game.players[0];
    const leader=game.players.filter(p=>p!==own).reduce((best,p)=>p.kos>best.kos?p:best);
    const sides=teamPlay ? [0,1].map(team=>game.players.filter(p=>p.team===team).reduce((sum,p)=>sum+p.kos,0)) :
      [own.kos,leader.kos];
    const labels=teamPlay?teamNames:bySeat?['你 · P'+(own.id+1),'最高对手 · P'+(leader.id+1)]:
      mode==='solo'?['P1','最高对手']:['P1','P2'];
    for(const [i,id] of ['score-home','score-away'].entries()) {
      const node=$(id);
      if(node.dataset.label===labels[i] && node.dataset.score===String(sides[i]))continue;
      const emblem=document.createElement('canvas'), score=document.createElement('b');
      emblem.setAttribute('aria-hidden','true');
      if(bySeat){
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
    const showIntro=phase==='playing' && game.timeLeft!==null;
    const value=showIntro && game.countdown>0 ? String(Math.ceil(game.countdown)) :
      showIntro && game.stats.elapsed<.42 ? 'GO!' : '';
    if(value===introText)return;
    introText=value;node.hidden=!value;
    if(!value)return;
    const digit=$('round-digit');
    HudArt.countdown(digit,value);
    node.classList.toggle('go',value==='GO!');
    if(!reducedMotion) digit.animate(
      [{transform:'scale(1.13)'},{transform:'scale(1)'}],
      {duration:170,easing:'ease-out'}
    );
    const label=value==='GO!'?'开战！':sharedKeyboard()?duoKeyHint():'你是 '+(mySeat()+1)+'P · '+names[mySeat()];
    $('round-call').textContent=label;
    announce(value==='GO!'?'开战':value==='3'?value+'，'+label:value);
    playSound(value==='GO!'?'go':'count');
  }

  function refreshHud() {
    syncMusic();
    if(document.body.dataset.mode!==mode)document.body.dataset.mode=mode;
    updateRoundIntro();
    const practice=game.timeLeft===null;
    const seconds=practice?Math.floor(game.stats.elapsed):Math.max(0,Math.ceil(game.timeLeft));
    const time=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
    if($('clock').textContent!==time) $('clock').textContent=time;
    $('clock').parentElement.classList.toggle('urgent',!practice && seconds<=15);
    updateRoster();updateScores();
    if ($('bag-dialog').open) updatePocket();
    const p=playerAtSeat(mySeat()) || game.players[0];
    const localName=names[p.id], teams=mode==='duo'||mode==='team'||mode==='teams';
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
        if(!from)return p;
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
    padPointer=null;
    padButton?.classList.remove('held');
    padButton=null;
    releaseDrop();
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
    $('board').setAttribute('aria-label',sharedKeyboard()?'本地双人场地。'+duoInstructions():'游戏场地，方向键移动，空格放水泡或用自救针。');
    const practice=game.timeLeft===null;
    $('field-pause').hidden=phase!=='playing';
    $('match-room').hidden=!net.session || phase==='ready';
    if(phase!=='ready') {
      for(const id of ['map-dialog','lan-dialog','local-duo-dialog']) if($(id).open) $(id).close();
    }
    if(phase==='playing' && $('room-panel').open)$('room-panel').close();
    if(phase==='playing')window.scrollTo(0,0);
    $('setup').hidden=phase!=='ready';$('live-panel').hidden=phase==='ready';
    $('setting-title').lastElementChild.textContent=phase==='ready'?'联机对战':'对局信息';
    $('live-desc').textContent=maps[map][0]+' · '+modes[mode];
    $('board-overlay').hidden=phase==='ready'||phase==='playing';
    const resumeLabel=practice?'继续练习':'继续对战';
    const restartLabel=practice?'再练一次':'再来一局';
    const pauseLabel=practice?'暂停练习':'暂停对战';
    $('field-pause').title=pauseLabel;
    $('field-pause').setAttribute('aria-label',pauseLabel);
    $('pause').textContent=phase==='paused'?resumeLabel:phase==='ended'?restartLabel:pauseLabel;
    $('practice-restart').hidden=!practice || !!net.session || phase!=='paused';
    if(phase==='paused'||phase==='ended') {
      const outcome=BubbleGame.outcomeFor(game,mySeat());
      const own=playerAtSeat(mySeat()) || game.players[0];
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
    if(net.session){roomAction(()=>net.start());return;}
    newGame();changePhase('playing');lastTime=0;
    playSound('start');announce((game.timeLeft===null?'练习':'对战')+'开始，你是左上角的'+names[0]+'。');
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
    const entry=sharedKeyboard()?'local-duo-open':'lan-open';
    resetLobby();$(entry).focus({preventScroll:true});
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
  function openHelp(){
    $('guide-keys').textContent=sharedKeyboard()
      ? duoInstructions()+'Esc 暂停或继续。'
      : '用方向键或 WASD 移动，空格放泡或用自救针，Esc 暂停。触屏用左侧十字键移动，右手同时放泡。';
    openPanel('guide-dialog');
  }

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
    notice.hidden=!message || $('room-panel').open || $('lan-dialog').open;
    if($('lan-dialog').open) {
      $('lan-error').textContent=message || '';
      $('lan-error').hidden=!message;
    }
  }

  function renderTransport() {
    const route=net.transport || {kind:'server'};
    const names={direct:'设备直连', 'bot-host':'本机对战', 'local-server':'本机服务器入口', 'lan-server':'局域网服务器', server:'房间服务器'};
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
      const team=netMode==='teams' ? teamNames[Math.floor(player.seat/2)]+' · ' : '';
      row.querySelector('b').textContent=team+id+' '+(player.occupied?names[player.seat]:'空位');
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
    $('lan-invite-help').hidden=!select.value || session.seat!==0 || !net.localLobby;
    $('invite-tip').hidden=!!select.value;
  }

  function renderRoomControls() {
    const session=net?.session, state=net?.state;
    const guest=!!session && session.seat!==0;
    const seats=state?.players || [];
    const capacity=BubbleGame.roomCapacities[netMode];
    const flex=netMode==='lan' || !!state?.lanMode;
    const teams=netMode==='teams';
    const present=seats.filter(p=>p.bot || p.connected).length;
    const needed=flex || teams ? seats.filter(p=>p.occupied).length : capacity;
    const missing=!!session && (!present || present<needed);
    const reconnecting=roomStatus==='reconnecting' && !!session;
    $('lan-open').hidden=!!session;
    $('lan-open').disabled=busy;
    $('local-duo-open').hidden=!!session || !canShareKeyboard();
    $('duo-bindings').hidden=!canShareKeyboard();
    $('local-duo-open').disabled=busy;
    $('lan-host-local').hidden=!net.localLobby;
    $('lan-host-local').disabled=busy;
    $('lan-host-public').hidden=net.localLobby;
    $('lan-host-tip').hidden=!net.localLobby;
    $('lan-join-form').hidden=nativeHost || !!session;
    $('room-rules').hidden=offline;
    $('room-rules').disabled=$('room-modes').disabled=guest || busy || reconnecting;
    $('room-modes').hidden=teams || flex || offline;
    for(const radio of document.querySelectorAll('[name="room-rule"]')) radio.checked=radio.value===(teams?'teams':'ffa');
    $('team-rule-hint').hidden=!teams || offline;
    for(const radio of document.querySelectorAll('[name="room-mode"]')){
      radio.checked=radio.value===netMode;
      radio.disabled=seats.some(p=>p.occupied && !p.bot && p.seat>=BubbleGame.roomCapacities[radio.value]);
      radio.parentElement.title=radio.disabled?'此玩法的席位数不足以容纳已入座的玩家':'';
    }
    $('map-permission').hidden=!guest;
    $('map-open').lastElementChild.textContent=guest?'查看地图':'切换地图';
    document.querySelectorAll('.map-tile').forEach(b=>b.disabled=guest || busy || reconnecting);
    $('offline-tip').hidden=!offline;
    $('join-form').hidden=offline || !!session;
    $('join-form').querySelector('button').disabled=busy;
    $('room-banner').hidden=!session;
    $('match-room').hidden=!session || phase==='ready';
    renderTransport();
    $('back-lobby').hidden=guest;
    $('back-lobby').textContent=session?'返回房间换地图':'返回大厅';
    if(session) {
      $('room-code').textContent=session.code;
      $('room-name').textContent=roomNames[netMode]+' · '+present+'/'+capacity;
      renderInvites(session);
      renderRoomSeats(seats,session,!guest && state?.phase==='lobby',busy || reconnecting);
      $('bot-invite-tip').hidden=state?.phase!=='lobby' || !seats.some(p=>p.bot);
    }
    let action='开始游戏';
    if(!session)action='创建'+roomNames[netMode];
    else if(reconnecting)action='正在重连…';
    else if(missing)action='等待入座 · '+present+'/'+needed;
    else if(guest)action='等待房主开局';
    $('start-label').textContent=action;
    $('start').hidden=offline;
    $('start').disabled=busy || guest || missing || reconnecting || offline;
    $('room-map-open').closest('.map-group').hidden=offline;
    $('practice-start').disabled=busy;
    $('settings-open').textContent=session?'我的房间':'联机对战';
    $('settings-open').disabled=busy;
    if(phase==='ready')$('setting-title').lastElementChild.textContent=flex?'局域网模式':'联机对战';
    $('pause').disabled=$('overlay-primary').disabled=busy || (!!session && (missing || reconnecting || (guest && phase==='ended')));
    if(guest && phase==='ended') $('pause').textContent=$('overlay-primary').textContent='等待房主再来一局';
    if(phase==='paused' && session && state?.reason==='disconnect') {
      $('overlay-title').textContent=missing?'等待好友重连':'好友已重连';
      $('overlay-text').textContent=missing?'对局已保留，等待好友返回（'+present+'/'+needed+'）。':'玩家已到齐，可以继续对战。';
    }
  }

  function resetLobby() {
    if(netMode==='lan')netMode='versus';
    mode=netMode;
    interpolation=null;visualGame=null;
    showMessage('');
    newGame();changePhase('ready');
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
    if(phase!=='ready' || busy || !maps[key] || (net.session && (mySeat()!==0 || roomStatus==='reconnecting')))return;
    $('map-dialog').close();
    if(key===map)return;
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
    netMode=mode=state.mode;map=state.map;
    const incoming=state.phase==='lobby'?'ready':state.phase;
    const firstRoom=lobbySignature==='';
    const freshRound=state.round!==roomRound;
    if(freshRound){inspectedSeat=null;emotes.clear();}
    const phaseChange=incoming!==phase || firstRoom;
    const now=performance.now();
    if(state.game) {
      const oldVisual=visualGame?.players || game?.players;
      interpolation=(!phaseChange && !freshRound && oldVisual) ? {
        from:state.game.players.map((p,i)=>BubbleArt.playerBlendOrigin(oldVisual[i],p,state.game.tiles)), at:now,
        duration:Math.min(100,Math.max(28,now-(interpolation?.at??now-50))),
        slides:crateSlides(game,state.game,visualGame?.pushes),
      } : null;
      if(!visualGame || freshRound)visualGame={};
      game=state.game;
      if(!interpolation)Object.assign(visualGame,game);
    } else if(phaseChange || oldMode!==mode || oldMap!==map || state.players.some(p=>{
      const player=playerAtSeat(p.seat);
      const bot=p.bot || (mode==='teams' && !p.occupied);
      return (mode==='lan' && p.occupied!==!!player) || !!bot!==!!player?.bot;
    })) {
      interpolation=null;visualGame=null;newGame();
    }
    roomRound=state.round;
    if(phaseChange || (freshRound && state.game)) {
      changePhase(incoming);mapThumbnail();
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
    resetLobby();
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

  function openRoom(){
    openPanel('room-panel');
    // The Mac may have switched Wi-Fi since this room was created.
    void net.refreshInvites?.().catch(()=>{});
  }
  function openLan(invite) {
    $('lan-error').hidden=true;
    $('lan-address').removeAttribute('aria-invalid');
    if (invite) $('lan-address').value=invite;
    if (nativeHost) $('lan-host-tip').textContent='创建房间后，点窗口上的「邀请好友」。加入另一台 Mac 的房间时，用 Safari 打开对方的邀请链接。';
    openPanel('lan-dialog');
  }
  $('lan-open').addEventListener('click',()=>openLan());
  $('lan-rules').addEventListener('change',()=>{
    const teams=lanTeams();
    $('lan-bots-label').hidden=$('lan-bots').hidden=teams;
    $('lan-team-hint').hidden=!teams;
  });
  $('lan-host-local').addEventListener('click',()=>{
    if(net.session || !net.localLobby)return;
    const options=lanTeams() ? {mode:'teams',map,lanMode:true} : {mode:'lan',map,botSeats:selectedBots().map(seat=>4-seat)};
    roomAction(()=>net.create(options));
  });
  $('lan-join-form').addEventListener('submit',e=>{
    e.preventDefault();
    let invitation;
    try {invitation=net.lanInvitation($('lan-address').value);}
    catch (error) {
      $('lan-error').textContent=error.message;
      $('lan-error').hidden=false;
      $('lan-address').setAttribute('aria-invalid','true');
      $('lan-address').focus();
      return;
    }
    const room=invitation.searchParams.get('room');
    if (invitation.origin===location.origin) {
      openRoom();
      if (room) roomAction(()=>net.join(room));
    } else {
      location.assign(invitation.href);
    }
  });
  $('settings-open').addEventListener('click',openRoom);
  $('match-room').addEventListener('click',openRoom);
  $('field-pause').addEventListener('click',pause);
  $('friends-link').addEventListener('click',openRoom);
  for(const button of document.querySelectorAll('[data-close]')) {
    button.addEventListener('click',()=>$(button.dataset.close).close());
  }
  for(const dialog of document.querySelectorAll('dialog')){
    dialog.addEventListener('click',event=>{
      if(event.target!==dialog)return;
      const {left,right,top,bottom}=dialog.getBoundingClientRect();
      if(event.clientX<left || event.clientX>right || event.clientY<top || event.clientY>bottom)dialog.close();
    });
    dialog.addEventListener('close',()=>{
      if(document.querySelector('dialog[open]'))return;
      if(resumeAfterPanels){
        resumeAfterPanels=false;
        if(phase==='paused' && !document.hidden && !net.session)resume();
      }
      if(phase==='playing')$('board').focus({preventScroll:true});
    });
  }
  function changeRoomMode(selected) {
    if(net.session)roomAction(()=>net.configure({mode:selected,map}));
    else {netMode=mode=selected;newGame();renderRoomControls();}
  }
  $('room-modes').addEventListener('change',event=>{
    lastFreeMode=event.target.value;
    changeRoomMode(lastFreeMode);
  });
  $('room-rules').addEventListener('change',event=>{
    if(event.target.value==='teams'){
      if(freeModes.includes(netMode))lastFreeMode=netMode;
      changeRoomMode('teams');
    }else if(net.state?.lanMode)changeRoomMode('lan');
    else {
      const humans=net.state?.players.filter(p=>p.occupied && !p.bot) || [];
      const fits=variant=>humans.every(p=>p.seat<BubbleGame.roomCapacities[variant]);
      changeRoomMode(fits(lastFreeMode)?lastFreeMode:freeModes.find(fits));
    }
  });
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
        if(url.origin!==location.origin){
          if (!nativeHost) {
            try {openLan(net.lanInvitation(url.href).href);return;} catch {}
          }
          showMessage('这份邀请来自另一台服务器，请直接在浏览器打开邀请链接。');
          return;
        }
      } catch {input='';}
    }
    const code=input.toUpperCase();
    if(!/^[A-Z2-9]{6}$/.test(code)){showMessage('请输入 6 位房间码，或粘贴邀请链接。');return;}
    roomAction(()=>net.join(code));
  });
  $('switch-invite').addEventListener('click',()=>roomAction(async()=>{
    const code=conflictingInvite;
    await net.leave();
    $('join-code').value=code;
    await net.join(code);
  }));
  $('leave-room').addEventListener('click',()=>roomAction(()=>net.leave()));
  $('invite-address').addEventListener('change',()=>{ $('invite-link').value=$('invite-address').value; });
  async function copyRoomLink(checkConnection) {
    const field=$('invite-link');
    const selected=$('invite-address').value;
    if(!net?.session || !selected)return;
    const url=new URL(selected);
    if(checkConnection)url.pathname='/lan-check';
    field.value=url.href;
    const label=checkConnection?'测试链接':'邀请链接';
    field.setAttribute('aria-label',label);
    try{
      if(navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(field.value);
      else {
        field.hidden=false;field.select();
        if(!document.execCommand('copy'))throw Error('manual');
      }
      field.hidden=true;showMessage('已复制'+label+'，请发给好友。');
    }catch {field.hidden=false;field.select();showMessage('请复制上方的'+label+'，发给好友。');}
  }
  $('copy-invite').addEventListener('click',()=>copyRoomLink(false));
  $('copy-lan-check').addEventListener('click',()=>copyRoomLink(true));
  net.on('state',handleRoom);
  net.on('invites',renderInvites);
  net.on('transport',renderTransport);
  function showEmote({seat,id}) {
    if(!Object.hasOwn(emoticons,id) || !playerAtSeat(seat))return;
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
    const saved=JSON.parse(localStorage.getItem('bubble-arcade-duo-keys'));
    if(Array.isArray(saved) && saved.length===2 && saved.every(dropKeyLabel) && saved[0].code!==saved[1].code)sharedActions=saved;
  }catch{}

  const bindingButtons = [...$('duo-bindings').querySelectorAll('[data-bind-seat]')];
  const bindingHint = $('duo-bind-hint');
  function renderBindings() {
    for (const label of document.querySelectorAll('[data-duo-key]')) {
      label.textContent=dropKeyLabel(sharedActions[Number(label.dataset.duoKey)]);
    }
    bindingButtons.forEach((button, seat) => {
      button.setAttribute('aria-label','更改 P'+(seat+1)+' 放泡键，当前为'+dropKeyLabel(sharedActions[seat]));
    });
  }
  renderBindings();
  function stopCapture() {
    for(const button of bindingButtons)button.setAttribute('aria-pressed','false');
    bindingHint.textContent='';
  }
  $('pref-dialog').addEventListener('close',stopCapture);
  bindingButtons.forEach((button, seat) => {
    button.addEventListener('click', () => {
      button.focus();
      if(button.getAttribute('aria-pressed')==='true') { stopCapture(); return; }
      button.setAttribute('aria-pressed','true');
      bindingHint.textContent='按下 P'+(seat+1)+' 的新放泡键，Esc 取消。';
    });
    button.addEventListener('blur',stopCapture);
    button.addEventListener('keydown', event => {
      // A held Enter would otherwise click the focused button again after it has been bound.
      if(event.repeat && (event.key==='Enter' || event.code==='Space')) {event.preventDefault(); return;}
      if(button.getAttribute('aria-pressed')!=='true' || event.code==='Tab')return;
      if(event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) {
        if(event.key==='Enter' || event.code==='Space')event.preventDefault();
        bindingHint.textContent='请选择单个按键。';
        return;
      }
      event.preventDefault();
      if(event.repeat || event.isComposing)return;
      if(event.code==='Escape'){stopCapture();return;}
      const binding={code:event.code,label:event.key};
      if(Object.hasOwn(duoKeys,binding.code)) { bindingHint.textContent='这个键用于移动，请换一个。'; return; }
      if(!dropKeyLabel(binding)) { bindingHint.textContent='可选字母、数字、标点、空格或回车。'; return; }
      if(binding.code===sharedActions[1-seat].code) { bindingHint.textContent='另一位玩家已使用这个键，请换一个。'; return; }
      sharedActions[seat]=binding;
      remember('duo-keys',JSON.stringify(sharedActions));
      renderBindings();
      stopCapture();
      bindingHint.textContent='P'+(seat+1)+' 放泡键已改为'+dropKeyLabel(binding)+'。';
    });
  });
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
  for(const id of ['map-open','room-map-open']) $(id).addEventListener('click',event=>{
    if(phase!=='ready')return;
    const dialog=$('map-dialog');
    // Keep room settings underneath so closing the chooser restores the caller.
    event.currentTarget.focus({preventScroll:true});
    dialog.showModal();
    dialog.querySelector('.map-tile[aria-pressed="true"]:enabled')?.focus();
  });
  $('start').addEventListener('click',()=>{
    if(net.session)startGame();
    else if(!offline){unlockAudio();roomAction(()=>net.create({mode:netMode,map}));}
  });
  function playLocal(variant){
    if(busy || net.session || phase!=='ready')return;
    mode=variant;startGame();
  }
  $('practice-start').addEventListener('click',()=>playLocal(lanTeams()?'teams':'lan'));
  desktopPointer.addEventListener('change',()=>{
    renderRoomControls();
    if(!canShareKeyboard() && $('local-duo-dialog').open)$('local-duo-dialog').close();
  });
  $('local-duo-open').addEventListener('click',()=>{
    if(canShareKeyboard() && !net.session)openPanel('local-duo-dialog');
  });
  $('local-duo-start').addEventListener('click',()=>{
    if(canShareKeyboard())playLocal(document.querySelector('[name="local-duo-rule"]:checked').value);
  });
  $('practice-restart').addEventListener('click',()=>{if(!net.session && game.timeLeft===null && phase==='paused')startGame();});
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

  window.addEventListener('keydown',e=>{
    if(e.defaultPrevented || e.isComposing || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || document.querySelector('dialog[open]'))return;
    if(!$('emote-menu').hidden && e.code==='Escape'){e.preventDefault();closeEmotes();$('emote-toggle').focus();return;}
    if(e.code==='Escape' && (phase==='playing'||phase==='paused')){e.preventDefault();if(!e.repeat){if(phase==='playing')pause();else resume();}return;}
    if(phase!=='playing')return;
    if(e.target.closest?.('input,textarea,select,[contenteditable="true"]'))return;
    const shared=sharedKeyboard();
    const movement=(shared?duoKeys:teamKeys)[e.code];
    const bomb=shared?sharedActions.findIndex(binding=>binding.code===e.code):(e.code==='Space'?0:-1);
    if(!movement && bomb<0)return;
    if(bomb>=0 && e.target.closest?.('button,a'))return;
    e.preventDefault();if(e.repeat)return;
    if(movement)pressed.set(e.code,movement);else drops.add(bomb);
    sendRoomInput();
  });
  window.addEventListener('keyup',e=>releaseControl(e.code));
  window.addEventListener('blur',()=>{stopCapture();clearInput();if(phase==='playing' && !net?.session)pause();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){clearInput();if(phase==='playing' && !net?.session)pause();}syncMusic();});
  // An invited guest can reach a running match before their first gesture.
  for (const event of ['pointerdown','keydown']) document.addEventListener(event,()=>{
    if(phase==='playing' && audio?.state!=='running')unlockAudio();
  }, {capture:true, passive:true});
  const offsets={up:[0,0,-1],down:[0,0,1],left:[0,-1,0],right:[0,1,0]};
  function steerPad(button) {
    if(padButton===button)return;
    padButton?.classList.remove('held');
    padButton=button;
    pressed.delete('touch-direction');
    if(button){
      button.classList.add('held');
      pressed.set('touch-direction',offsets[button.dataset.move]);
    }
    sendRoomInput();
  }
  dpad.addEventListener('pointerdown',event=>{
    if(phase!=='playing' || padPointer!==null || event.button!==0)return;
    event.preventDefault();
    padPointer=event.pointerId;
    dpad.setPointerCapture(padPointer);
    steerPad(event.target.closest('[data-move]'));
  });
  dpad.addEventListener('pointermove',event=>{
    if(event.pointerId!==padPointer)return;
    // Capture keeps this thumb bound to movement, including on the neutral center and outside the pad.
    steerPad(document.elementFromPoint(event.clientX,event.clientY)?.closest('[data-move]') || null);
  });
  for(const type of ['lostpointercapture','pointerup','pointercancel'])dpad.addEventListener(type,event=>{
    if(event.pointerId!==padPointer)return;
    padPointer=null;
    steerPad(null);
  });
  // Native keyboard and assistive activations issue a click without a held pointer.
  let releaseNudge;
  dpad.addEventListener('click',event=>{
    const movement=offsets[event.target.dataset.move];
    if(event.detail!==0 || !movement || phase!=='playing')return;
    clearTimeout(releaseNudge);
    pressed.set('direction-nudge',movement);
    sendRoomInput();
    releaseNudge=setTimeout(()=>releaseControl('direction-nudge'),150);
  });
  function releaseDrop(){
    dropPointer=null;
    touchDrop.classList.remove('held');
  }
  function tapDrop(){
    if(phase!=='playing')return;
    drops.add(0);
    sendRoomInput();
  }
  touchDrop.addEventListener('pointerdown',event=>{
    if(phase!=='playing' || event.button!==0 || dropPointer!==null)return;
    event.preventDefault();
    dropPointer=event.pointerId;
    touchDrop.setPointerCapture(dropPointer);
    touchDrop.classList.add('held');
    tapDrop();
  });
  for(const type of ['lostpointercapture','pointerup','pointercancel'])touchDrop.addEventListener(type,event=>{
    if(event.pointerId===dropPointer)releaseDrop();
  });
  touchDrop.addEventListener('click',event=>{
    if(event.detail===0)tapDrop();
  });
  buildGallery();
  resetLobby();
  $('lobby').inert=false;
  loading.hidden=true;
  try { localStorage.setItem('bubble-arcade-loaded','1'); } catch {}
  requestAnimationFrame(frame);
  if(!offline) connectOnOpen();
})().catch(error => {
  const loading = document.getElementById('loading-art');
  if (!loading.hidden) loading.dispatchEvent(new CustomEvent('booterror', {detail:'游戏程序未能启动，请重新载入。'}));
  console.error(error);
});
