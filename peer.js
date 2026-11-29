(function (root) {
  'use strict';
  // A frame records exactly one 1/30 s simulation step for both seats. The
  // server can replay a batch without trusting a browser-supplied game object.
  const hz = 30;
  const historySize = 150;
  const neutral = 4;
  function encode({dx = 0, dy = 0, drop = false} = {}) {
    return dx + 1 + (dy + 1) * 3 + (drop ? 9 : 0);
  }
  function decode(value) {
    return {dx:value % 3 - 1, dy:Math.floor(value / 3) % 3 - 1, drop:value >= 9};
  }
  function advance(game, frame) {
    game.update(1 / hz, [decode(frame % 18), decode(Math.floor(frame / 18))]);
  }
  function snapshot(game) {
    return {...game, update:undefined, tiles:game.tiles.map(row => row.join(''))};
  }
  // Use a single ordered data channel. With no STUN or TURN servers, ICE can
  // only choose reachable host interfaces (including a local VPN interface).
  function connect({seat, signal, opened, received, closed}) {
    const pc = new RTCPeerConnection({iceServers:[]});
    let channel, stopped = false, gatheringTimer, settleGather;
    function close() {
      if (stopped) return;
      stopped = true;
      clearTimeout(gatheringTimer);
      settleGather?.();
      if (channel) channel.close();
      pc.close();
      closed();
    }
    function send(data) {
      if (channel?.readyState !== 'open') return false;
      if (channel.bufferedAmount > 256 * 1024) { close(); return false; }
      try { channel.send(JSON.stringify(data)); return true; }
      catch { close(); return false; }
    }
    function configure(ch) {
      if (channel || ch.label !== 'bubble-v1') { ch.close(); return; }
      channel = ch;
      ch.onopen = opened;
      ch.onerror = ch.onclose = close;
      ch.onmessage = ({data}) => {
        if (typeof data !== 'string' || data.length > 65536) { close(); return; }
        try { received(JSON.parse(data)); } catch { close(); }
      };
    }
    async function describe(description) {
      await pc.setLocalDescription(description);
      if (pc.iceGatheringState !== 'complete') {
        await new Promise(resolve => {
          settleGather = resolve;
          pc.onicegatheringstatechange = () => {
            if (pc.iceGatheringState === 'complete') resolve();
          };
          gatheringTimer = setTimeout(resolve, 1800);
        });
        clearTimeout(gatheringTimer);
        pc.onicegatheringstatechange = null;
      }
      if (!stopped) await signal(pc.localDescription.toJSON());
    }
    async function receive(description) {
      if (stopped || !description || description.type !== (seat ? 'offer' : 'answer')) return;
      await pc.setRemoteDescription(description);
      if (seat) await describe(await pc.createAnswer());
    }
    pc.onconnectionstatechange = () => {
      if (['disconnected','failed','closed'].includes(pc.connectionState)) close();
    };
    pc.ondatachannel = ({channel:ch}) => configure(ch);
    if (!seat) {
      configure(pc.createDataChannel('bubble-v1'));
      void pc.createOffer().then(describe).catch(close);
    }
    return {send, receive, close};
  }
  const api = {hz, historySize, neutral, encode, advance, snapshot, connect};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BubblePeer = api;
})(typeof window !== 'undefined' ? window : globalThis);
