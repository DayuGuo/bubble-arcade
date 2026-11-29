(() => {
  'use strict';
  const storageKey = 'bubble-arcade-room-v1';
  const listeners = new Map();
  let session = null, state = null, status = 'closed';
  let controller = null, run = 0, epoch = 0, seq = 0, inputCycle = 0;
  let movement = {dx:0, dy:0}, lastSent = {dx:0, dy:0}, pendingDrops = 0;
  let inputInFlight = 0, dropTotal = 0, lastSentAt = 0, inputTimer = null;

  const P = window.BubblePeer;
  let link = null, linkNumber = -1, linkOpen = false;
  let direct = null, serverRtt = null, peerRtt = null, lastPong = 0;
  let rttTimer = null, frameTimer = null, transport = {kind:'server',rttMs:null};
  const loopback = host => ['localhost','127.0.0.1','[::1]','0.0.0.0'].includes(host);
  function privateHost(host) {
    if (/(?:^|\.)local\.?$/i.test(host) || /^\[(?:f[cd]|fe[89ab])/i.test(host)) return true;
    if (!/^\d+\.\d+\.\d+\.\d+$/.test(host)) return false;
    const [a,b] = host.split('.').map(Number);
    return a===10 || (a===192 && b===168) || (a===172 && b>=16 && b<=31) || (a===169 && b===254);
  }
  function emitTransport() {
    const usingPeer = !!(direct && linkOpen && !direct.stopping);
    const kind = usingPeer ? 'direct' : loopback(location.hostname) ? 'local-server' :
      privateHost(location.hostname) ? 'lan-server' : 'server';
    const rttMs = usingPeer ? peerRtt : serverRtt;
    if (kind!==transport.kind || rttMs!==transport.rttMs) {
      transport={kind,rttMs}; notify('transport',transport);
    }
  }
  function closeLink() {
    const old=link;
    link=null; linkOpen=false; linkNumber=-1; peerRtt=null;
    old?.close();
  }
  async function measure() {
    if (!session || status!=='connected') return;
    const now=performance.now();
    if (linkOpen) {
      if (now-lastPong>4200) link.close();
      else link.send({type:'ping',at:now});
    }
    if (direct && !direct.stopping) return;
    const target=session;
    try {
      await command('ping');
      if (session===target) {serverRtt=Math.round(performance.now()-now);emitTransport();}
    } catch { /* Stream reconnect handles reachability. */ }
  }
  function ensureLink(next) {
    if (!P || !window.RTCPeerConnection || !next.players.every(s=>s.connected) || status!=='connected') {
      if (link) closeLink();
      return;
    }
    if (linkNumber===next.link) return;
    closeLink();
    linkNumber=next.link;
    const generation=linkNumber;
    const current=session;
    const valid=()=>session===current && linkNumber===generation;
    try {
      link=P.connect({
        seat:session.seat,
        signal:description=>valid() && command('signal',{link:generation,description}),
        opened:()=>{
          if (!valid()) return;
          linkOpen=true; lastPong=performance.now();
          link.send({type:'ping',at:lastPong});
          void command('ready',{link:generation,ready:current.seat!==0 || !document.hidden}).catch(()=>{});
        },
        closed:()=>{
          if (!valid()) return;
          linkOpen=false; peerRtt=null;
          void command('ready',{link:generation,ready:false}).catch(()=>{});
          if (direct) stopDirect(true);
          emitTransport();
        },
        received:msg=>{if(valid()) receivePeer(msg);},
      });
    } catch { /* Browsers can disable WebRTC; the server remains available. */ }
  }
  function receivePeer(msg) {
    if (!msg || typeof msg!=='object') return;
    if (msg.type==='ping') { link.send({type:'pong',at:msg.at}); return; }
    if (msg.type==='pong') {
      const now=performance.now(), delta=now-msg.at;
      if (Number.isFinite(delta) && delta>=0 && delta<10000) {
        lastPong=now; peerRtt=Math.round(delta); emitTransport();
      }
      return;
    }
    if (!direct || direct.stopping || msg.round!==direct.round || msg.turn!==direct.turn) return;
    if (session.seat===0 && msg.type==='input') {
      if (!Number.isInteger(msg.value) || msg.value<0 || msg.value>=18 || direct.game.countdown>0) return;
      direct.remoteInput=msg.value%9;
      if (msg.value>=9) direct.remoteDrops=Math.min(3,direct.remoteDrops+1);
      direct.remoteAt=performance.now();
    } else if (session.seat===1 && msg.type==='frame') {
      if (!Number.isSafeInteger(msg.frame) || msg.frame<=direct.frame || !Array.isArray(msg.frames) ||
        msg.frames.length>P.historySize || !msg.game || !Array.isArray(msg.sounds)) return;
      direct.frame=msg.frame; direct.history=msg.frames;
      direct.lastFrameAt=performance.now();
      state={...state,frame:msg.frame,game:msg.game,sounds:msg.sounds};
      notify('state',state);
    }
  }
  function initDirect(next) {
    direct={
      round:next.round, turn:next.turn, frame:next.frame, ack:next.frame, history:[],
      sounds:[...next.sounds], soundId:next.soundId, stopping:false, sending:false,
      remoteInput:P.neutral, remoteDrops:0, remoteAt:0, lastFrameAt:performance.now(),
      clock:performance.now(), lastBatchAt:0,
    };
    if (session.seat===0) {
      const active=direct;
      active.game=window.BubbleGame.createGame({snapshot:next.game,sound(name,detail) {
        active.sounds.push({id:++active.soundId,name,detail:detail??null});
        if (active.sounds.length>16) active.sounds.shift();
      }});
    }
    emitTransport();
  }
  function stopDirect(askServer) {
    if (!direct) return;
    const d=direct;
    d.stopping=true;
    resetInput();
    if (askServer) {
      // Request the barrier first. Its SSE response asks both seats for their
      // final journal, even when the direct channel itself is already gone.
      void command('fallback',{round:d.round,turn:d.turn}).catch(()=>{});
    } else void sendBatch(d,true);
    emitTransport();
  }
  async function sendBatch(d, final=false) {
    if (direct!==d || (!final && d.sending)) return;
    const end=d.frame, first=end-d.history.length;
    const data={round:d.round,turn:d.turn,first,frames:[...d.history],final};
    if (!final && !d.history.length) return;
    d.sending=true; d.lastBatchAt=performance.now();
    try {
      await command('checkpoint',data);
      d.ack=Math.max(d.ack,end);
    } catch {
      if (!final && direct===d && !d.stopping && d.frame-d.ack>P.hz) stopDirect(true);
    } finally {d.sending=false;}
  }
  function stepDirect() {
    const d=direct;
    if (!d || d.stopping || !state || status!=='connected') return;
    const now=performance.now();
    if (!linkOpen || (!d.game && now-d.lastFrameAt>2000)) {stopDirect(true); return;}
    if (!d.game) return;
    if (d.frame-d.ack>=P.historySize-4) {stopDirect(true); return;}
    // Avoid a burst of catch-up ticks when the host's tab has been suspended.
    const period=1000/P.hz;
    d.clock=Math.max(d.clock,now-3*period);
    let changed=false;
    while (!d.game.result && d.clock+period<=now) {
      const mine=P.encode({...movement,drop:pendingDrops>0});
      if (pendingDrops>0) pendingDrops--;
      const theirs=now-d.remoteAt<750 ? d.remoteInput : P.neutral;
      const frame=mine+18*(theirs+(d.remoteDrops>0?9:0));
      if (d.remoteDrops>0) d.remoteDrops--;
      P.advance(d.game,frame);
      d.clock+=period; d.frame++;
      d.history.push(frame);
      if (d.history.length>P.historySize) d.history.shift();
      changed=true;
    }
    if (changed) {
      const game=P.snapshot(d.game);
      const frame={type:'frame',round:d.round,turn:d.turn,frame:d.frame,frames:d.history,game,sounds:d.sounds};
      link.send(frame);
      state={...state,frame:d.frame,game,sounds:d.sounds};
      notify('state',state);
    }
    if (now-d.lastBatchAt>=450 || (d.game.result && d.ack<d.frame)) void sendBatch(d);
  }

  function notify(name, value) {
    (listeners.get(name) || []).forEach(fn => {
      try { fn(value); } catch (error) { console.error(error); }
    });
  }
  function setStatus(value) {
    if (status === value) return;
    status = value; notify('status', value);
  }
  function resetInput() {
    inputCycle++;
    movement = {dx:0,dy:0}; lastSent = {dx:0,dy:0};
    inputInFlight = 0; dropTotal=0; pendingDrops = 0; lastSentAt = 0;
  }
  function updateState(next) {
    if (!session || session.code !== next.code || (state && state.revision > next.revision)) return;
    if (!state || next.turn !== state.turn) resetInput();
    ensureLink(next);
    if (next.direct && P) {
      if (!direct || direct.round!==next.round || direct.turn!==next.turn) {
        if (!next.handingOff) initDirect(next);
      } else if (next.frame<=direct.frame && state) {
        next={...next,frame:direct.frame,game:state.game,sounds:state.sounds};
      }
      if (next.handingOff && direct) stopDirect(false);
      else if (!linkOpen && direct && !direct.stopping) stopDirect(true);
    } else if (direct) {
      direct=null;
      resetInput(); emitTransport();
    }
    state = next;
    notify('state',state);
  }
  function roomFromUrl() {
    const value = new URLSearchParams(location.search).get('room');
    return value ? value.trim().toUpperCase() : '';
  }
  function ensureHttp() {
    if (!['https:','http:'].includes(location.protocol)) throw new Error('请从联机服务器地址打开游戏。');
  }
  function endpoint(s, action) {
    return '/api/rooms/' + encodeURIComponent(s.code) + '/' + action;
  }
  function loadSaved() {
    try {return JSON.parse(sessionStorage.getItem(storageKey));} catch {return null;}
  }
  function unbind(reason) {
    const previous = session;
    run++;
    direct=null; closeLink();
    clearInterval(frameTimer); frameTimer=null;
    clearInterval(rttTimer); rttTimer=null; serverRtt=null; emitTransport();
    clearInterval(inputTimer); inputTimer=null;
    controller?.abort(); controller=null;
    epoch=0; seq=0; resetInput(); session = null; state = null;
    try {
      if (previous && loadSaved()?.token === previous.token) sessionStorage.removeItem(storageKey);
    } catch { /* Browser storage can be disabled. */ }
    setStatus(reason);
  }
  async function request(url, options = {}) {
    ensureHttp();
    const abort = new AbortController();
    const timer = setTimeout(()=>abort.abort(), 7500);
    const headers = {};
    if (['localhost','127.0.0.1','[::1]','0.0.0.0'].includes(location.hostname))headers['X-Lan-Invite']='1';
    if (options.token) headers.Authorization='Bearer '+options.token;
    if (options.data !== undefined) headers['Content-Type']='application/json';
    try {
      const res = await fetch(url,{method:options.data===undefined?'GET':'POST',headers,
        body:options.data===undefined?undefined:JSON.stringify(options.data),signal:abort.signal,cache:'no-store'});
      let data;
      try {data=await res.json();} catch {throw new Error('当前地址没有运行泡泡大作战联机服务器。');}
      if (!res.ok) {
        const error = new Error(data.error || '联机请求失败。'); error.status=res.status; throw error;
      }
      return data;
    } catch (error) {
      if (error.name==='AbortError' || error instanceof TypeError) {
        throw new Error('暂时连不上联机服务器，请检查网络。');
      }
      throw error;
    } finally {clearTimeout(timer);}
  }
  function invite(payload) {
    const local=loopback(location.hostname);
    const base = local ? (payload.lanOrigin || payload.publicOrigin) :
      (privateHost(location.hostname) ? location.origin : payload.publicOrigin || location.origin);
    if (!base) return '';
    const url = new URL('/',base); url.searchParams.set('room',payload.code); return url.href;
  }
  function bind(payload) {
    if (controller) controller.abort();
    run++;
    session={code:payload.code,seat:payload.seat,token:payload.token,inviteUrl:invite(payload)};
    state=null; epoch=0; seq=0; resetInput();
    try {sessionStorage.setItem(storageKey,JSON.stringify({code:session.code,token:session.token}));} catch {}
    setStatus('reconnecting');
    serverRtt=null; emitTransport();
    if(!frameTimer)frameTimer=setInterval(stepDirect,12);
    if(!rttTimer)rttTimer=setInterval(measure,1500);
    if(!inputTimer)inputTimer=setInterval(()=>void sendInput(),40);
    updateState(payload.state);
    void stream(run);
    return safeSession();
  }
  function safeSession() {
    return session ? {code:session.code,seat:session.seat,inviteUrl:session.inviteUrl} : null;
  }
  function parseEvent(frame, id) {
    if (id !== run || !session) return;
    const lines = frame.split('\n');
    const type = lines.find(l=>l.startsWith('event: '))?.slice(7);
    const raw = lines.find(l=>l.startsWith('data: '));
    if (!type || !raw) return;
    const data=JSON.parse(raw.slice(6));
    if (type==='welcome') {epoch=data.epoch;seq=0;resetInput();setStatus('connected');void measure();}
    else if (type==='signal' && data.link===linkNumber && link) {
      const current=link;
      void current.receive(data.description).catch(()=>current.close());
    }
    else if (type==='emote') notify('emote',data);
    else if (type==='handoff' && data.round===direct?.round) stopDirect(false);
    else if (type==='state') updateState(data);
    else if (type==='closed') {
      const closedByHost = data.why==='host-left' && session.seat===1;
      unbind(data.why==='expired'||closedByHost?'expired':'closed');
    }
  }
  async function stream(id) {
    let retry = 300;
    while (id===run && session) {
      controller=new AbortController();
      const opening=controller;
      const openTimer=setTimeout(()=>opening.abort(),12000);
      try {
        const res=await fetch(endpoint(session,'stream'),{headers:{Authorization:'Bearer '+session.token},
          signal:controller.signal,cache:'no-store'});
        clearTimeout(openTimer);
        if (id!==run) return;
        if (res.status===401 || res.status===404) {unbind('expired');return;}
        if (!res.ok || !res.body) throw new Error('stream');
        const reader=res.body.getReader(), decoder=new TextDecoder();
        let text='';
        const currentController=controller;
        let timer;
        // Idle rooms get a fresh snapshot every five seconds. An absence of
        // bytes for much longer also catches network drops with no TCP close.
        try {
          while (id===run) {
            timer=setTimeout(()=>currentController.abort(),15000);
            const chunk=await reader.read();
            clearTimeout(timer);
            if (chunk.done) break;
            text+=decoder.decode(chunk.value,{stream:true});
            let end;
            while((end=text.indexOf('\n\n'))>=0) {
              parseEvent(text.slice(0,end),id); text=text.slice(end+2);
            }
            if(text.length>256000)throw new Error('stream');
            retry=300;
          }
        } finally {clearTimeout(timer);reader.releaseLock();}
      } catch { /* Re-open the same authenticated seat on a transient disconnect. */ }
      finally {clearTimeout(openTimer);}
      if (id!==run || !session) return;
      controller.abort(); epoch=0; if(direct)direct.stopping=true; closeLink(); resetInput(); setStatus('reconnecting'); emitTransport();
      await new Promise(resolve=>setTimeout(resolve,retry));
      retry=Math.min(4000,retry*2);
    }
  }
  function requireSession() {
    if (!session) throw new Error('请先创建或加入房间。');
    return session;
  }
  async function command(action,data={}) {
    const target=requireSession();
    if(status!=='connected')throw new Error('正在重新连接房间，请稍候。');
    return request(endpoint(target,action),{token:target.token,data});
  }
  async function sendInput() {
    if (inputInFlight>=4 || !epoch || !session || status!=='connected' || state?.phase!=='playing') return;
    const now=performance.now();
    if (!direct && now-lastSentAt<38) return;
    const different=movement.dx!==lastSent.dx || movement.dy!==lastSent.dy;
    if (!different && !pendingDrops && (!(movement.dx||movement.dy)||now-lastSentAt<200)) return;
    if (direct || state.direct) {
      if (!direct || direct.stopping || session.seat===0 || !linkOpen) return;
      const drop=pendingDrops>0;
      if (link.send({type:'input',round:direct.round,turn:direct.turn,value:P.encode({...movement,drop})})) {
        lastSent={...movement}; lastSentAt=now;
        if(drop) pendingDrops--;
      }
      return;
    }
    const target=session, cycle=inputCycle;
    const drop=pendingDrops>0;
    if (drop) {pendingDrops--; dropTotal++;}
    const data={...movement,drop,dropTotal,seq:++seq,epoch,turn:state.turn};
    inputInFlight++;lastSentAt=now;lastSent={...movement};
    try {
      // Direction packets can overtake a slow request. The cumulative drop
      // counter lets the server apply one-shot inputs exactly once.
      for(let attempt=0;attempt<2;attempt++) {
        try {await request(endpoint(target,'input'),{token:target.token,data});break;}
        catch(error){if(attempt||error.status||cycle!==inputCycle)throw error;}
      }
    } catch {
      if(cycle===inputCycle)controller?.abort();
    } finally {
      if(cycle===inputCycle)inputInFlight--;
    }
  }
  function setInput(value={}) {
    if(state?.phase!=='playing' || state.game?.countdown>0 || !epoch)return;
    movement={dx:Math.sign(Number(value.dx)||0),dy:Math.sign(Number(value.dy)||0)};
    if(value.drop)pendingDrops=Math.min(3,pendingDrops+1);
    void sendInput();
  }
  window.addEventListener('blur',()=>setInput({dx:0,dy:0}));
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)setInput({dx:0,dy:0});
    if (session?.seat===0 && linkOpen) {
      void command('ready',{link:linkNumber,ready:!document.hidden}).catch(()=>{});
      if(document.hidden && direct)stopDirect(true);
    }
  });
  window.addEventListener('pagehide',()=>{
    if (!session)return;
    run++;controller?.abort();epoch=0;if(direct)direct.stopping=true;closeLink();resetInput();setStatus('reconnecting');emitTransport();
  });
  window.addEventListener('pageshow',e=>{
    if(e.persisted && session && status!=='connected')void stream(++run);
  });

  window.BubbleNet={
    get session(){return safeSession();},get state(){return state;},get status(){return status;},get transport(){return {...transport};},roomFromUrl,
    on(name,fn){if(!listeners.has(name))listeners.set(name,new Set());listeners.get(name).add(fn);return ()=>listeners.get(name).delete(fn);},
    async create(options={}) {
      if (session) throw new Error('请先离开当前房间。');
      return bind(await request('/api/rooms',{data:options}));
    },
    async join(value) {
      if (session) throw new Error('请先离开当前房间。');
      const id=String(value||'').trim().toUpperCase();
      if (!/^[A-Z2-9]{6}$/.test(id))throw new Error('请输入 6 位房间码。');
      return bind(await request(endpoint({code:id},'join'),{data:{}}));
    },
    async reconnect() {
      if (session) return true;
      const saved=loadSaved();
      if (!saved?.token || !saved.code)return false;
      try {bind(await request(endpoint(saved,'seat'),{token:saved.token}));return true;}
      catch(error){
        if([401,404].includes(error.status)){try {sessionStorage.removeItem(storageKey);}catch{} return false;}
        throw error;
      }
    },
    configure(options){return command('configure',options);},
    start(){return command('start');},emote(id){return command('emote',{id});},pause(){return command('pause');},resume(){return command('resume');},
    lobby(){return command('lobby');},setInput,
    async leave(){
      if(!session)return;
      const target=session;
      try {await request(endpoint(target,'leave'),{token:target.token,data:{}});}
      finally {if(session===target)unbind('closed');}
    },
  };
})();
