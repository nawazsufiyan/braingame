// Cloud sync. The app stays local-first: every change lands in localStorage instantly,
// then this module mirrors it to Supabase (debounced). Signing in pulls the member's
// data; a guest's on-device progress is merged into the account the first time.
//
// Tables (see supabase/migrations): profiles, station_progress, sessions, weekly_splits.

import { supabase } from './supabase.js';
import { store, blank } from './store.js';
import { EXERCISES, ZONE_IDS } from './catalog.js';
import { bsi, streak, zoneStrength, rankOf } from './progression.js';
import { dateKey, startOfWeek, dayKeyOf } from './util.js';
import { loadPlayer, clearPlayer } from './league.js';

const DEBOUNCE = 1200;

let uid = null;
let timer = null;
let inflight = null;
let bestStreak = 0;
const known = { sessions: new Map(), stations: new Set(), weeks: new Set() };

// ---- status, for the UI ----
let status = { state: 'off', at: null, error: null };   // off | syncing | synced | offline | error
const statusListeners = new Set();
function setStatus(next) {
  status = { ...status, ...next };
  statusListeners.forEach((fn) => fn());
}
export const syncStatus = {
  get: () => status,
  subscribe(fn) { statusListeners.add(fn); return () => statusListeners.delete(fn); },
};

// ---- mapping: app document <-> rows ----
const sig = (s) => `${!!s.completed}|${s.volume || 0}|${s.xp || 0}|${(s.sets || []).length}|${s.durationSec || 0}`;
const weekKey = (date) => dateKey(startOfWeek(new Date(`${date}T12:00:00`)));

function toRows(state) {
  const p = state.profile;
  const zones = Object.fromEntries(ZONE_IDS.map((z) => [z, zoneStrength(state, z)]));
  const st = streak(state);
  bestStreak = Math.max(bestStreak, st);
  const profile = {
    user_id: uid,
    display_name: (p.name || 'Athlete').slice(0, 40),
    member_id: p.memberId ?? null,
    plan: p.plan || 'monthly',
    base_load: p.baseLoad ?? 1,
    intensity: p.intensity ?? 1,
    settings: state.settings,
    xp: state.xp,
    bsi: bsi(state),
    rank: rankOf(state.xp).name,
    streak: st,
    best_streak: bestStreak,
    zone_strength: zones,
    joined_at: new Date(p.createdAt || Date.now()).toISOString(),
  };
  const stations = Object.entries(state.exercises).map(([id, e]) => ({
    user_id: uid,
    station_id: id,
    zone: EXERCISES[id]?.zone ?? null,
    load: e.load,
    rating: e.rating,
    best_load: e.bestLoad,
    best_points: e.bestPoints,
    best_ms: e.bestMs,
    sets: e.sets,
    last_trained: e.last,
  }));
  const sessions = state.sessions.map((s) => ({
    user_id: uid,
    id: s.id,
    date: s.date,
    started_at: new Date(s.ts).toISOString(),
    type: s.type,
    day_key: s.dayKey ?? null,
    title: s.title ?? null,
    completed: !!s.completed,
    duration_sec: s.durationSec || 0,
    volume: s.volume || 0,
    xp: s.xp || 0,
    bsi: s.bsi || 0,
    sets: s.sets || [],
    prs: s.prs || [],
  }));
  const weeks = {};
  for (const s of state.sessions) {
    const k = weekKey(s.date);
    const w = (weeks[k] ??= { user_id: uid, week_start: k, days_done: [], sessions: 0, volume: 0, xp: 0 });
    w.sessions += 1;
    w.volume += s.volume || 0;
    w.xp += s.xp || 0;
    if (s.completed && s.type !== 'open' && s.dayKey && !w.days_done.includes(s.dayKey)) w.days_done.push(s.dayKey);
  }
  return { profile, stations, sessions, weeks: Object.values(weeks) };
}

function fromRows({ profile, stations, sessions }) {
  const doc = blank({
    name: profile.display_name,
    baseLoad: profile.base_load,
    intensity: profile.intensity,
    plan: profile.plan,
    memberId: profile.member_id,
    createdAt: new Date(profile.joined_at).getTime(),
  });
  doc.settings = { ...doc.settings, ...(profile.settings || {}) };
  doc.xp = profile.xp;
  for (const r of stations) {
    doc.exercises[r.station_id] = {
      load: r.load, rating: r.rating, bestLoad: r.best_load, bestPoints: r.best_points,
      bestMs: r.best_ms, sets: r.sets, last: r.last_trained,
    };
  }
  doc.sessions = sessions.map((r) => ({
    id: r.id,
    date: r.date,
    ts: new Date(r.started_at).getTime(),
    type: r.type,
    dayKey: r.day_key ?? dayKeyOf(new Date(`${r.date}T12:00:00`)),
    title: r.title,
    completed: r.completed,
    durationSec: r.duration_sec,
    sets: r.sets,
    prs: r.prs,
    volume: r.volume,
    xp: r.xp,
    bsi: r.bsi,
  })).sort((a, b) => a.ts - b.ts);
  return doc;
}

/** Guest progress joins an existing account: union of sessions, the more-trained copy of each station. */
function merge(remote, local) {
  const out = structuredClone(remote);
  const ids = new Set(out.sessions.map((s) => s.id));
  for (const s of local.sessions) if (!ids.has(s.id)) out.sessions.push(s);
  out.sessions.sort((a, b) => a.ts - b.ts);
  for (const [id, e] of Object.entries(local.exercises)) {
    const r = out.exercises[id];
    if (!r || e.sets > r.sets) out.exercises[id] = e;
  }
  out.xp = Math.max(remote.xp, local.xp, out.sessions.reduce((t, s) => t + (s.xp || 0), 0));
  return out;
}

// ---- network ----
async function must(q) {
  const { data, error } = await q;
  if (error) throw error;
  return data;
}

async function pull() {
  const [profile, stations, sessions, weeks] = await Promise.all([
    must(supabase.from('profiles').select('*').eq('user_id', uid).maybeSingle()),
    must(supabase.from('station_progress').select('*').eq('user_id', uid)),
    must(supabase.from('sessions').select('*').eq('user_id', uid).order('started_at')),
    must(supabase.from('weekly_splits').select('week_start').eq('user_id', uid)),
  ]);
  return { profile, stations, sessions, weeks };
}

function remember(remote) {
  known.sessions = new Map(remote.sessions.map((r) => [r.id, sig({ completed: r.completed, volume: r.volume, xp: r.xp, sets: r.sets, durationSec: r.duration_sec })]));
  known.stations = new Set(remote.stations.map((r) => r.station_id));
  known.weeks = new Set(remote.weeks.map((r) => r.week_start));
  bestStreak = remote.profile?.best_streak || 0;
}

async function pushNow() {
  const state = store.state;
  if (!uid || !state?.profile) return;
  const rows = toRows(state);
  await must(supabase.from('profiles').upsert(rows.profile));

  const changed = rows.sessions.filter((r, i) => known.sessions.get(r.id) !== sig(state.sessions[i]));
  const localIds = new Set(state.sessions.map((s) => s.id));
  const goneSessions = [...known.sessions.keys()].filter((id) => !localIds.has(id));
  const goneStations = [...known.stations].filter((id) => !state.exercises[id]);
  const weekIds = new Set(rows.weeks.map((w) => w.week_start));
  const goneWeeks = [...known.weeks].filter((w) => !weekIds.has(w));

  await Promise.all([
    rows.stations.length && must(supabase.from('station_progress').upsert(rows.stations)),
    changed.length && must(supabase.from('sessions').upsert(changed)),
    rows.weeks.length && must(supabase.from('weekly_splits').upsert(rows.weeks)),
    goneSessions.length && must(supabase.from('sessions').delete().eq('user_id', uid).in('id', goneSessions)),
    goneStations.length && must(supabase.from('station_progress').delete().eq('user_id', uid).in('station_id', goneStations)),
    goneWeeks.length && must(supabase.from('weekly_splits').delete().eq('user_id', uid).in('week_start', goneWeeks)),
  ]);

  state.sessions.forEach((s) => known.sessions.set(s.id, sig(s)));
  goneSessions.forEach((id) => known.sessions.delete(id));
  known.stations = new Set(Object.keys(state.exercises));
  known.weeks = weekIds;
}

/** Push everything that changed. Serialised so two pushes never race. */
export async function flush() {
  clearTimeout(timer);
  if (!uid || !store.state?.profile) return;
  if (inflight) {
    await inflight;
    if (!store.state?.dirty) return;
  }
  if (!navigator.onLine) { setStatus({ state: 'offline' }); return; }
  setStatus({ state: 'syncing' });
  const owner = uid;
  inflight = pushNow()
    .then(() => {
      if (owner !== uid) return;
      store.mark({ dirty: false });
      setStatus({ state: 'synced', at: Date.now(), error: null });
    })
    .catch((error) => {
      console.warn('[sync]', error);
      setStatus({ state: navigator.onLine ? 'error' : 'offline', error: error.message || String(error) });
    })
    .finally(() => { inflight = null; });
  return inflight;
}

function schedule(info) {
  if (!uid || !info?.local || !store.state) return;
  store.state.owner = uid;
  clearTimeout(timer);
  timer = setTimeout(flush, DEBOUNCE);
}

let unsubscribe = null;
const onOnline = () => { if (store.state?.dirty) flush(); };
const onHide = () => { if (document.visibilityState === 'hidden' && store.state?.dirty) flush(); };

/**
 * Bind the local store to a signed-in member.
 * - account has data, device copy belongs to this member and has unsynced edits: device wins
 * - account has data, device copy is a guest's: merged
 * - account has data otherwise: account wins
 * - account is empty: the device copy (if any) is uploaded, otherwise onboarding runs
 */
export async function attach(user) {
  if (uid === user.id) return;
  detach();
  uid = user.id;
  setStatus({ state: 'syncing', error: null });
  let remote;
  try {
    remote = await pull();
  } catch (error) {
    // Offline or Supabase unreachable: keep training on the device copy if it is this member's.
    if (store.state && store.state.owner && store.state.owner !== uid) store.reset();
    bind();
    setStatus({ state: navigator.onLine ? 'error' : 'offline', error: error.message || String(error) });
    return;
  }
  if (uid !== user.id) return;
  remember(remote);
  loadPlayer();   // public @username for the weekly league (created on first sign-in)

  const local = store.state?.profile ? store.state : null;
  const mine = !!local && local.owner === uid;
  const guest = !!local && !local.owner;

  if (remote.profile) {
    const doc = fromRows(remote);
    if (mine && local.dirty) store.mark({});
    else if (guest) store.replace({ ...merge(doc, local), owner: uid, dirty: true });
    else store.replace({ ...doc, owner: uid, dirty: false });
  } else if (mine || guest) {
    store.replace({ ...local, owner: uid, dirty: true });
  } else {
    store.reset();
  }

  bind();
  if (store.state?.dirty) await flush();
  else setStatus({ state: 'synced', at: Date.now() });
}

function bind() {
  unsubscribe = store.subscribe(schedule);
  window.addEventListener('online', onOnline);
  document.addEventListener('visibilitychange', onHide);
}

export function detach() {
  clearTimeout(timer);
  unsubscribe?.();
  unsubscribe = null;
  window.removeEventListener('online', onOnline);
  document.removeEventListener('visibilitychange', onHide);
  uid = null;
  known.sessions.clear();
  known.stations.clear();
  known.weeks.clear();
  clearPlayer();
  setStatus({ state: 'off', at: null, error: null });
}

/** Delete every row this member owns (used by "Reset everything"). */
export async function wipe() {
  if (!uid) return;
  clearTimeout(timer);
  if (inflight) await inflight.catch(() => {});
  await Promise.all(['sessions', 'station_progress', 'weekly_splits'].map((t) => must(supabase.from(t).delete().eq('user_id', uid))));
  await must(supabase.from('profiles').delete().eq('user_id', uid));
  known.sessions.clear();
  known.stations.clear();
  known.weeks.clear();
}
