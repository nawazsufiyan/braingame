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
    owner: null,                               // Supabase user id, or null for a guest on this device
    profile,                                   // { name, baseLoad, intensity, plan, memberId, createdAt }
    settings: { sound: true, haptics: true },
    exercises: {},                             // id -> { load, rating, bestLoad, bestPoints, bestMs, sets, last }
    sessions: [],                              // completed + partial training sessions
    xp: 0,
  };
}

function notify(info = {}) {
  version++;
  listeners.forEach((fn) => fn(info));
}

function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* ignore quota / private mode */ }
}

/** A user change: persist, mark as not yet synced, notify (the cloud sync listens). */
function save() {
  if (state) state.dirty = true;
  persist();
  notify({ local: true });
}

export const store = {
  get state() { return state; },
  get ready() { return !!(state && state.profile); },
  get version() { return version; },
  subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  create(profile) { state = blank(profile); save(); },
  save,
  /** Swap in a whole document (from the cloud). Does not count as a local change. */
  replace(next) { state = next; persist(); notify({ remote: true }); },
  /** Persist bookkeeping fields (owner, dirty) without triggering a sync. */
  mark(fields) { if (!state) return; Object.assign(state, fields); persist(); notify({ remote: true }); },
  reset() {
    state = null;
    try { localStorage.removeItem(KEY); } catch { /* ignore */ }
    notify();
  },
};
