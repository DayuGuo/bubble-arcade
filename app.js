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
    leviathan: ['深潮龙王', 'Tide Dragon'],
  };
  const teamNames=['红队','蓝队'];
  const names = ['卷卷', '一一', '泡泡', '嘿嘿'];
  const playerLabel = seat => 'P'+(seat+1)+' '+names[seat];
  const itemGuide = {
    capacity: ['水泡 +1', '多放一个水泡，最多可同时放置 5 个。'],
    power: ['炸弹', '拾取后，水柱向四个方向各延伸 1 格，最远 8 格。'],
    speed: ['跑鞋', '提高本局的基础移动速度。'],
    shield: ['盾牌', '保护 6 秒，抵挡水柱和冒险中的怪物。'],
    needle: ['自救针', '对战中受困时按放泡键脱身。冒险中拾取立即回复一颗心，上限三颗。满血时留在地上。'],
  };
  const emoticons = {wave:'你好', heart:'比心', cheer:'加油', gg:'好局'};
  const powerGuide = {
    lure:['诱饵泡','叶子会吸引附近的小怪，让它们追着水泡走。'],
    echo:['回声泡','水柱退去后留下半透明水花，半秒后在原处再冲一次。'],
    roll:['滚滚泡','离开放泡格，再迎着自己的水泡走，把它踢向前方。'],
  };
  const bossTells={stalk:'引它撞墙',warn:'避开爪印',charge:'冲锋中',stunned:'击中软腹'};
  const tideTells={cross:'避开十字水柱',ring:'躲开环潮',undertow:'留意脚下落潮'};
  const skillTells={pincer:'横钳 · 上下避开',feather:'落羽 · 离开标记',slime:'黏液 · 绕开减速区'};
  const emotes = new Map();
  let inspectedSeat = null, volume = 65, reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let lastEmoteAt = -Infinity;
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
  function bubbleKeyHint() {
    return game.adventure?'放水泡':'放水泡或用自救针';
  }
  function duoInstructions() {
    const action=' '+bubbleKeyHint()+'。';
    return 'P1 用 WASD 移动、'+dropKeyLabel(sharedActions[0])+action+'P2 用方向键移动、'+dropKeyLabel(sharedActions[1])+action;
  }
  const pressed = new Map();
  const drops = new Set();
  const dpad = $('dpad');
  const touchDrop = $('touch-drop');
  let padPointer = null, padButton = null;
  let dropPointer = null;
  let phase = 'ready';
  let mode = 'battle', humans = 1, bots = 3;
  let setupMode = 'battle';
  let map = 'sakura', lastField = map;
  let game;
  const desktopPointer = matchMedia('(hover: hover) and (pointer: fine)');
  const mobileBrowser = /Android|iPad|iPhone|iPod|Mobile/i.test(navigator.userAgent) ||
    (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1);
  const canShareKeyboard = () => desktopPointer.matches && !mobileBrowser;
  const sharedKeyboard = () => phase !== 'ready' && humans === 2;
  const playerAtSeat = id => game.players.find(player => player.id === id);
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
    const playing = phase === 'playing' && !game?.countdown && !game?.adventure?.draft && !document.hidden &&
      soundEnabled && audio?.state === 'running';
    music?.(playing, game?.stats.elapsed || 0, soundEnabled ? volume : 0, game?.rushAt);
  }

  function playSound(event, id) {
    if (!soundEnabled || !volume || !audio || audio.state !== 'running') return;
    if (event === 'end') event = id === 'win' ? 'win' : 'lose';
    if (['item','trap','rescue'].includes(event) && id !== 0 && !(sharedKeyboard() && id === 1)) return;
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
    for(const [key, [name]] of Object.entries(maps)) {
      const button=document.createElement('button');
      button.type='button'; button.className='map-tile'; button.dataset.map=key;
      const art=document.createElement('canvas'); art.width=192; art.height=108; art.setAttribute('aria-hidden','true');
      const title=document.createElement('span');title.textContent=name;
      if(key==='leviathan'){
        const detail=document.createElement('small');detail.textContent='直接挑战最终首领';
        title.append(detail);
      }
      const mark=document.createElement('span');mark.className='map-mark';mark.textContent='✓';mark.setAttribute('aria-hidden','true');
      button.append(art,title,mark); $('map-gallery').append(button);
      BubbleArt.drawMapThumb(art,key);
      button.addEventListener('click',()=>selectMap(key));
    }
  }

  function newGame() {
    const seats = Array.from({length:humans}, (_, i) => i);
    const botSeats = Array.from({length:bots}, (_, i) => humans + i);
    game = BubbleGame.createGame({mode, map, seats, botSeats, sound:playSound});
    inspectedSeat=null;
    emotes.clear();
    rosterState='';inventoryState='';
    mapThumbnail(); refreshHud(); paint(0);
  }

  function updateRoster() {
    const selected=inspectedSeat??0;
    const state=game.players.map(p=>[p.id,p.alive,!!p.trapped,p.items,p.bot,p.shield>0,p.hp,
      ...BubbleGame.itemTypes.map(type=>p.pickups?.[type] || 0)].join(':')).join('|')+'|'+selected;
    if(state===rosterState)return;
    rosterState=state;
    const roster=$('roster');
    while(roster.children.length>game.players.length)roster.lastElementChild.remove();
    for(const [position,p] of game.players.entries()) {
      const status=!p.alive?(game.adventure?'倒下':'出局'):p.trapped?'受困':p.shield>0?'护盾':'';
      const teamLabel=mode==='teams' ? teamNames[p.team] : '';
      let el=roster.children[position];
      if(el?.dataset.seat!==String(p.id)) {
        const previous=el;
        el=document.createElement('button');el.type='button';el.dataset.seat=p.id;
        const av=document.createElement('canvas');av.width=96;av.height=96;av.className='avatar';av.setAttribute('aria-hidden','true');
        const text=document.createElement('span'), seat=document.createElement('b'), name=document.createElement('small'), count=document.createElement('span');
        seat.textContent='P'+(p.id+1);
        name.textContent=names[p.id];
        count.className='picked';
        el.setAttribute('aria-controls','bag-dialog');text.append(seat,name);
        el.append(av,text,count);
        if(previous)previous.replaceWith(el);else roster.append(el);
        BubbleArt.drawPortrait(av,p.id,{face:true});
      }
      const display=[status,p.items,p.id===selected,p.bot,teamLabel,p.hp].join('|');
      if(el.dataset.display===display)continue;
      el.dataset.display=display;
      el.dataset.bot=String(p.bot);
      el.className='player'+(!p.alive?' dead':p.trapped?' trapped':'');
      el.setAttribute('aria-pressed',String(p.id===selected));
      const detail=el.lastElementChild;
      if(game.adventure) {
        detail.className='picked life-hearts';
        detail.dataset.status=status;
        if(detail.childElementCount!==p.maxHp) {
          detail.replaceChildren(...Array.from({length:p.maxHp}, ()=>{
            const heart=document.createElement('canvas');
            icon(heart,'heart');
            return heart;
          }));
        }
        Array.from(detail.children).forEach((heart,index)=>heart.classList.toggle('empty',index>=p.hp));
        if(phase==='playing' && detail.dataset.hp!==undefined && Number(detail.dataset.hp)!==p.hp) {
          announce(names[p.id]+'剩余 '+p.hp+' 颗心');
        }
        detail.dataset.hp=p.hp;
        detail.setAttribute('aria-hidden','true');
      } else {
        detail.className='picked';
        delete detail.dataset.hp;
        delete detail.dataset.status;
        detail.removeAttribute('aria-hidden');
        detail.textContent=[teamLabel,status || (p.bot?'电脑':'')].filter(Boolean).join('·') || '拾取 '+p.items;
      }
      const identity=[playerLabel(p.id)];
      if(teamLabel)identity.push(teamLabel);
      if(game.adventure)identity.push('生命 '+p.hp+' / '+p.maxHp);
      if(p.bot)identity.push('电脑');
      if(status)identity.push(status);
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
    label.textContent=names[player.id];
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
    const participants=game.players;
    const seats=participants.map(p=>[p.id,p.bot].join(':')).join(',');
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
        if(phase==='playing' && !player.bot && count>Number(slot.dataset.count)) {
          collected.push(playerLabel(player.id)+' 拾取'+name+'，累计 '+count+' 件');
        }
        slot.dataset.count=String(count);
        slot.lastElementChild.textContent=String(count);
        slot.title=name+' · 已拾取 '+count+' 件';
      }
      row.setAttribute('aria-label',playerLabel(player.id)+(player.bot?'（机器人）':'')+'的道具口袋，'+(summary.join('，') || '尚未拾取'));
    }
    if(collected.length)$('pickup-notice').textContent=collected.join('。');
  }

  function updatePocket() {
    const p=playerAtSeat(inspectedSeat??0) || game.players[0];
    const shield=Math.ceil(p.shield || 0);
    const key=[p.id,p.bot,p.items,p.needles,shield,p.power,p.capacity,p.speed,...(p.powers || []),...Object.keys(itemGuide).map(type=>p.pickups?.[type]||0)].join('|');
    if(key===inventoryState)return;
    inventoryState=key;
    $('inventory-label').textContent=playerLabel(p.id)+(p.bot?' · 机器人':' · 玩家');
    $('bag-total').textContent='共拾取 '+p.items+' 件';
    for(const tile of $('inventory').children) {
      const count=p.pickups?.[tile.dataset.item]||0;
      tile.lastElementChild.textContent=String(count);
      tile.dataset.owned=String(count>0);
    }
    $('abilities').textContent='水泡容量 '+p.capacity+' · 射程 '+p.power+' · 速度 Lv.'+(1+Math.round((p.speed-3.55)/.42));
    const active=[];
    if(shield)active.push('护盾 '+shield+' 秒');
    if(!game.adventure && p.needles)active.push('可用自救针 ×'+p.needles);
    for(const power of p.powers || [])active.push(powerGuide[power][0]);
    $('effect-state').hidden=!active.length;$('effect-state').textContent=active.join(' · ');
  }

  function updateScores() {
    const scoreboard=$('scoreboard'), adventure=game.adventure, practice=!adventure && game.timeLeft===null;
    const stage=$('adventure-stage');
    stage.hidden=!adventure;
    scoreboard.classList.toggle('practice',practice);
    const label=adventure?'冒险进度':practice?'单人练习已用时间':'本局击败数和剩余时间';
    if(scoreboard.getAttribute('aria-label')!==label)scoreboard.setAttribute('aria-label',label);
    if(adventure) {
      const boss=game.monsters.find(m=>m.id===adventure.bossId) ||
        adventure.clear?.monsters.find(m=>m.id===adventure.bossId);
      const guardian=BubbleAdventure.bosses[boss?.kind];
      const location=maps[game.map][0];
      const wave=adventure.final?'终章 · 深潮龙王':adventure.wave+'/'+adventure.totalWaves+' '+(guardian?.name || location);
      let progress;
      if(adventure.clear)progress=adventure.final?'龙王已击败':'本关完成';
      else if(boss?.kind==='leviathan'){
        const ally=game.monsters.find(m=>m.summoned);
        const summoned=BubbleAdventure.bosses[ally?.kind];
        let tell;
        if(boss.phase==='warn' || boss.phase==='strike'){
          if(boss.attack==='frostPincer')tell=boss.secondPulse?'霜羽横潮 · 上下躲':'霜羽横潮 · 离开标记';
          else if(boss.attack==='ring' && boss.inwardRing)tell='环潮内收';
          else tell=tideTells[boss.attack];
        }else if(summoned){
          tell=ally.phase==='warn' || ally.phase==='strike'?summoned.hint:summoned.name+' · 一击可破';
        }else if(ally?.kind==='hermit'){
          tell=ally.phase==='warn' || ally.phase==='charge'?'避开冲锋爪印':'寄居蟹 · 一击可破';
        }else tell=boss.phase==='recover'?'趁收招反击':'准备迎击';
        progress=boss.hp+'/'+boss.maxHp+' · '+tell;
      }else if(guardian){
        const tell=boss.phase==='recover'?'破绽 · 放泡反击':boss.phase==='stalk'?guardian.attack:guardian.hint;
        progress=boss.hp+'/'+boss.maxHp+' · '+tell;
      }else if(boss?.kind==='hermit'){
        progress='寄居蟹 '+boss.hp+'/'+boss.maxHp+' · '+bossTells[boss.phase];
      }else{
        const minions=adventure.waveTarget-(adventure.mapBosses ? 1 : 0);
        if(adventure.final)progress=game.result?.outcome==='win'?'龙王已击败':'准备迎击';
        else if(adventure.draft)progress='本关完成 · 选择能力';
        else if(adventure.mapBosses && adventure.waveKills===minions)progress='小怪已清完 · 首领登场';
        else progress=skillTells[adventure.skill?.kind] ||
          BubbleAdventure.habitats[game.map].name+' · '+adventure.waveKills+'/'+minions;
      }
      if($('wave-number').textContent!==wave)$('wave-number').textContent=wave;
      if($('wave-kills').textContent!==progress)$('wave-kills').textContent=progress;
      if($('arena-title').textContent!==wave)$('arena-title').textContent=wave;
      return;
    }
    if(practice)return;
    const teamPlay=mode==='teams', own=game.players[0];
    const leader=game.players.slice(1).reduce((best,p)=>p.kos>best.kos?p:best);
    const sides=teamPlay ? [0,1].map(team=>game.players.filter(p=>p.team===team).reduce((sum,p)=>sum+p.kos,0)) :
      [own.kos,leader.kos];
    const labels=teamPlay?teamNames:[playerLabel(own.id),playerLabel(leader.id)];
    for(const [i,id] of ['score-home','score-away'].entries()) {
      const node=$(id);
      if(node.dataset.label===labels[i] && node.dataset.score===String(sides[i]))continue;
      const emblem=document.createElement('canvas'), score=document.createElement('b');
      emblem.setAttribute('aria-hidden','true');
      if(!teamPlay){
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
    const showIntro=phase==='playing' && (game.adventure || game.timeLeft!==null);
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
    const label=value==='GO!'?'开战！':sharedKeyboard()?duoKeyHint():playerLabel(0);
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
    const p=game.players[0];
    const dropLabel=$('touch-drop').lastElementChild;
    const action=p.trapped && p.needles?'用自救针':'放水泡';
    if(dropLabel.textContent!==action){
      dropLabel.textContent=action;
      $('touch-drop').classList.toggle('use-needle',action==='用自救针');
    }
  }

  function paint(time) {
    const shown={};
    for(const [seat,entry] of emotes) {
      if(entry.until>performance.now())shown[seat]=entry.id;
      else emotes.delete(seat);
    }
    const board=$('board');
    BubbleArt.drawBoard(board,game,{time,map:game.map,reducedMotion,emotes:shown});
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
  }
  function playerInput(seat) {
    const input={dx:0,dy:0,drop:drops.delete(seat)};
    for(const [id,dx,dy] of pressed.values()){
      if(id===seat){input.dx=dx;input.dy=dy;}
    }
    return input;
  }
  function changePhase(value) {
    clearInput(); phase=value;document.body.dataset.phase=phase;updateRoundIntro();syncMusic();
    $('board').setAttribute('aria-label',sharedKeyboard()?'本地双人场地。'+duoInstructions():'游戏场地，方向键移动，空格'+bubbleKeyHint()+'。');
    const adventure=game.adventure, practice=!adventure && game.timeLeft===null;
    const activity=adventure?'冒险':practice?'练习':'对战';
    $('field-pause').hidden=phase!=='playing';
    if(phase==='playing') {
      for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close();
      window.scrollTo(0,0);
    }
    $('board-overlay').hidden=phase==='ready'||phase==='playing';
    const resumeLabel='继续'+activity, restartLabel=adventure?'再次冒险':practice?'再练一次':'再来一局';
    $('field-pause').title='暂停'+activity;
    $('field-pause').setAttribute('aria-label',$('field-pause').title);
    $('practice-restart').hidden=phase!=='paused';
    $('practice-restart').textContent='重新开始'+activity;
    if(phase==='paused'||phase==='ended') {
      const outcome=game.result?.outcome, own=game.players[0];
      let title, summary;
      if(phase==='paused') {
        title=activity+'暂停';
        summary='按 Esc 或点下方按钮继续。';
      } else if(adventure) {
        title=outcome==='win'?'冒险通关！':'冒险结束';
        const stage=adventure.final?'最终决战':'第 '+adventure.wave+' 关 · '+maps[game.map][0];
        const kills=game.players.reduce((total,player)=>total+player.kos,0);
        summary=stage+' · 共击退 '+kills+' 只怪物';
      } else if(practice) {
        title='练习结束';
        summary='用时 '+Math.ceil(game.stats.elapsed)+' 秒 · 拾取 '+own.items+' 件 · 破坏 '+own.crates+' 个障碍';
      } else {
        const winner=game.result.winner;
        const victor=game.players.find(player=>player.team===winner);
        if(winner===null)title='平局！';
        else if(mode==='teams')title=teamNames[winner]+'获胜！';
        else title=playerLabel(victor.id)+' 获胜！';
        summary=game.players.map(p=>playerLabel(p.id)+' 击败 '+p.kos+' 人').join(' · ');
      }
      $('overlay-title').textContent=title;
      $('overlay-text').textContent=summary;
      $('overlay-primary').textContent=phase==='paused'?resumeLabel:restartLabel;
      icon($('overlay-icon'),phase==='paused'?'pause':outcome==='win'?'cup':'logo');
      announce($('overlay-title').textContent);
    }
  }

  function startGame() {
    unlockAudio();
    newGame();changePhase('playing');lastTime=0;
    const activity=game.adventure?.direct?'深潮龙王挑战':game.adventure?'冒险':game.timeLeft===null?'练习':'对战';
    const players=sharedKeyboard()?playerLabel(0)+' 和 '+playerLabel(1):playerLabel(0);
    playSound('start');announce(activity+'开始。本局玩家是 '+players+'。');
    $('board').focus({preventScroll:true});
    if(window.innerWidth<=740)$('arena').scrollIntoView({block:'start'});
  }

  function resume() {
    if(phase!=='paused')return;
    changePhase('playing');lastTime=0;$('board').focus({preventScroll:true});
  }
  function pause() {
    if(phase!=='playing')return;
    if(powerDialog.open)powerDialog.close();
    changePhase('paused');$('overlay-primary').focus({preventScroll:true});
  }
  function returnLobby() {
    mode=map==='leviathan'?'adventure':'battle';humans=1;bots=3;
    changePhase('ready');newGame();
    document.querySelector('[data-play-mode="'+setupMode+'"]').focus({preventScroll:true});
  }
  function openPanel(id) {
    const panel=$(id);
    if(panel.open)return;
    clearInput();
    if(phase==='playing'){pause();resumeAfterPanels=true;}
    panel.showModal();
  }
  function openHelp(event){
    event.currentTarget.focus({preventScroll:true});
    $('guide-keys').textContent=sharedKeyboard()
      ? duoInstructions()+'Esc 暂停或继续。'
      : '用方向键或 WASD 移动，空格'+bubbleKeyHint()+'，Esc 暂停。触屏用左侧十字键移动，右手同时放泡。';
    openPanel('guide-dialog');
  }

  const powerDialog=$('power-dialog');
  const powerButtons=Object.entries(powerGuide).map(([power,[name,description]])=>{
    const button=document.createElement('button');
    button.type='button';button.dataset.power=power;
    const art=document.createElement('canvas');
    art.width=art.height=64;art.setAttribute('aria-hidden','true');
    BubbleObjects.drawPowerIcon(art,power);
    const text=document.createElement('span'), label=document.createElement('b'), hint=document.createElement('small');
    label.textContent=name;hint.textContent=description;text.append(label,hint);
    button.append(art,text);$('power-options').append(button);
    button.addEventListener('click',event=>{
      // The next seat picks from the same three buttons after the first click.
      if(event.detail>1)return;
      const seat=game.adventure?.draft?.pending[0];
      if(!game.choosePower(seat,power))return;
      playSound('item',seat);
      if(game.adventure.draft){showDraft();return;}
      powerDialog.close();clearInput();lastTime=0;refreshHud();
      announce('进入第 '+game.adventure.wave+' 关，'+maps[game.map][0]);
    });
    return button;
  });

  function showDraft(){
    const {wave,pending}=game.adventure.draft, seat=pending[0], p=playerAtSeat(seat);
    if(!powerDialog.open){
      clearInput();powerDialog.showModal();
    }
    BubbleArt.drawPortrait($('power-portrait'),seat,{face:true});
    $('power-turn').textContent='第 '+wave+' 关完成 · '+playerLabel(seat);
    const binding=sharedKeyboard()?dropKeyLabel(sharedActions[seat]):'空格';
    const arrows=sharedKeyboard() && seat===0?'W / S':'↑ / ↓';
    $('power-controls').textContent=canShareKeyboard()?arrows+' 选择 · '+binding+' 确认':'轻点选择，本局生效';
    for(const button of powerButtons){
      button.disabled=p.powers.includes(button.dataset.power);
      button.querySelector('small').textContent=button.disabled?'本局已掌握':powerGuide[button.dataset.power][1];
    }
    powerButtons.find(b=>!b.disabled).focus({preventScroll:true});
    announce($('power-turn').textContent+'，请选择水泡能力');
  }
  powerDialog.addEventListener('keydown',event=>{
    if(event.metaKey || event.ctrlKey || event.altKey || event.isComposing)return;
    if(event.repeat && (event.code==='Enter' || event.code==='Space')){event.preventDefault();return;}
    const seat=game.adventure?.draft?.pending[0];
    if(seat===undefined)return;
    if(sharedKeyboard() && event.code===sharedActions[1-seat].code){event.preventDefault();return;}
    const move=(sharedKeyboard()?duoKeys:teamKeys)[event.code];
    const confirm=event.code===(sharedKeyboard()?sharedActions[seat].code:'Space');
    if(!confirm && (!move || move[0]!==seat))return;
    event.preventDefault();if(event.repeat)return;
    if(confirm){document.activeElement?.closest('[data-power]')?.click();return;}
    const choices=powerButtons.filter(b=>!b.disabled), i=choices.indexOf(document.activeElement);
    choices[(i+move[1]+move[2]+choices.length)%choices.length].focus();
  });
  powerDialog.addEventListener('cancel',event=>{
    event.preventDefault();powerDialog.close();pause();
  });

  function frame(stamp) {
    // The local simulation subdivides elapsed time. Keep the clock and fuses
    // on time at low frame rates, while bounding catch-up after a device stalls.
    const dt=lastTime ? Math.min(1,(stamp-lastTime)/1000) : 1/60;
    lastTime=stamp;
    if(phase==='playing' && !powerDialog.open) {
      if(!game.adventure?.draft)game.update(dt,[playerInput(0),playerInput(1)]);
      refreshHud();
      if(game.result){changePhase('ended');$('overlay-primary').focus({preventScroll:true});}
      else if(game.adventure?.draft && !powerDialog.open)showDraft();
    }
    const paintInterval=phase==='playing'?1000/60:160;
    const intervals=Math.floor((stamp-lastPaint+.5)/paintInterval);
    if (!powerDialog.open && (phase==='playing' || phase==='ended' || phase==='ready') && intervals>0) {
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

  function previewMap(key) {
    if(key===map)return;
    map=key;
    if(key!=='leviathan')lastField=key;
    mode=key==='leviathan'?'adventure':'battle';
    newGame();
  }

  function selectMap(key) {
    $('map-dialog').close();
    previewMap(key);
    if(key==='leviathan' && !$('play-dialog').open)openSetup('adventure');
    else if($('play-dialog').open)updateSetup();
  }

  for(const button of document.querySelectorAll('[data-close]')) {
    button.addEventListener('click',()=>$(button.dataset.close).close());
  }
  for(const dialog of document.querySelectorAll('dialog')){
    dialog.addEventListener('click',event=>{
      if(event.target!==dialog || dialog===powerDialog)return;
      const {left,right,top,bottom}=dialog.getBoundingClientRect();
      if(event.clientX<left || event.clientX>right || event.clientY<top || event.clientY>bottom)dialog.close();
    });
    dialog.addEventListener('close',()=>{
      if(document.querySelector('dialog[open]'))return;
      if(resumeAfterPanels){
        resumeAfterPanels=false;
        if(phase==='paused' && !document.hidden)resume();
      }
      if(phase==='playing')$('board').focus({preventScroll:true});
    });
  }
  function showEmote({seat,id}) {
    if(!Object.hasOwn(emoticons,id) || !playerAtSeat(seat))return;
    emotes.set(seat,{id,until:performance.now()+2300});
    announce(names[seat]+'：'+emoticons[id]);
    if(phase==='paused')paint(game.stats.elapsed);
  }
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
  const focusAfterEmotes=()=>$(phase==='playing'?'board':'emote-toggle').focus({preventScroll:true});
  $('emote-toggle').addEventListener('click',()=>{
    const menu=$('emote-menu');menu.hidden=!menu.hidden;
    $('emote-toggle').setAttribute('aria-expanded',String(!menu.hidden));
    if(!menu.hidden)menu.firstChild.focus({preventScroll:true});
    else focusAfterEmotes();
  });
  document.addEventListener('click',event=>{if(!event.target.closest('.emote-tool'))closeEmotes();});
  for(const [id,label] of Object.entries(emoticons)) {
    const button=document.createElement('button');button.type='button';button.dataset.emote=id;
    const symbol=document.createElement('canvas');symbol.setAttribute('aria-hidden','true');
    icon(symbol,id);button.append(symbol,document.createTextNode(label));
    button.addEventListener('click',()=>{
      closeEmotes();focusAfterEmotes();
      if(performance.now()-lastEmoteAt<1200)return;
      lastEmoteAt=performance.now();
      showEmote({seat:0,id});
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
  for(const id of ['map-open','play-map-open']) $(id).addEventListener('click',event=>{
    if(phase!=='ready')return;
    const dialog=$('map-dialog');
    const showBoss=id==='map-open' || setupMode==='adventure';
    dialog.querySelector('[data-map="leviathan"]').hidden=!showBoss;
    const fieldCount=Object.keys(maps).length-1;
    $('map-count').textContent=fieldCount+' 张地图'+(showBoss?' · 1 场首领战':'');
    // Keep setup underneath so closing the chooser restores the caller.
    event.currentTarget.focus({preventScroll:true});
    dialog.showModal();
    dialog.querySelector('.map-tile[aria-pressed="true"]:enabled')?.focus();
  });
  const setup=$('play-setup');
  const chosenHumans=()=>canShareKeyboard()?Number(setup.elements['play-humans'].value):1;
  function updateSetup() {
    const keyboard=canShareKeyboard();
    if(!keyboard)setup.elements['play-humans'].value='1';
    $('play-human-options').hidden=!keyboard;
    $('duo-bindings').hidden=!keyboard;
    const count=chosenHumans();
    const botChoice=$('play-bots');
    for(const option of botChoice.options)option.disabled=Number(option.value)>4-count;
    if(Number(botChoice.value)>4-count)botChoice.value=String(4-count);
    $('play-bot-options').hidden=setupMode!=='battle';
    const boss=setupMode==='adventure' && map==='leviathan';
    $('play-map-label').textContent=setupMode==='adventure'?'冒险起点':'地图';
    $('play-start').textContent=boss?'挑战深潮龙王':'开始游戏';
    const computerCount=Number(botChoice.value);
    let hint;
    if(boss)hint='每人带三颗心和三种水泡能力，直接进入最终决战。';
    else if(setupMode==='adventure'){
      const guardian=map==='reef'?'花盆寄居蟹':BubbleAdventure.bosses[map+'Boss'].name;
      hint='每人三颗心。清完小怪后挑战'+guardian+'。首领战中每 8 秒会有小怪增援，击败首领即可过关。';
    }
    else if(setupMode==='teams')hint=count===2?'你们两人一队，对阵两名电脑。':'你和一名电脑组队，对阵另外两名电脑。';
    else if(count===1 && !computerCount)hint='独自练习，熟悉水泡和道具，没有时间限制。';
    else if(!computerCount)hint='两人各自为战，最后存活的玩家获胜。';
    else hint=count+' 名玩家和 '+computerCount+' 名电脑各自为战。';
    $('play-hint').textContent=hint;
    $('play-keys').textContent=count===2?duoKeyHint():keyboard?'方向键或 WASD 移动 · 空格放泡':'十字键移动 · 右手放泡';
  }
  setup.addEventListener('change',updateSetup);
  desktopPointer.addEventListener('change',updateSetup);
  function openSetup(value) {
    const button=document.querySelector('[data-play-mode="'+value+'"]');
    setupMode=value;
    if(value!=='adventure' && map==='leviathan')previewMap(lastField);
    $('play-title').textContent=button.textContent;
    updateSetup();
    button.focus({preventScroll:true});
    openPanel('play-dialog');
  }
  for(const button of document.querySelectorAll('[data-play-mode]')){
    button.addEventListener('click',()=>openSetup(button.dataset.playMode));
  }
  setup.addEventListener('submit',event=>{
    event.preventDefault();
    if(phase!=='ready')return;
    humans=chosenHumans();
    mode=setupMode;
    bots=mode==='adventure'?0:mode==='teams'?4-humans:Number($('play-bots').value);
    startGame();
  });
  $('field-pause').addEventListener('click',pause);
  $('practice-restart').addEventListener('click',()=>{if(phase==='paused')startGame();});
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
    if(!$('emote-menu').hidden && e.code==='Escape'){e.preventDefault();closeEmotes();focusAfterEmotes();return;}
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
  });
  window.addEventListener('keyup',e=>pressed.delete(e.code));
  window.addEventListener('blur',()=>{stopCapture();clearInput();if(phase==='playing')pause();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){clearInput();if(phase==='playing')pause();}syncMusic();});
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
    releaseNudge=setTimeout(()=>pressed.delete('direction-nudge'),150);
  });
  function releaseDrop(){
    dropPointer=null;
    touchDrop.classList.remove('held');
  }
  function tapDrop(){
    if(phase!=='playing')return;
    drops.add(0);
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
  updateSetup();newGame();changePhase('ready');
  $('lobby').inert=false;
  loading.hidden=true;
  try { localStorage.setItem('bubble-arcade-loaded','1'); } catch {}
  requestAnimationFrame(frame);
})().catch(error => {
  const loading = document.getElementById('loading-art');
  if (!loading.hidden) loading.dispatchEvent(new CustomEvent('booterror', {detail:'游戏程序未能启动，请重新载入。'}));
  console.error(error);
});
