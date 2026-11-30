// Local-first persistence. Everything the app knows lives in one versioned document,
// so swapping localStorage for a synced backend later only touches this file.
// The UI subscribes through useSyncExternalStore: every save() bumps `version` and notifies.

const KEY = 'virtualgym.v1';
const VERSION = 1;

let state = null;
let version = 0;
const listeners = new Set();

try {
  const raw = JSON.parse(localStorage.getItem(KEY));
  if (raw && raw.version === VERSION) state = raw;
} catch { /* storage unavailable or corrupted: start fresh */ }

export function blank(profile) {
  return {
    version: VERSION,
    profile,                                   // { name, baseLoad, intensity, plan, memberId, createdAt }
    settings: { sound: true, haptics: true },
    exercises: {},                             // id -> { load, rating, bestLoad, bestPoints, bestMs, sets, last }
    sessions: [],                              // completed + partial training sessions
    xp: 0,
  };
}

function notify() {
  version++;
  listeners.forEach((fn) => fn());
}

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* ignore quota / private mode */ }
  notify();
}

export const store = {
  get state() { return state; },
  get ready() { return !!(state && state.profile); },
  get version() { return version; },
  subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  create(profile) { state = blank(profile); save(); },
  save,
  reset() {
    state = null;
    try { localStorage.removeItem(KEY); } catch { /* ignore */ }
    notify();
  },
};
