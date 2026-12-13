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
  const emoticons = {wave:'你好', heart:'比心', cheer:'加油', gg:'好局'};
  const powerGuide = {
    lure:['诱饵泡','叶子会吸引附近的小怪，让它们追着水泡走。'],
    echo:['回声泡','水柱退去后留下半透明水花，半秒后在原处再冲一次。'],
    roll:['滚滚泡','离开放泡格，再迎着自己的水泡走，把它踢向前方。'],
  };
  const emotes = new Map();
  let volume = 65, reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let lastEmoteAt = -Infinity;
  const {duoKeys, teamKeys, dropKeyLabel, clearInput, playerInput} = BubbleInput;
  let sharedActions = [{code:'KeyF', label:'F'}, {code:'KeyM', label:'M'}];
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
  let phase = 'ready';
  const lobbyConfig = map => ({map, mode:map==='leviathan'?'adventure':'battle', humans:1, bots:map==='leviathan'?0:3});
  let config = lobbyConfig('sakura');
  let setupMode = 'battle';
  let lastField = config.map;
  let spectating = false;
  let game;
  const desktopPointer = matchMedia('(hover: hover) and (pointer: fine)');
  const mobileBrowser = /Android|iPad|iPhone|iPod|Mobile/i.test(navigator.userAgent) ||
    (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1);
  const canShareKeyboard = () => desktopPointer.matches && !mobileBrowser;
  const sharedKeyboard = () => phase !== 'ready' && config.humans === 2;
  const playerAtSeat = id => game.players.find(player => player.id === id);
  let audio, music;
  let soundEnabled = true;
  let resumeAfterPanels = false;
  let lastTime = 0, lastPaint = 0;
  const effects = {
    pop: [[560,.045],[970,.08]], pick: [[540,.045],[720,.055]],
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
    const playing = phase === 'playing' && !assetDialog.open && !game?.countdown && !game?.adventure?.draft && !document.hidden &&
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
      oscillator.type = event === 'burst' ? 'triangle' : ['pop','pick'].includes(event) ? 'sine' : 'square';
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
  const assetDialog = $('asset-dialog');
  let pendingLoad;
  function cancelLoad() {
    pendingLoad=null;
    assetDialog.close();
    if(phase!=='ready')returnLobby();
    else scheduleFrame();
  }
  assetDialog.addEventListener('cancel',event=>{event.preventDefault();cancelLoad();});
  $('asset-cancel').addEventListener('click',cancelLoad);
  $('asset-retry').addEventListener('click',()=>pendingLoad?.());

  function withAssets(map,mode,ready) {
    if(BubbleAssets.has(map,mode)){ready();return;}
    clearInput();
    $('asset-cancel').textContent=phase==='playing'?'返回大厅':'取消';
    const load=async()=>{
      $('asset-status').textContent='正在载入'+maps[map][0]+'…';
      $('asset-retry').hidden=true;
      if(!assetDialog.open)assetDialog.showModal();
      syncMusic();
      try {
        await BubbleAssets.ensure(map,mode);
      } catch {
        if(pendingLoad!==load)return;
        $('asset-status').textContent=maps[map][0]+'的素材未能载入。';
        $('asset-retry').hidden=false;
        $('asset-retry').focus();
        return;
      }
      // A cancelled selection must never replace a newer round.
      if(pendingLoad!==load)return;
      pendingLoad=null;
      assetDialog.close();
      lastTime=0;
      ready();
      scheduleFrame();
    };
    pendingLoad=load;
    load();
  }

  function nextStage() {
    const run=game.adventure;
    if(!run?.route || run.final)return null;
    return run.wave===run.totalWaves?'leviathan':run.route[run.wave];
  }
  function prefetchStage() {
    const next=nextStage();
    // An unavailable future map must not interrupt this fight. Retry at the transition.
    if(next)BubbleAssets.ensure(next,'adventure').catch(()=>{});
  }

  function mapThumbnail() {
    const {map}=config;
    BubbleArt.drawMapThumb($('map-thumb'), map);
    BubbleArt.drawMapThumb($('map-open-thumb'), map);
    $('map-name').textContent = maps[map][0];
    $('lobby-map-name').textContent=maps[map][0];
    $('map-en').textContent = maps[map][1];
    $('arena-title').textContent=maps[map][0];
    document.querySelectorAll('.map-tile').forEach(button =>
      button.setAttribute('aria-pressed', String(button.dataset.map===map)));
  }

  function buildGallery() {
    for(const key of [...BubbleAdventure.mapIds,'leviathan']) {
      const [name]=maps[key];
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
      button.addEventListener('click',()=>selectMap(key));
    }
  }
  let galleryReady=false;
  async function drawGallery() {
    if(galleryReady)return;
    const tiles=[...$('map-gallery').children];
    if(window.BubbleEmbeddedArt){
      for(const tile of tiles)BubbleArt.drawMapThumb(tile.firstElementChild,tile.dataset.map);
      galleryReady=true;
      return;
    }
    const previews=BubbleAssets.sheet('map-previews');
    try {
      await previews.load();
    } catch {
      // Map names remain actionable, and reopening the chooser retries the previews.
      $('map-count').textContent='预览暂不可用，仍可选图';
      return;
    }
    for(const [i,tile] of tiles.entries()){
      const art=tile.firstElementChild, {width:w,height:h}=art;
      art.getContext('2d').drawImage(previews.image,(i%2)*w,Math.floor(i/2)*h,w,h,0,0,w,h);
    }
    galleryReady=true;
  }

  function newGame() {
    const {map,mode,humans,bots}=config;
    const seats = Array.from({length:humans}, (_, i) => i);
    const botSeats = Array.from({length:bots}, (_, i) => humans + i);
    game = BubbleGame.createGame({mode, map, seats, botSeats, sound:playSound});
    hud.reset(game);
    spectating=false;
    $('spectate').hidden=true;
    emotes.clear();
    mapThumbnail();refreshHud();
  }

  const hud = createBubbleHud({maps, teamNames, names, playerLabel, powerGuide, announce});
  const launch=createLaunch({names,chooseMap:selectMap,ready:()=>phase==='ready',playSound,unlockAudio});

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
    updateRoundIntro();
    hud.refresh(phase==='playing');
    if(phase==='playing' && !spectating && !game.adventure && !game.result && config.bots &&
      $('spectate').hidden && !game.players.some(p=>!p.bot && p.alive)) {
      $('spectate').hidden=false;
      announce('玩家已出局，可以再来一局或继续观战。');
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
    const modal=phase==='paused'||phase==='ended';
    $('lobby').inert=modal;
    $('board-overlay').hidden=!modal;
    if(modal)$('spectate').hidden=true;
    const resumeLabel='继续'+activity, restartLabel=adventure?'再次冒险':practice?'再练一次':'再来一局';
    $('field-pause').title='暂停'+activity;
    $('field-pause').setAttribute('aria-label',$('field-pause').title);
    $('practice-restart').hidden=phase!=='paused';
    $('practice-restart').textContent='重新开始'+activity;
    if(modal) {
      const outcome=game.result?.outcome, own=game.players[0];
      let title, summary;
      if(phase==='paused') {
        title=activity+'暂停';
        summary=canShareKeyboard()?'按 Esc 或点下方按钮继续。':'点下方按钮继续。';
      } else if(adventure) {
        title=outcome==='win'?'冒险通关！':'冒险结束';
        const stage=adventure.final?'最终决战':'第 '+adventure.wave+' 关 · '+maps[game.map][0];
        const kills=game.players.reduce((total,player)=>total+player.kos,0);
        summary=stage+' · 共击退 '+kills+' 只怪物';
      } else if(practice) {
        title='练习结束';
        summary='用时 '+Math.ceil(game.stats.elapsed)+' 秒 · 破坏 '+own.crates+' 个障碍';
      } else {
        const winner=game.result.winner;
        const victor=game.players.find(player=>player.team===winner);
        if(winner===null)title='平局！';
        else if(game.mode==='teams')title=teamNames[winner]+'获胜！';
        else title=playerLabel(victor.id)+' 获胜！';
        summary=game.players.map(p=>{
          const score=document.createElement('span');
          score.textContent=playerLabel(p.id)+' 击败 '+p.kos+' 人';
          return score;
        });
      }
      $('overlay-title').textContent=title;
      $('overlay-text').classList.toggle('scores',Array.isArray(summary));
      $('overlay-text').replaceChildren(...(Array.isArray(summary)?summary:[summary]));
      $('overlay-primary').textContent=phase==='paused'?resumeLabel:restartLabel;
      icon($('overlay-icon'),phase==='paused'?'pause':outcome==='win'?'cup':'logo');
      announce($('overlay-title').textContent);
    }
    scheduleFrame();
  }

  function startGame() {
    unlockAudio();
    newGame();changePhase('playing');paint(0);lastTime=lastPaint=0;
    prefetchStage();
    const activity=game.adventure?.direct?'深潮龙王挑战':game.adventure?'冒险':game.timeLeft===null?'练习':'对战';
    const players=sharedKeyboard()?playerLabel(0)+' 和 '+playerLabel(1):playerLabel(0);
    playSound('start');announce(activity+'开始。本局玩家是 '+players+'。');
    $('board').focus({preventScroll:true});
    if(window.innerWidth<=740)$('arena').scrollIntoView({block:'start'});
    if(document.hidden)pause();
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
    config=lobbyConfig(config.map);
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
      prefetchStage();
      scheduleFrame();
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
    if(event.repeat && (event.key==='Enter' || event.code==='Space')){event.preventDefault();return;}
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

  let framePending=false;
  function scheduleFrame() {
    if(framePending || powerDialog.open || assetDialog.open)return;
    if(phase!=='playing')return;
    framePending=true;
    window.requestAnimationFrame(frame);
  }

  function frame(stamp) {
    framePending=false;
    // The local simulation subdivides elapsed time. Keep the clock and fuses
    // on time at low frame rates, while bounding catch-up after a device stalls.
    const dt=lastTime ? Math.min(1,(stamp-lastTime)/1000) : 1/60;
    lastTime=stamp;
    if(phase==='playing' && !powerDialog.open && !assetDialog.open) {
      const run=game.adventure, wave=run?.wave;
      const next=run?.clear || run?.draft ? nextStage() : null;
      if(next && !BubbleAssets.has(next,'adventure')){
        withAssets(next,'adventure',syncMusic);
        return;
      }
      if(!run?.draft)game.update(dt,[playerInput(0),playerInput(1)]);
      if(run && run.wave!==wave)prefetchStage();
      refreshHud();
      if(game.result){
        changePhase('ended');paint(game.stats.elapsed);
        $('overlay-primary').focus({preventScroll:true});
      }
      else if(game.adventure?.draft && !powerDialog.open)showDraft();
    }
    const paintInterval=1000/60;
    const intervals=Math.floor((stamp-lastPaint+.5)/paintInterval);
    if (!powerDialog.open && !assetDialog.open && phase==='playing' && intervals>0) {
      // Carry the remainder so a 75/90/144 Hz display still draws 60 frames a second.
      lastPaint+=intervals*paintInterval;
      paint(game.stats.elapsed);
    }
    scheduleFrame();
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
    if(key===config.map)return;
    config=lobbyConfig(key);
    if(key!=='leviathan')lastField=key;
    newGame();
  }

  function selectMap(key) {
    withAssets(key,lobbyConfig(key).mode,()=>{
      $('map-dialog').close();
      previewMap(key);
      announce('已选择'+maps[key][0]);
      if(key==='leviathan' && !$('play-dialog').open)openSetup('adventure');
      else if($('play-dialog').open)updateSetup();
    });
  }

  for(const button of document.querySelectorAll('[data-close]')) {
    button.addEventListener('click',()=>$(button.dataset.close).close());
  }
  for(const dialog of document.querySelectorAll('dialog')){
    dialog.addEventListener('click',event=>{
      if(event.target!==dialog || dialog===powerDialog || dialog===assetDialog)return;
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
    announce(names[seat]+'：'+emoticons[id]);
    if(phase==='ready'){
      launch.toss(innerWidth*.73,innerHeight*.46,id);
      return;
    }
    emotes.set(seat,{id,until:performance.now()+2300});
    const entry=emotes.get(seat);
    setTimeout(()=>{
      if(emotes.get(seat)!==entry)return;
      emotes.delete(seat);
      if(phase==='paused')paint(game.stats.elapsed);
    },2300);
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
  document.body.classList.toggle('still',reducedMotion);
  $('reduce-motion').addEventListener('change',()=>{
    reducedMotion=$('reduce-motion').checked;remember('reduce-motion',reducedMotion);
    document.body.classList.toggle('still',reducedMotion);
    if(phase!=='ready')paint(game.stats.elapsed);
    scheduleFrame();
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
    hud.inspect(Number(player.dataset.seat));
    openPanel('bag-dialog');
  }
  $('roster').addEventListener('click',inspectPickups);
  $('field-inventory').addEventListener('click',inspectPickups);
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
    const fieldCount=BubbleAdventure.mapIds.length;
    $('map-count').textContent=fieldCount+' 张地图'+(showBoss?' · 1 场首领战':'');
    // Keep setup underneath so closing the chooser restores the caller.
    event.currentTarget.focus({preventScroll:true});
    dialog.showModal();
    drawGallery();
    dialog.querySelector('.map-tile[aria-pressed="true"]:enabled')?.focus();
  });
  const setup=$('play-setup');
  const chosenHumans=()=>canShareKeyboard()?Number(setup.elements['play-humans'].value):1;
  function updateSetup() {
    const {map}=config;
    const keyboard=canShareKeyboard();
    if(!keyboard)setup.elements['play-humans'].value='1';
    $('play-human-options').hidden=!keyboard;
    $('duo-bindings').hidden=!keyboard;
    const count=chosenHumans();
    const botChoice=$('play-bots');
    botChoice.options[0].textContent=count===1?'单人练习':'不添加';
    for(const option of botChoice.options)option.disabled=Number(option.value)>4-count;
    if(Number(botChoice.value)>4-count)botChoice.value=String(4-count);
    $('play-bot-options').hidden=setupMode!=='battle';
    const boss=setupMode==='adventure' && map==='leviathan';
    $('play-map-label').textContent=setupMode==='adventure'?'冒险起点':'地图';
    $('play-start').textContent=boss?'挑战深潮龙王':'开始游戏';
    const computerCount=Number(botChoice.value);
    launch.lineup(setupMode,count,computerCount);
    let hint;
    if(boss)hint='每人带三颗心和三种水泡能力，直接进入最终决战。';
    else if(setupMode==='adventure'){
      const kind=BubbleAdventure.bossKind(map);
      const guardian=kind==='hermit'?'花盆寄居蟹':BubbleAdventure.bosses[kind].name;
      hint='每人三颗心。清完小怪后挑战'+guardian+'，首领战中每 8 秒有小怪增援。';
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
    if(value!=='adventure' && config.map==='leviathan')previewMap(lastField);
    $('play-title').textContent=button.textContent;
    updateSetup();
    button.focus({preventScroll:true});
    openPanel('play-dialog');
    $('play-start').focus({preventScroll:true});
    unlockAudio();playSound('pick');
  }
  for(const button of document.querySelectorAll('[data-play-mode]')){
    button.addEventListener('click',()=>openSetup(button.dataset.playMode));
  }
  setup.addEventListener('submit',event=>{
    event.preventDefault();
    if(phase!=='ready')return;
    const humans=chosenHumans(), mode=setupMode, map=config.map;
    const bots=mode==='adventure'?0:mode==='teams'?4-humans:Number($('play-bots').value);
    unlockAudio();
    withAssets(map,mode,()=>{
      config={map,mode,humans,bots};
      startGame();
    });
  });
  $('spectate-restart').addEventListener('click',startGame);
  $('spectate-watch').addEventListener('click',()=>{
    spectating=true;
    $('spectate').hidden=true;
    $('board').focus({preventScroll:true});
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
    if(e.repeat && (e.key==='Enter' || e.code==='Space') && e.target.closest?.('button')){
      e.preventDefault();return;
    }
    if(e.code==='Tab' && !$('board-overlay').hidden && !document.querySelector('dialog[open]')){
      const first=$('overlay-primary'), last=$('back-lobby');
      if(e.target===(e.shiftKey?first:last)){
        e.preventDefault();
        (e.shiftKey?last:first).focus();
      }
      return;
    }
    if(e.defaultPrevented || e.isComposing || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || document.querySelector('dialog[open]'))return;
    if(!$('emote-menu').hidden && e.code==='Escape'){e.preventDefault();closeEmotes();focusAfterEmotes();return;}
    if(phase==='ready' && loading.hidden && $('emote-menu').hidden){launch.key(e);return;}
    if(e.code==='Escape' && (phase==='playing'||phase==='paused')){e.preventDefault();if(!e.repeat){if(phase==='playing')pause();else resume();}return;}
    if(phase!=='playing')return;
    BubbleInput.keydown(e, sharedKeyboard(), sharedActions);
  });
  function loseFocus(){
    stopCapture();clearInput();
    if(phase==='playing')pause();
  }
  window.addEventListener('blur',loseFocus);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)loseFocus();syncMusic();});
  window.addEventListener('resize',()=>{if(phase!=='ready')paint(game.stats.elapsed);});
  for (const event of ['pointerdown','keydown']) document.addEventListener(event,()=>{
    if(phase==='playing' && audio?.state!=='running')unlockAudio();
  }, {capture:true, passive:true});
  BubbleInput.connect(() => phase==='playing' && !document.querySelector('dialog[open]'));
  buildGallery();
  updateSetup();newGame();changePhase('ready');
  loading.hidden=true;
  try { localStorage.setItem('bubble-arcade-loaded','1'); } catch {}
})().catch(error => {
  const loading = document.getElementById('loading-art');
  if (!loading.hidden) loading.dispatchEvent(new CustomEvent('booterror', {detail:'游戏程序未能启动，请重新载入。'}));
  console.error(error);
});
