/* Stage 1 and Boss Fight from Chiptune Adventures by Juhani Junkala, CC0.
   https://opengameart.org/content/4-chiptunes-adventure */
(() => {
  'use strict';

  window.createBubbleMusic = (context, firstDrop) => {
    const master = context.createGain();
    master.gain.value = 0;
    master.connect(context.destination);
    const buffers = new Map();
    let wanted = null, active = null, elapsed = 0, level = -1, preloadedRush = false;
    let retryAt = Infinity;

    function load(name) {
      if (!buffers.has(name)) {
        const path = 'assets/music/' + name + '.mp3';
        const url = window.BubbleEmbeddedMusic?.[name] || window.BubbleAssetURL?.(path) || path;
        buffers.set(name, fetch(url).then(response => {
          if (!response.ok) throw new Error('Music unavailable');
          return response.arrayBuffer();
        }).then(bytes => context.decodeAudioData(bytes)));
      }
      return buffers.get(name);
    }

    function fadeOut(seconds) {
      if (!active) return;
      const now = context.currentTime;
      const { source, gain } = active;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0, now, seconds / 4);
      source.stop(now + seconds);
      active = null;
    }

    return function update(playing, roundTime, volume, rushAt = firstDrop) {
      const track = playing && volume > 0 ? (roundTime + 1e-8 >= rushAt ? 'rush' : 'garden') : null;
      elapsed = track === 'rush' ? roundTime - rushAt : roundTime;
      if (volume !== level) {
        level = volume;
        // The music sits below the short, louder item and water cues.
        master.gain.setTargetAtTime(0.12 * volume / 100, context.currentTime, 0.025);
      }
      if (track === 'garden' && roundTime >= rushAt - 10 && !preloadedRush) {
        preloadedRush = true;
        load('rush').catch(() => buffers.delete('rush'));
      }
      if (wanted === track && context.currentTime < retryAt) return;
      wanted = track;
      retryAt = Infinity;
      if (!track) { fadeOut(0.06); return; }
      load(track).then(buffer => {
        if (wanted !== track || active?.track === track) return;
        fadeOut(0.35);
        const source = context.createBufferSource(), gain = context.createGain();
        source.buffer = buffer;
        source.loop = true;
        source.connect(gain);
        gain.connect(master);
        const now = context.currentTime;
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(1, now + 0.35);
        source.onended = () => { source.disconnect(); gain.disconnect(); };
        source.start(now, Math.max(0, elapsed) % buffer.duration);
        active = { source, gain, track };
      }).catch(() => {
        buffers.delete(track);
        // Keep the current loop until its replacement is available.
        if (wanted === track) retryAt = context.currentTime + 5;
      });
    };
  };
})();
