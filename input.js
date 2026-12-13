/* Held directions and one-shot actions for the shared keyboard and touch controls. */
(() => {
  'use strict';

  const teamKeys = {
    ArrowUp: [0,0,-1], ArrowDown: [0,0,1], ArrowLeft: [0,-1,0], ArrowRight: [0,1,0],
    KeyW: [0,0,-1], KeyS: [0,0,1], KeyA: [0,-1,0], KeyD: [0,1,0],
  };
  const duoKeys = {...teamKeys, ArrowUp: [1,0,-1], ArrowDown: [1,0,1], ArrowLeft: [1,-1,0], ArrowRight: [1,1,0]};
  const offsets = {up:teamKeys.ArrowUp, down:teamKeys.ArrowDown, left:teamKeys.ArrowLeft, right:teamKeys.ArrowRight};
  const namedDropKeys = {Space:'空格', Enter:'回车', NumpadEnter:'小键盘回车'};
  const printableCodes = /^(Key[A-Z]|Digit\d|Numpad(?:\d|Add|Subtract|Multiply|Divide|Decimal|Comma|Equal)|Bracket(?:Left|Right)|Intl(?:Backslash|Ro|Yen)|Minus|Equal|Backslash|Semicolon|Quote|Backquote|Comma|Period|Slash)$/;

  function dropKeyLabel(binding) {
    if (!binding || typeof binding.code!=='string' || Object.hasOwn(duoKeys,binding.code)) return '';
    if (Object.hasOwn(namedDropKeys,binding.code)) return namedDropKeys[binding.code];
    if (!printableCodes.test(binding.code) || typeof binding.label!=='string' || !/^[^\s\p{C}]$/u.test(binding.label)) return '';
    const label = /^[a-z]$/.test(binding.label) ? binding.label.toUpperCase() : binding.label;
    return (binding.code.startsWith('Numpad') ? '小键盘 ' : '') + label;
  }

  const pressed = new Map();
  const drops = new Set();
  let padPointer = null, padButton = null, dropPointer = null, touchDrop, nudgeUntil = 0;

  function clearInput() {
    padPointer = null;
    steerPad(null);
    releaseDrop();
    nudgeUntil = 0;
    pressed.clear();
    drops.clear();
  }

  function playerInput(seat) {
    const input = {dx:0,dy:0,drop:drops.delete(seat)};
    // Most recently pressed direction wins. Releasing it resumes the previous one.
    for (const [id,dx,dy] of pressed.values()) {
      if (id===seat) { input.dx=dx; input.dy=dy; }
    }
    // Expire after sampling so even a delayed frame receives a short activation.
    if (seat===0 && nudgeUntil && performance.now()>=nudgeUntil) {
      pressed.delete('direction-nudge');
      nudgeUntil = 0;
    }
    return input;
  }

  function keydown(event, shared, sharedActions) {
    if (event.target.closest?.('input,textarea,select,[contenteditable="true"]')) return;
    const movement = (shared ? duoKeys : teamKeys)[event.code];
    const bomb = shared ? sharedActions.findIndex(binding=>binding.code===event.code) : (event.code==='Space' ? 0 : -1);
    if (!movement && bomb<0) return;
    if (bomb>=0 && event.target.closest?.('button,a')) return;
    event.preventDefault();
    if (event.repeat) return;
    if (movement) pressed.set(event.code,movement);
    else drops.add(bomb);
  }

  function steerPad(button) {
    if (padButton===button) return;
    padButton?.classList.remove('held');
    padButton = button;
    pressed.delete('touch-direction');
    if (button) {
      button.classList.add('held');
      pressed.set('touch-direction',offsets[button.dataset.move]);
    }
  }

  function releaseDrop() {
    dropPointer = null;
    touchDrop?.classList.remove('held');
  }

  function connect(isPlaying) {
    const dpad = document.getElementById('dpad');
    touchDrop = document.getElementById('touch-drop');
    window.addEventListener('keyup',event=>pressed.delete(event.code));
    dpad.addEventListener('pointerdown',event=>{
      if (!isPlaying() || padPointer!==null || event.button!==0) return;
      event.preventDefault();
      padPointer = event.pointerId;
      dpad.setPointerCapture(padPointer);
      steerPad(event.target.closest('[data-move]'));
    });
    dpad.addEventListener('pointermove',event=>{
      if (event.pointerId!==padPointer) return;
      // Follow the same thumb even when it crosses the neutral center or leaves the pad.
      steerPad(document.elementFromPoint(event.clientX,event.clientY)?.closest('[data-move]') || null);
    });
    touchDrop.addEventListener('pointerdown',event=>{
      if (!isPlaying() || event.button!==0 || dropPointer!==null) return;
      event.preventDefault();
      dropPointer = event.pointerId;
      touchDrop.setPointerCapture(dropPointer);
      touchDrop.classList.add('held');
      drops.add(0);
    });
    for (const type of ['lostpointercapture','pointerup','pointercancel']) {
      dpad.addEventListener(type,event=>{
        if (event.pointerId!==padPointer) return;
        padPointer = null;
        steerPad(null);
      });
      touchDrop.addEventListener(type,event=>{
        if (event.pointerId===dropPointer) releaseDrop();
      });
    }
    // Keyboard and assistive activations issue a click without a held pointer.
    dpad.addEventListener('click',event=>{
      const movement = offsets[event.target.dataset.move];
      if (event.detail!==0 || !movement || !isPlaying()) return;
      pressed.set('direction-nudge',movement);
      nudgeUntil = performance.now()+150;
    });
    touchDrop.addEventListener('click',event=>{
      if (event.detail===0 && isPlaying()) drops.add(0);
    });
  }

  window.BubbleInput = {duoKeys,teamKeys,dropKeyLabel,clearInput,playerInput,keydown,connect};
})();
