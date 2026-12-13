/* Render seat identities, score and available items from the current local round. */
'use strict';
window.createBubbleHud = function({maps, teamNames, names, playerLabel, powerGuide, announce}) {
  const $ = id => document.getElementById(id);
  const icon = HudArt.icon;
  let game, inspectedSeat, lastSecond, previous, itemGuide;
  const battleItems = {
    capacity: ['水泡 +1', '多放一个水泡，最多可同时放置 5 个。'],
    power: ['炸弹', '拾取后，水柱向四个方向各延伸 1 格，最远 8 格。'],
    speed: ['跑鞋', '提高本局的基础移动速度。'],
    shield: ['盾牌', '保护 6 秒，抵挡水柱和冒险中的怪物。'],
    needle: ['自救针', '受困时按放泡键，消耗一枚自救针脱身。'],
  };
  const adventureItems = {
    ...battleItems,
    needle: ['红心', '拾取后立即回复一颗心，最多三颗。满血时也会消耗，不可储存。'],
  };
  const bossTells={stalk:'引它撞墙',warn:'避开爪印',charge:'冲锋中',stunned:'击中软腹'};
  const tideTells={cross:'避开十字水柱',ring:'躲开环潮',undertow:'留意脚下落潮'};
  const skillTells={pincer:'横钳 · 上下避开',feather:'落羽 · 离开标记',slime:'黏液 · 绕开减速区'};

  function reset(round) {
    game=round;
    const guide=game.adventure ? adventureItems : battleItems;
    if(itemGuide!==guide) {
      itemGuide=guide;
      buildItemPanels();
    }
    previous=[];
    lastSecond=inspectedSeat=null;
    const practice=!game.adventure && game.timeLeft===null;
    document.body.dataset.mode=game.mode;
    document.body.classList.toggle('multi-inventory',game.players.length>=3);
    $('adventure-stage').hidden=!game.adventure;
    $('scoreboard').classList.toggle('practice',practice);
    $('scoreboard').setAttribute('aria-label',game.adventure?'冒险进度':practice?'单人练习已用时间':'本局击败数和剩余时间');
    $('roster').replaceChildren();
    $('field-inventory').replaceChildren(...game.players.map(createPickupRow));
    $('pickup-notice').textContent='';
  }

  function inspect(id) {
    inspectedSeat=id;
    updateRoster(false);
    updatePocket();
  }

  function updateRoster(playing) {
    const selected=inspectedSeat??0;
    const roster=$('roster');
    let changed=false;
    const notices=[];
    for(const [position,p] of game.players.entries()) {
      const was=previous[position];
      const free=BubbleGame.availableBubbles(game,p);
      const trapped=!!p.trapped, shield=p.shield>0, active=p.id===selected;
      if(was && was.alive===p.alive && was.trapped===trapped && was.shield===shield &&
        was.active===active && was.items===p.items && was.hp===p.hp && was.kos===p.kos &&
        was.free===free && was.needles===p.needles && was.power===p.power && was.speed===p.speed)continue;
      changed=true;
      // Pickup events are announced once. They never supply the inventory counters.
      if(playing && !p.bot && was && was.items!==p.items) {
        for(const type of BubbleGame.itemTypes) {
          if(p.pickups[type]>was.pickups[type])notices.push(playerLabel(p.id)+' 拾取'+itemGuide[type][0]);
        }
      }
      previous[position]={alive:p.alive,trapped,shield,active,items:p.items,hp:p.hp,kos:p.kos,
        free,needles:p.needles,power:p.power,speed:p.speed,pickups:{...p.pickups}};
      const status=!p.alive?(game.adventure?'倒下':'出局'):p.trapped?'受困':p.shield>0?'护盾':'';
      const teamLabel=game.mode==='teams' ? teamNames[p.team] : '';
      let el=roster.children[position];
      if(!el) {
        el=document.createElement('button');el.type='button';el.dataset.seat=p.id;
        const av=document.createElement('canvas');av.width=96;av.height=96;av.className='avatar';av.setAttribute('aria-hidden','true');
        const text=document.createElement('span'), seat=document.createElement('b'), name=document.createElement('small'), count=document.createElement('span');
        seat.textContent='P'+(p.id+1);
        name.textContent=names[p.id];
        count.className='picked';
        el.setAttribute('aria-controls','bag-dialog');text.append(seat,name);
        const rack=document.createElement('span');
        rack.className='rack';
        rack.setAttribute('aria-hidden','true');
        rack.append(...Object.keys(itemGuide).map(type=>pickupSlot(type,false)));
        el.append(av,text,count,rack);
        roster.append(el);
        BubbleArt.drawPortrait(av,p.id,{face:true});
      }
      el.dataset.bot=String(p.bot);
      el.className='player'+(!p.alive?' dead':p.trapped?' trapped':'');
      el.setAttribute('aria-pressed',String(p.id===selected));
      const detail=el.querySelector('.picked');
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
        if(playing && detail.dataset.hp!==undefined && Number(detail.dataset.hp)!==p.hp) {
          announce(names[p.id]+'剩余 '+p.hp+' 颗心');
        }
        detail.dataset.hp=p.hp;
        detail.setAttribute('aria-hidden','true');
      } else {
        detail.className='picked';
        delete detail.dataset.hp;
        delete detail.dataset.status;
        detail.removeAttribute('aria-hidden');
        detail.textContent=[teamLabel,status || (p.bot?'电脑':'')].filter(Boolean).join('·') || '玩家';
      }
      const identity=[playerLabel(p.id)];
      if(teamLabel)identity.push(teamLabel);
      if(game.adventure)identity.push('生命 '+p.hp+' / '+p.maxHp);
      if(p.bot)identity.push('电脑');
      if(status)identity.push(status);
      const row=$('field-inventory').children[position];
      const inventory=availableItems(p,free);
      const summary=renderSlots(el.querySelector('.rack'),inventory);
      renderSlots(row,inventory);
      el.title=identity.concat(summary,'查看道具口袋').join(' · ');
      el.setAttribute('aria-label',el.title);
      row.setAttribute('aria-label',el.title);
    }
    if(notices.length)$('pickup-notice').textContent=notices.join('。');
    return changed;
  }

  function itemImage(type) {
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=24;canvas.setAttribute('aria-hidden','true');
    BubbleArt.drawItemIcon(canvas,type,game.mode);
    return canvas;
  }

  function pickupSlot(type, showName) {
    const slot=document.createElement('span');
    slot.className='pickup-slot';slot.dataset.item=type;
    slot.append(itemImage(type));
    if(showName){
      const text=document.createElement('span');
      text.className='pickup-name';text.textContent=itemGuide[type][0];
      slot.append(text);
    }
    slot.append(document.createElement('b'));
    return slot;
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
    row.append(...Object.keys(itemGuide).map(type=>pickupSlot(type,true)));
    return row;
  }

  // Numbers are spendable uses. Passive and timed effects only have an active state.
  function availableItems(p,free) {
    return {
      capacity:free,
      power:p.alive && p.power>BubbleGame.BASE_POWER,
      speed:p.alive && p.speed>BubbleGame.BASE_SPEED,
      shield:p.alive && p.shield>0,
      needle:p.alive && !game.adventure ? p.needles : 0,
    };
  }

  function renderSlots(container,inventory) {
    const summary=[];
    for(const slot of container.querySelectorAll('[data-item]')) {
      const type=slot.dataset.item, name=itemGuide[type][0], value=inventory[type];
      const counted=typeof value==='number';
      const label=type==='capacity' ? '还可放 '+value+' 个水泡' :
        type==='needle' ? (game.adventure?'红心拾取即用，不留存':'自救针可用 '+value+' 次') :
        name+(value?'生效中':'未生效');
      if(counted || value)summary.push(label);
      if(slot.title===label)continue;
      slot.title=label;
      slot.dataset.owned=String(!!value);
      if(counted)slot.dataset.count=String(value);
      slot.lastElementChild.textContent=counted ? String(value) : value?'✓':'–';
    }
    return summary.join('，');
  }

  function updatePocket() {
    const p=game.players.find(player=>player.id===inspectedSeat) || game.players[0];
    const free=BubbleGame.availableBubbles(game,p);
    $('inventory-label').textContent=playerLabel(p.id)+(p.bot?' · 电脑':' · 玩家');
    renderSlots($('inventory'),availableItems(p,free));
    const level=1+Math.round((p.speed-BubbleGame.BASE_SPEED)/BubbleGame.SPEED_STEP);
    $('abilities').textContent='水泡容量 '+p.capacity+' · 射程 '+p.power+' 格 · 速度 Lv.'+level;
    const active=[];
    if(p.alive && p.shield>0)active.push('护盾剩余 '+Math.ceil(p.shield)+' 秒');
    for(const power of p.powers || [])active.push(powerGuide[power][0]);
    if(game.adventure)active.push('红心即捡即用，满血时也会消耗');
    $('effect-state').hidden=!active.length;$('effect-state').textContent=active.join(' · ');
  }

  function updateScores() {
    const adventure=game.adventure;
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
    if(game.timeLeft===null)return;
    const teamPlay=game.mode==='teams', own=game.players[0];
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

  function refresh(playing) {
    const practice=game.timeLeft===null;
    const seconds=practice?Math.floor(game.stats.elapsed):Math.max(0,Math.ceil(game.timeLeft));
    if(seconds!==lastSecond){
      lastSecond=seconds;
      const time=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
      $('clock').textContent=time;
      $('clock').parentElement.classList.toggle('urgent',!practice && seconds<=15);
    }
    if(updateRoster(playing) || game.adventure)updateScores();
    const p=game.players[0];
    const dropLabel=$('touch-drop').lastElementChild;
    const action=p.trapped && p.needles?'用自救针':'放水泡';
    if(dropLabel.textContent!==action){
      dropLabel.textContent=action;
      $('touch-drop').classList.toggle('use-needle',action==='用自救针');
    }
  }

  function buildItemPanels() {
    $('inventory').replaceChildren();
    $('guide-items').replaceChildren();
    for(const [type,[name,detail]] of Object.entries(itemGuide)) {
      const item=document.createElement('div');item.className='inventory-item';item.dataset.item=type;item.title=detail;
      const label=document.createElement('span');label.textContent=name;
      item.append(itemImage(type),label,document.createElement('b'));$('inventory').append(item);
      const entry=document.createElement('div'), title=document.createElement('b');
      entry.className='guide-item';entry.dataset.item=type;title.textContent=name;
      entry.append(itemImage(type),title,document.createTextNode(detail));$('guide-items').append(entry);
    }
  }
  return {reset,refresh,inspect};
};
