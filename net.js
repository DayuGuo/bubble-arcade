(() => {
  'use strict';
  const storageKey = 'bubble-arcade-room-v1';
  const listeners = new Map();
  let session = null, state = null, status = 'closed';
  let controller = null, run = 0, epoch = 0, seq = 0, inputCycle = 0;
  let movement = {dx:0, dy:0}, lastSent = {dx:0, dy:0}, pendingDrops = 0;
  let inputInFlight = false, lastSentAt = 0, inputTimer = null;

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
    inputInFlight = false; pendingDrops = 0; lastSentAt = 0;
  }
  function updateState(next) {
    if (!session || session.code !== next.code || (state && state.revision > next.revision)) return;
    if (!state || next.turn !== state.turn) resetInput();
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
    const local=['localhost','127.0.0.1','[::1]','0.0.0.0'].includes(location.hostname);
    const base = payload.publicOrigin || (local && payload.lanOrigin) || location.origin;
    const url = new URL('/',base); url.searchParams.set('room',payload.code); return url.href;
  }
  function bind(payload) {
    if (controller) controller.abort();
    run++;
    session={code:payload.code,seat:payload.seat,token:payload.token,inviteUrl:invite(payload)};
    state=null; epoch=0; seq=0; resetInput();
    try {sessionStorage.setItem(storageKey,JSON.stringify({code:session.code,token:session.token}));} catch {}
    setStatus('reconnecting');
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
    if (type==='welcome') {epoch=data.epoch;seq=0;resetInput();setStatus('connected');}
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
      controller.abort(); epoch=0; resetInput(); setStatus('reconnecting');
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
    if (inputInFlight || !epoch || !session || status!=='connected' || state?.phase!=='playing') return;
    const now=performance.now();
    if (now-lastSentAt<38) return;
    const different=movement.dx!==lastSent.dx || movement.dy!==lastSent.dy;
    if (!different && !pendingDrops && (!(movement.dx||movement.dy)||now-lastSentAt<200)) return;
    const target=session, cycle=inputCycle;
    const data={...movement,drop:pendingDrops>0,seq:++seq,epoch,turn:state.turn};
    inputInFlight=true;lastSentAt=now;
    try {
      // A retry reuses the sequence so that a dropped acknowledgement never
      // places a second bomb. New directions wait behind that one request.
      for(let attempt=0;attempt<2;attempt++) {
        try {await request(endpoint(target,'input'),{token:target.token,data});break;}
        catch(error){if(attempt||error.status||cycle!==inputCycle)throw error;}
      }
      if(cycle!==inputCycle)return;
      lastSent={dx:data.dx,dy:data.dy};
      if(data.drop)pendingDrops=Math.max(0,pendingDrops-1);
    } catch {
      if(cycle===inputCycle)controller?.abort();
    } finally {
      if(cycle===inputCycle)inputInFlight=false;
    }
  }
  function setInput(value={}) {
    if(state?.phase!=='playing' || state.game?.countdown>0 || !epoch)return;
    movement={dx:Math.sign(Number(value.dx)||0),dy:Math.sign(Number(value.dy)||0)};
    if(value.drop)pendingDrops=Math.min(3,pendingDrops+1);
    void sendInput();
  }
  window.addEventListener('blur',()=>setInput({dx:0,dy:0}));
  document.addEventListener('visibilitychange',()=>{if(document.hidden)setInput({dx:0,dy:0});});
  window.addEventListener('pagehide',()=>{
    if (!session)return;
    run++;controller?.abort();epoch=0;resetInput();setStatus('reconnecting');
  });
  window.addEventListener('pageshow',e=>{
    if(e.persisted && session && status!=='connected')void stream(++run);
  });

  window.BubbleNet={
    get session(){return safeSession();},get state(){return state;},get status(){return status;},roomFromUrl,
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
    start(){return command('start');},pause(){return command('pause');},resume(){return command('resume');},
    lobby(){return command('lobby');},setInput,
    async leave(){
      if(!session)return;
      const target=session;
      try {await request(endpoint(target,'leave'),{token:target.token,data:{}});}
      finally {if(session===target)unbind('closed');}
    },
  };
})();
