(() => {
  'use strict';
  const storageKey = 'bubble-arcade-room-v1';
  const listeners = new Map();
  let session = null, state = null, status = 'closed';
  let controller = null, run = 0, epoch = 0, seq = 0, inputCycle = 0;
  let movement = {dx:0, dy:0}, lastSent = {dx:0, dy:0}, pendingDrops = 0;
  let inputInFlight = 0, inputAck = 0, dropTotal = 0, lastSentAt = 0, inputTimer = null;

  let inputCredits = 2;

  const P = window.BubblePeer;
  // Bump this capability if the deterministic simulation or step encoding changes.
  const replayVersion = P?.rulesVersion;
  let link = null, linkNumber = -1, linkOpen = false, linkReport = null;
  let direct = null, serverRtt = null, peerRtt = null, lastPong = 0, unansweredPings = 0;
  let serverSampleAt = -Infinity, pingSession = null;
  let rttTimer = null, frameTimer = null, transport = {kind:'server',rttMs:null,peerStatus:'off'};
  const loopback = host => ['localhost','127.0.0.1','[::1]','0.0.0.0'].includes(host);
  function privateHost(host) {
    if (/\.local\.?$/i.test(host) || /^\[(?:f[cd][0-9a-f]{2}|fe[89ab][0-9a-f]):/i.test(host)) return true;
    if (!/^\d+\.\d+\.\d+\.\d+$/.test(host)) return false;
    const [a,b] = host.split('.').map(Number);
    return a===10 || (a===192 && b===168) || (a===172 && b>=16 && b<=31) || (a===169 && b===254);
  }
  // Use the supplied host's own page for all room traffic. The public site
  // never needs cross-origin requests to devices on the player's network.
  function lanInvitation(value) {
    const input=String(value || '').trim();
    if (/^[A-Z2-9]{6}$/i.test(input)) throw new Error('请粘贴房主的完整局域网邀请链接。房间码要在房主的大厅中使用。');
    const invalid='请输入房主的 Wi-Fi 地址或以 .local 结尾的 Mac 名称，可附带端口和房间码。';
    if (!input || /[\s\\]/.test(input) || input.startsWith('/')) throw new Error(invalid);
    const fullUrl=/^https?:\/\//i.test(input);
    let url;
    try {url=new URL(fullUrl ? input : 'http://'+input);}
    catch {throw new Error(invalid);}
    if (loopback(url.hostname) || /^127\./.test(url.hostname)) throw new Error('这个地址只能在房主电脑上使用。请房主复制「邀请好友」里的局域网链接。');
    // Some campus Wi-Fi interfaces have a public IPv4 address. The Mac app
    // advertises that interface's numeric address and actual listening port.
    const ipv4=/^(\d+)\.\d+\.\d+\.\d+$/.exec(url.hostname);
    const numberedHost=ipv4 && url.port && Number(ipv4[1])>0 && Number(ipv4[1])<224;
    if ((!privateHost(url.hostname) && !numberedHost) || url.username || url.password || !['/','/index.html'].includes(url.pathname)) {
      throw new Error(invalid);
    }
    const target=new URL('/',url.origin);
    // Preserve complete invitations and explicit ports (including port 80).
    if (!fullUrl && !/:\d+$/.test(input.split(/[/?#]/,1)[0])) target.port='4173';
    if (url.searchParams.has('room')) {
      const [room,...duplicates]=url.searchParams.getAll('room');
      if (duplicates.length || !/^[A-Z2-9]{6}$/i.test(room)) throw new Error('邀请中的房间码应为 6 位，请重新复制邀请链接。');
      target.searchParams.set('room',room.toUpperCase());
    }
    return target;
  }
  function emitTransport() {
    const usingPeer = !!(direct && linkOpen && !direct.stopping);
    const localBots = direct?.botHost && !direct.stopping;
    const kind = localBots ? 'bot-host' : usingPeer ? 'direct' : loopback(location.hostname) ? 'local-server' :
      privateHost(location.hostname) ? 'lan-server' : 'server';
    const rttMs = localBots ? null : usingPeer ? peerRtt : serverRtt;
    let peerStatus='off';
    if (linkReport) {
      if (linkReport.failed || state?.linkRetrying) peerStatus='retrying';
      else peerStatus=linkOpen && state?.peerReady ? 'ready' : 'connecting';
    }
    if (kind!==transport.kind || rttMs!==transport.rttMs || peerStatus!==transport.peerStatus) {
      transport={kind,rttMs,peerStatus}; notify('transport',transport);
    }
  }
  function closeLink() {
    const old=link;
    link=null; linkOpen=false; linkNumber=-1; linkReport=null; peerRtt=null;
    old?.close();
  }
  async function reportLink() {
    const report=linkReport;
    if (!report || report.sending || (!linkOpen && !report.failed) || status!=='connected') return;
    const ready=linkOpen && (session.seat!==0 || !document.hidden);
    const value=report.failed ? 'failed' : ready;
    if (report.sent===value) return;
    // Serialise visibility and close reports. A lost ready acknowledgement
    // is safe to send again on the next heartbeat, in this generation only.
    report.sending=true;
    try {
      await command('ready',{link:linkNumber,rules:replayVersion,ready,retry:report.failed});
      report.sent=value;
    } catch { /* The room stream or the next heartbeat will retry. */ }
    finally {report.sending=false;}
  }
  async function measure() {
    if (!session || status!=='connected') return;
    void reportLink();
    const now=performance.now();
    if (linkOpen) {
      // A sleeping Mac or a throttled tab can skip heartbeat timers. Probe
      // the channel before declaring it dead when the browser wakes up.
      if (unansweredPings>=3 && now-lastPong>4200) link.close();
      else if (link.send({type:'ping',at:now})) unansweredPings++;
    }
    const sampleInterval = state?.phase === 'playing' ? 3000 : 6000;
    if ((direct && !direct.stopping) || pingSession === session || now - serverSampleAt < sampleInterval) return;
    const target=session;
    pingSession=target;
    try {
      await command('ping');
    } catch { /* Stream reconnect handles reachability. */ }
    finally { if (pingSession===target) pingSession=null; }
  }
  function ensureLink(next) {
    const eligible=next.peerEligible ?? (!next.lanHosted && next.players.length===2 && next.players.every(s=>s.connected));
    if (!eligible || session.seat>1 || !P || next.rules!==replayVersion || !window.RTCPeerConnection || status!=='connected') {
      if (linkReport) closeLink();
      return;
    }
    if (linkNumber===next.link) return;
    closeLink();
    linkNumber=next.link;
    linkReport={sent:null,sending:false,failed:false};
    const generation=linkNumber;
    const current=session;
    const valid=()=>session===current && linkNumber===generation;
    const failed=()=>{
      if (!valid()) return;
      linkOpen=false; peerRtt=null; linkReport.failed=true;
      void reportLink();
      if (direct && !direct.stopping) stopDirect(true);
      emitTransport();
    };
    try {
      link=P.connect({
        seat:session.seat,
        signal:description=>valid() && command('signal',{link:generation,description}),
        opened:()=>{
          if (!valid()) return;
          linkOpen=true; lastPong=performance.now(); unansweredPings=1;
          link.send({type:'ping',at:lastPong});
          void reportLink();
          emitTransport();
        },
        closed:failed,
        received:msg=>{if(valid()) receivePeer(msg);},
      });
    } catch { failed(); }
  }
  function receivePeer(msg) {
    if (!msg || typeof msg!=='object') return;
    if (msg.type==='ping') { link.send({type:'pong',at:msg.at}); return; }
    if (msg.type==='pong') {
      const now=performance.now(), delta=now-msg.at;
      if (Number.isFinite(delta) && delta>=0 && delta<10000) {
        lastPong=now; unansweredPings=0; peerRtt=Math.round(delta); emitTransport();
      }
      return;
    }
    if (!direct || direct.stopping || msg.round!==direct.round || msg.turn!==direct.turn) return;
    if (session.seat===0 && msg.type==='follow' && msg.replay===replayVersion) {
      direct.replaying=true;
    } else if (session.seat===0 && msg.type==='input') {
      if (!Number.isInteger(msg.value) || msg.value<0 || msg.value>=18 || direct.game.countdown>0) return;
      direct.remoteInput=msg.value%9;
      if (msg.value>=9) direct.remoteDrops=Math.min(3,direct.remoteDrops+1);
      direct.remoteAt=performance.now();
    } else if (session.seat===1 && msg.type==='steps') {
      if (!direct.replaying || !P.replay(direct.game,direct.frame,msg.frame,msg.frames)) {
        // A gap on an ordered stream makes further deltas unusable. Closing
        // also tells the host to request handoff if our HTTP request is lost.
        link.close();
        return;
      }
      rememberSteps(direct,msg.frames);
      direct.lastFrameAt=performance.now();
      publishDirect(direct);
    } else if (session.seat===1 && msg.type==='frame') {
      if (!Number.isSafeInteger(msg.frame) || msg.frame<=direct.frame || !Array.isArray(msg.frames) ||
        msg.frames.length>Math.min(msg.frame,P.historySize) || !msg.game || !Array.isArray(msg.sounds)) return;
      direct.frame=msg.frame; direct.history=msg.frames;
      direct.lastFrameAt=performance.now();
      if (msg.replay===replayVersion && typeof P.replay==='function') {
        direct.sounds=msg.sounds;
        direct.soundId=msg.sounds.at(-1)?.id ?? direct.soundId;
        restoreSimulation(direct,msg.game);
        // An older host will keep sending its original full frames. A new
        // host switches only after this guest has a matching starting point.
        if (!direct.replaying) {
          direct.replaying=link.send({type:'follow',replay:replayVersion,round:direct.round,turn:direct.turn});
        }
      }
      state={...state,frame:msg.frame,game:msg.game,sounds:msg.sounds};
      notify('state',state);
    }
  }
  function restoreSimulation(d, snapshot) {
    d.game=window.BubbleGame.createGame({snapshot,sound(name,detail) {
      d.sounds.push({id:++d.soundId,name,detail:detail??null});
      if (d.sounds.length>16) d.sounds.shift();
      if (d.botHost && detail===0 && (name==='drop' || name==='item' || name==='rescue')) d.urgent=true;
    }});
  }
  function rememberSteps(d, frames) {
    d.frame+=frames.length;
    d.history.push(...frames);
    if (d.history.length>P.historySize) d.history.splice(0,d.history.length-P.historySize);
  }
  function publishDirect(d, game=P.snapshot(d.game)) {
    state={...state,frame:d.frame,game,sounds:d.sounds};
    notify('state',state);
  }
  function initDirect(next) {
    direct={
      botHost:!!next.botHost,
      round:next.round, turn:next.turn, frame:next.frame, ack:next.frame, history:[],
      sounds:[...next.sounds], soundId:next.soundId, stopping:false, sending:false,
      remoteInput:P.neutral, remoteDrops:0, remoteAt:0, lastFrameAt:performance.now(),
      clock:performance.now(), lastBatchAt:performance.now(), keyframe:next.frame, replaying:false,
    };
    if (session.seat===0) restoreSimulation(direct,next.game);
    clearInterval(frameTimer);
    frameTimer=setInterval(stepDirect,session.seat===0 ? 12 : 150);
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
    if (direct!==d || (final ? d.finalSent : d.sending || d.ack===d.frame)) return;
    const end=d.frame, earliest=end-d.history.length;
    // Routine checkpoints send only what the server hasn't acknowledged.
    // During a handoff both seats can contribute their overlapping journals.
    const first=final ? earliest : d.ack;
    const data={round:d.round,turn:d.turn,first,frames:d.history.slice(first-earliest),final};
    if (final) d.finalSent=true;
    else {d.sending=true; d.urgent=false;}
    d.lastBatchAt=performance.now();
    try {
      if (final) {
        const target=session, generation=run;
        await P.sendFinalCheckpoint(timeout=>command('checkpoint',data,timeout),
          ()=>direct===d && d.stopping && session===target && run===generation &&
              status==='connected' && state?.round===d.round && state.turn===d.turn);
      } else await command('checkpoint',data);
      d.ack=Math.max(d.ack,end);
    } catch {
      if (!final) {
        d.retryAfter=performance.now()+250;
        if (direct===d && !d.stopping && d.frame-d.ack>2*P.hz) stopDirect(true);
      }
    } finally {if (!final) d.sending=false;}
  }
  function stepDirect() {
    const d=direct;
    if (!d || d.stopping || !state || status!=='connected') return;
    const now=performance.now();
    if ((!d.botHost && !linkOpen) || (session.seat===1 && now-d.lastFrameAt>2000)) {stopDirect(true); return;}
    if (session.seat!==0) return;
    if (d.frame-d.ack>=P.historySize-4) {stopDirect(true); return;}
    // Avoid a burst of catch-up ticks when the host's tab has been suspended.
    const period=1000/P.hz;
    d.clock=Math.max(d.clock,now-3*period);
    const frames=[];
    while (!d.game.result && d.clock+period<=now) {
      const mine=P.encode({...movement,drop:pendingDrops>0});
      if (pendingDrops>0) pendingDrops--;
      const theirs=now-d.remoteAt<750 ? d.remoteInput : P.neutral;
      const frame=mine+18*(theirs+(d.remoteDrops>0?9:0));
      if (d.remoteDrops>0) d.remoteDrops--;
      P.advance(d.game,frame);
      d.clock+=period;
      frames.push(frame);
    }
    if (frames.length) {
      rememberSteps(d,frames);
      const game=P.snapshot(d.game);
      if (!d.botHost) {
        if (d.replaying && d.frame-d.keyframe<5*P.hz) {
          link.send({type:'steps',round:d.round,turn:d.turn,frame:d.frame,frames});
        } else {
          d.keyframe=d.frame;
          link.send({type:'frame',replay:replayVersion,round:d.round,turn:d.turn,frame:d.frame,frames:d.history,game,sounds:d.sounds});
        }
      }
      publishDirect(d,game);
    }
    if ((d.urgent || now-d.lastBatchAt >= (d.botHost ? 200 : 800) || d.game.result) && now>=(d.retryAfter || 0)) void sendBatch(d);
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
    inputCredits = 2;
    inputInFlight = 0; inputAck=0; dropTotal=0; pendingDrops = 0; lastSentAt = 0;
  }
  function updateState(next) {
    if (!session || session.code !== next.code || (state && state.revision > next.revision)) return;
    if (!state || next.turn !== state.turn) resetInput();
    if (next.phase !== state?.phase) {
      clearInterval(inputTimer);
      inputTimer=next.phase==='playing' ? setInterval(sendInput,40) : null;
    }
    ensureLink(next);
    if ((next.direct || next.botHost) && P && next.rules===replayVersion) {
      if (!direct || direct.round!==next.round || direct.turn!==next.turn) {
        // A seat lookup on reload can predate the stream's handoff barrier.
        // Only a live producer has an input journal worth submitting.
        if (status==='connected' && !next.handingOff) initDirect(next);
      } else if (next.frame<=direct.frame && state) {
        next={...next,frame:direct.frame,game:state.game,sounds:state.sounds};
      }
      if (next.handingOff && direct) stopDirect(false);
      else if (!linkOpen && direct && !direct.botHost && !direct.stopping) stopDirect(true);
    } else if (direct) {
      direct=null;
      clearInterval(frameTimer); frameTimer=null;
      resetInput(); emitTransport();
    }
    state = next;
    emitTransport();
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
    const started=performance.now();
    const abort = new AbortController();
    const timer = setTimeout(()=>abort.abort(), options.timeout ?? 7500);
    const headers = {};
    if (['localhost','127.0.0.1','[::1]','0.0.0.0'].includes(location.hostname))headers['X-Lan-Invite']='1';
    if (options.token) headers.Authorization='Bearer '+options.token;
    if (options.data !== undefined) headers['Content-Type']='application/json';
    try {
      const res = await fetch(url,{method:options.data===undefined?'GET':'POST',headers,
        body:options.data===undefined?undefined:JSON.stringify(options.data),signal:abort.signal,cache:'no-store',
        keepalive:!!options.keepalive});
      let data;
      try {data=await res.json();} catch {throw new Error('当前地址没有运行泡泡大作战联机服务器。');}
      if (!res.ok) {
        const error = new Error(data.error || '联机请求失败。'); error.status=res.status; throw error;
      }
      // Input acknowledgements already measure a full trip to the room.
      // Reserve dedicated HTTP pings for periods without accepted commands.
      const now=performance.now();
      if (options.token && options.token===session?.token && now-serverSampleAt>=1200) {
        serverSampleAt=now; serverRtt=Math.round(now-started); emitTransport();
      }
      return data;
    } catch (error) {
      if (error.name==='AbortError' || error instanceof TypeError) {
        throw new Error('暂时连不上联机服务器，请检查网络。');
      }
      throw error;
    } finally {clearTimeout(timer);}
  }
  function inviteUrls(payload, code) {
    let origins;
    if (loopback(location.hostname)) {
      origins=payload.lanOrigins?.length ? payload.lanOrigins : [payload.lanOrigin || payload.publicOrigin];
    } else {
      origins=[privateHost(location.hostname) ? location.origin : payload.publicOrigin || location.origin];
    }
    return Object.freeze(origins.filter(Boolean).map(origin=>{
      const url=new URL('/',origin);
      url.searchParams.set('room',code);
      return url.href;
    }));
  }
  function bind(payload) {
    if (controller) controller.abort();
    run++;
    session={code:payload.code,seat:payload.seat,token:payload.token,inviteUrls:inviteUrls(payload,payload.code)};
    state=null; epoch=0; seq=0; resetInput();
    try {sessionStorage.setItem(storageKey,JSON.stringify({code:session.code,token:session.token}));} catch {}
    setStatus('reconnecting');
    serverSampleAt=-Infinity; serverRtt=null; emitTransport();
    if(!rttTimer)rttTimer=setInterval(measure,1500);
    updateState(payload.state);
    void stream(run);
    return safeSession();
  }
  function safeSession() {
    return session ? {code:session.code,seat:session.seat,inviteUrl:session.inviteUrls[0] || '',inviteUrls:session.inviteUrls} : null;
  }
  function parseEvent(frame, id, wire) {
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
    else if (type==='state' || type==='patch') {
      // WebRTC can advance the displayed state independently. The baseline
      // belongs only to this SSE stream, including after reconnect or handoff.
      wire.snapshot=type==='state' ? data : window.BubbleSync.apply(wire.snapshot,data);
      updateState(wire.snapshot);
    }
    else if (type==='closed') {
      const closedByHost = data.why==='host-left' && session.seat!==0;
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
        const headers={Authorization:'Bearer '+session.token};
        if(window.BubbleSync)headers['X-Bubble-State']='delta-v1';
        const res=await fetch(endpoint(session,'stream'),{headers,
          signal:controller.signal,cache:'no-store'});
        clearTimeout(openTimer);
        if (id!==run) return;
        if (res.status===401 || res.status===404) {unbind('expired');return;}
        if (!res.ok || !res.body) throw new Error('stream');
        const reader=res.body.getReader(), decoder=new TextDecoder(), wire={snapshot:null};
        let text='';
        const currentController=controller, openedAt=performance.now();
        let timer;
        // Heartbeat comments keep an idle or direct room observable even
        // when no room state has changed.
        try {
          while (id===run) {
            timer=setTimeout(()=>currentController.abort(),15000);
            const chunk=await reader.read();
            clearTimeout(timer);
            if (chunk.done) break;
            text+=decoder.decode(chunk.value,{stream:true});
            let end;
            while((end=text.indexOf('\n\n'))>=0) {
              parseEvent(text.slice(0,end),id,wire); text=text.slice(end+2);
            }
            if(text.length>256000)throw new Error('stream');
            if (performance.now()-openedAt>=5000) retry=300;
          }
        } finally {clearTimeout(timer);reader.releaseLock();}
      } catch { /* Re-open the same authenticated seat on a transient disconnect. */ }
      finally {clearTimeout(openTimer);}
      if (id!==run || !session) return;
      controller.abort(); epoch=0; if(direct)direct.stopping=true; closeLink(); resetInput(); setStatus('reconnecting'); emitTransport();
      // Multiple rooms can lose the same access point or reverse proxy.
      // Spread retries and reset the backoff only after a stable connection.
      await new Promise(resolve=>setTimeout(resolve,retry*(.75+.25*Math.random())));
      retry=Math.min(4000,retry*2);
    }
  }
  function requireSession() {
    if (!session) throw new Error('请先创建或加入房间。');
    return session;
  }
  async function command(action,data={},timeout) {
    const target=requireSession();
    if(status!=='connected')throw new Error('正在重新连接房间，请稍候。');
    return request(endpoint(target,action),{token:target.token,data,timeout});
  }
  async function sendInput() {
    if (inputInFlight>=4 || !epoch || !session || status!=='connected' || state?.phase!=='playing') return;
    const now=performance.now();
    const different=movement.dx!==lastSent.dx || movement.dy!==lastSent.dy;
    if (!different && !pendingDrops && (!(movement.dx||movement.dy)||now-lastSentAt<300)) return;
    if (direct || state.direct || state.botHost) {
      if (!direct || direct.stopping || session.seat===0 || !linkOpen) return;
      const drop=pendingDrops>0;
      if (link.send({type:'input',round:direct.round,turn:direct.turn,value:P.encode({...movement,drop})})) {
        lastSent={...movement}; lastSentAt=now;
        if(drop) pendingDrops--;
      }
      return;
    }
    // A brief tap or a turn followed by a drop can leave immediately. Keep
    // sustained traffic below the seat quota, including on high-refresh screens.
    const credits=Math.min(2, inputCredits+(now-lastSentAt)/38);
    if (credits<1) return;
    inputCredits=credits-1;
    const target=session, cycle=inputCycle;
    const drop=pendingDrops>0;
    if (drop) {pendingDrops--; dropTotal++;}
    const data={...movement,drop,dropTotal,seq:++seq,epoch,turn:state.turn};
    inputInFlight++;lastSentAt=now;lastSent={...movement};
    try {
      // Direction packets can overtake a slow request. The cumulative drop
      // counter lets the server apply one-shot inputs exactly once.
      for(let attempt=0;attempt<2;attempt++) {
        try {
          await request(endpoint(target,'input'),{token:target.token,data});
          if (cycle===inputCycle) inputAck=Math.max(inputAck,data.seq);
          break;
        } catch(error){if(attempt||error.status||cycle!==inputCycle||data.seq<=inputAck)throw error;}
      }
    } catch {
      if(cycle===inputCycle && data.seq>inputAck)controller?.abort();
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
    if(document.hidden && direct?.botHost && !direct.stopping) {
      void command('pause').catch(()=>{});
    }
    if (session?.seat===0 && linkOpen) {
      void reportLink();
      if(document.hidden && direct)stopDirect(true);
    }
  });
  window.addEventListener('pagehide',()=>{
    if (!session)return;
    // A refresh can race the stream disconnect. Upload the bounded journal
    // before unloading so the server can also accept its overlapping tail.
    if (direct?.botHost && direct.frame>direct.ack) {
      const d=direct;
      const journal={round:d.round,turn:d.turn,first:d.ack,frames:d.history.slice(d.ack-d.frame),final:true};
      // Some browsers cancel keepalive requests on reload. The next document
      // can submit the very same inputs while the server is pausing the room.
      try {sessionStorage.setItem(storageKey,JSON.stringify({code:session.code,token:session.token,journal}));} catch {}
      void request(endpoint(session,'checkpoint'),{token:session.token,keepalive:true,data:journal}).catch(()=>{});
    }
    run++;controller?.abort();epoch=0;if(direct)direct.stopping=true;closeLink();resetInput();setStatus('reconnecting');emitTransport();
  });
  window.addEventListener('pageshow',e=>{
    if(e.persisted && session && status!=='connected')void stream(++run);
  });

  window.BubbleNet={
    get session(){return safeSession();},get state(){return state;},get status(){return status;},get transport(){return {...transport};},roomFromUrl,
    get localLobby(){return ['https:','http:'].includes(location.protocol) && (loopback(location.hostname) || privateHost(location.hostname) || state?.lanHosted===true);},
    lanInvitation,
    on(name,fn){if(!listeners.has(name))listeners.set(name,new Set());listeners.get(name).add(fn);return ()=>listeners.get(name).delete(fn);},
    async refreshInvites() {
      const target=session;
      if (!target || target.refreshingInvites || !loopback(location.hostname)) return;
      target.refreshingInvites=true;
      try {
        const origins=await request(endpoint(target,'invite'),{token:target.token,timeout:2500});
        if (target!==session) return;
        target.inviteUrls=inviteUrls(origins,target.code);
        notify('invites',safeSession());
      } finally {target.refreshingInvites=false;}
    },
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
      try {
        if (saved.journal) {
          await request(endpoint(saved,'checkpoint'),{token:saved.token,data:saved.journal,timeout:1200}).catch(()=>{});
        }
        bind(await request(endpoint(saved,'seat'),{token:saved.token}));return true;
      }
      catch(error){
        if([401,404].includes(error.status)){try {sessionStorage.removeItem(storageKey);}catch{} return false;}
        throw error;
      }
    },
    configure(options){return command('configure',options);},
    start(){return command('start',{botReplay:document.hidden?undefined:replayVersion});},
    emote(id){return command('emote',{id});},pause(){return command('pause');},
    resume(){return command('resume',{botReplay:document.hidden?undefined:replayVersion});},
    lobby(){return command('lobby');},setInput,
    async leave(){
      if(!session)return;
      const target=session;
      try {await request(endpoint(target,'leave'),{token:target.token,data:{}});}
      catch(error) {
        // The stream can confirm departure before the HTTP reply arrives.
        if(session!==target)return;
        if(![401,404].includes(error.status))throw error;
      }
      if(session===target)unbind('closed');
    },
  };
})();
