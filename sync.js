/* Lossless patches for the ordered room event stream. Full snapshots and the
   reconstructed objects have the same shape as the original JSON protocol. */
(function (root) {
  'use strict';

  const isObject = value => value !== null && typeof value === 'object';
  const copy = value => Array.isArray(value) ? value.slice() : {...value};
  // The simulation mutates its entities between ticks. Snapshot replaced
  // collections once, then structurally share everything that did not change.
  const capture = value => JSON.parse(JSON.stringify(value));

  function diff(previous, current) {
    const changes = [];
    const path = [];

    function visit(before, after) {
      if (before === after) return before;
      if (!isObject(after) || !isObject(before) ||
          Array.isArray(before) !== Array.isArray(after) ||
          (Array.isArray(after) ? after.length !== before.length :
            Object.keys(before).some(key => after[key] === undefined))) {
        const value = isObject(after) ? capture(after) : after;
        changes.push([path.slice(), value]);
        return value;
      }
      let snapshot = before;
      for (const key of Object.keys(after)) {
        const value = after[key];
        if (value === undefined || before[key] === value) continue;
        path.push(Array.isArray(after) ? Number(key) : key);
        const child = visit(before[key], value);
        path.pop();
        if (child === before[key]) continue;
        if (snapshot === before) snapshot = copy(before);
        snapshot[key] = child;
      }
      return snapshot;
    }

    const snapshot = visit(previous, current);
    return {snapshot, patch: {base: previous.revision, changes}};
  }

  function apply(previous, patch) {
    if (!previous || previous.revision !== patch.base) throw Error('Missing room snapshot');
    const result = {...previous};
    for (const [path, value] of patch.changes) {
      let before = previous, target = result;
      for (let i = 0; i < path.length; i++) {
        const key = path[i];
        if (key === '__proto__' || key === 'prototype' || key === 'constructor') throw Error('Invalid room patch');
        if (i === path.length - 1) target[key] = value;
        else {
          before = before[key];
          if (target[key] === before) target[key] = copy(before);
          target = target[key];
        }
      }
    }
    return result;
  }

  const api = {capture, diff, apply};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BubbleSync = api;
})(typeof window !== 'undefined' ? window : globalThis);
