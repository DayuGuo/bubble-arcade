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
  // Ordered RTC peers replay the same fixed steps as the fallback server.
  // Validate the whole batch before applying any one-shot input.
  function replay(game, previous, end, frames) {
    if (!Number.isSafeInteger(end) || !Array.isArray(frames) || !frames.length ||
        frames.length > historySize || end !== previous + frames.length ||
        !frames.every(frame => Number.isInteger(frame) && frame >= 0 && frame < 324)) return false;
    for (const frame of frames) advance(game, frame);
    return true;
  }
  // The server closes a handoff barrier after 1800 ms. Leave time for the
  // second request if the first one stalls, and resend the identical journal.
  async function sendFinalCheckpoint(post, stillCurrent) {
    const deadline = performance.now() + 1600;
    try {
      await post(650);
    } catch (error) {
      if (error.status && error.status < 500 && ![408,429].includes(error.status)) throw error;
      await new Promise(resolve => setTimeout(resolve, 80));
      const remaining = Math.floor(deadline - performance.now());
      if (!stillCurrent() || remaining <= 0) throw error;
      await post(remaining);
    }
  }
  function snapshot(game) {
    return {...game, update:undefined, tiles:game.tiles.map(row => row.join(''))};
  }
  // Use a single ordered data channel. With no STUN or TURN servers, ICE can
  // only choose reachable host interfaces (including a local VPN interface).
  function connect({seat, signal, opened, received, closed}) {
    const pc = new RTCPeerConnection({iceServers:[]});
    let channel, stopped = false, remoteReceived = false, gatheringTimer, settleGather, disconnectTimer, connectTimer;
    // A remote description can take up to 8 s to gather on the other Mac.
    // Allow time for signaling through the room, then retry a missing message.
    const signalWait = 12500, channelWait = 25000;
    function expectWithin(ms) {
      clearTimeout(connectTimer);
      connectTimer = setTimeout(close, ms);
    }
    expectWithin(seat ? signalWait : channelWait);
    function close() {
      if (stopped) return;
      stopped = true;
      clearTimeout(connectTimer);
      clearTimeout(disconnectTimer);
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
      if (stopped || channel || ch.label !== 'bubble-v1') { ch.close(); return; }
      channel = ch;
      ch.onopen = () => {
        clearTimeout(connectTimer);
        if (!stopped) opened();
      };
      ch.onerror = ch.onclose = close;
      ch.onmessage = ({data}) => {
        if (typeof data !== 'string' || data.length > 65536) { close(); return; }
        try { received(JSON.parse(data)); } catch { close(); }
      };
    }
    async function describe(description) {
      if (stopped) return;
      await pc.setLocalDescription(description);
      if (stopped) return;
      if (pc.iceGatheringState !== 'complete') {
        // Each seat sends just one SDP. Wait for the full set of LAN addresses
        // so an early interface cannot crowd out a slower Wi-Fi interface.
        await new Promise(resolve => {
          settleGather = resolve;
          pc.onicegatheringstatechange = () => {
            if (pc.iceGatheringState === 'complete') resolve();
          };
          gatheringTimer = setTimeout(resolve, 8000);
        });
        clearTimeout(gatheringTimer);
        settleGather = null;
        pc.onicegatheringstatechange = null;
      }
      if (stopped) return;
      const local = pc.localDescription.toJSON();
      if (pc.iceGatheringState !== 'complete' && !/^a=candidate:.* typ host(?:\s|$)/m.test(local.sdp)) {
        close();
        return;
      }
      await signal(local);
      // A slow HTTP acknowledgement may arrive after the remote answer.
      if (!seat && !stopped && !remoteReceived) expectWithin(signalWait);
    }
    async function receive(description) {
      if (stopped || remoteReceived || description?.type !== (seat ? 'offer' : 'answer')) return;
      remoteReceived = true;
      // Both browsers now know the exchange is progressing. Give ICE and the
      // data channel their full budget, independent of the preceding wait.
      expectWithin(channelWait);
      await pc.setRemoteDescription(description);
      if (seat) await describe(await pc.createAnswer());
    }
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'disconnected') {
        // ICE can recover without renegotiating after a short interruption.
        disconnectTimer ??= setTimeout(close, 2000);
        return;
      }
      clearTimeout(disconnectTimer);
      disconnectTimer = null;
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') close();
    };
    pc.ondatachannel = ({channel:ch}) => configure(ch);
    if (!seat) {
      configure(pc.createDataChannel('bubble-v1'));
      void pc.createOffer().then(describe).catch(close);
    }
    return {send, receive, close};
  }
  const api = {rulesVersion:2, hz, historySize, neutral, encode, advance, replay, sendFinalCheckpoint, snapshot, connect};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BubblePeer = api;
})(typeof window !== 'undefined' ? window : globalThis);
