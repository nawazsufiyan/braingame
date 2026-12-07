// Weekly league: the member's public identity (@username + display name) and the leaderboard.
// Scores are computed by the database from uploaded sessions (see the leaderboard migration);
// this module only reads them. weekPoints() mirrors the server rules for an on-device estimate.

import { useSyncExternalStore } from 'react';
import { supabase } from './supabase.js';
import { EXERCISES } from './catalog.js';
import { addDays, clamp, dateKey, startOfWeek } from './util.js';

// ---- scoring rules (keep in step with supabase/migrations/20261207000000_leaderboard.sql) ----
export const RULES = { daySets: 18, fullSets: 4, halfSets: 6, bonus: 100, emptyBonus: 30, secPerSet: 10 };
export const setPoints = (quality, load) => clamp(quality || 0, 0, 1) * (60 + 4 * clamp(load || 1, 1, 20));

/** Points this week from the sessions on this device: what the server will award once synced. */
export function weekPoints(state, now = new Date()) {
  const start = startOfWeek(now);
  const from = dateKey(start), to = dateKey(addDays(start, 6));
  const days = {};
  for (const s of state?.sessions || []) {
    if (s.date < from || s.date > to || String(s.id).startsWith('demo-')) continue;
    (days[s.date] ??= []).push(s);
  }
  let total = 0;
  for (const list of Object.values(days)) {
    list.sort((a, b) => a.ts - b.ts);
    let counted = 0, bonus = 0;
    const perStation = {};
    for (const s of list) {
      const max = Math.floor(Math.max(0, s.durationSec || 0) / RULES.secPerSet);
      (s.sets || []).forEach((set, i) => {
        if (i >= max || !EXERCISES[set.ex] || counted >= RULES.daySets) return;
        counted++;
        const k = (perStation[set.ex] = (perStation[set.ex] || 0) + 1);
        const weight = k <= RULES.fullSets ? 1 : k <= RULES.halfSets ? 0.5 : 0.25;
        total += Math.round(setPoints(set.quality, set.load) * weight);
      });
      if (s.completed && s.type !== 'open') bonus = Math.max(bonus, s.sets?.length ? RULES.bonus : RULES.emptyBonus);
    }
    total += bonus;
  }
  return total;
}

export const weekKey = (d = new Date()) => dateKey(startOfWeek(d));
export const lastWeekKey = (d = new Date()) => dateKey(addDays(startOfWeek(d), -7));
/** Next Monday 00:00 local time, when the weekly board starts over. */
export const nextReset = (d = new Date()) => addDays(startOfWeek(d), 7);

// ---- usernames ----
export const USERNAME_MIN = 3;
export const USERNAME_MAX = 20;
export const USERNAME_COOLDOWN_DAYS = 7;
const USERNAME_RE = /^[a-z][a-z0-9_]{2,19}$/;

/** What the username field accepts as you type: lowercase a-z, 0-9 and _, nothing else. */
export const cleanUsername = (v) => v.toLowerCase().replace(/[\s.-]+/g, '_').replace(/[^a-z0-9_]/g, '').slice(0, USERNAME_MAX);

/** Format problems that need no server round trip. */
export function usernameFormat(u) {
  if (!u) return 'empty';
  if (!/^[a-z]/.test(u)) return 'start';
  if (u.length < USERNAME_MIN) return 'short';
  return USERNAME_RE.test(u) ? null : 'invalid';
}

export const USERNAME_MESSAGES = {
  empty: 'Pick a username.',
  start: 'Start with a letter.',
  short: `At least ${USERNAME_MIN} characters.`,
  invalid: 'Use a–z, 0–9 and _ only.',
  reserved: 'That username is reserved.',
  taken: 'Already taken. Try another.',
  cooldown: 'You changed your username recently.',
  ok: 'Available',
  yours: 'This is your username.',
};

/** When the username can next change, or null if it can change now. */
export function usernameLockedUntil(p, now = Date.now()) {
  if (!p?.username_changed_at) return null;
  const at = new Date(p.username_changed_at).getTime();
  if (now - at < 15 * 60 * 1000) return null;                       // typo window
  const until = at + USERNAME_COOLDOWN_DAYS * 86400000;
  return until > now ? new Date(until) : null;
}

// ---- the member's player row ----
let player = null;          // { username, display_name, hidden, username_changed_at, ... } | null
let version = 0;
const listeners = new Set();
function setPlayer(next) { player = next; version++; listeners.forEach((fn) => fn()); }
const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

export function usePlayer() {
  useSyncExternalStore(subscribe, () => version);
  return player;
}

/** Fetch (creating on first sign-in) the member's player row. Never throws. */
export async function loadPlayer() {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('ensure_player');
  if (error) { console.warn('[league] player', error); return null; }
  const row = Array.isArray(data) ? data[0] : data;
  setPlayer(row || null);
  return row;
}

export function clearPlayer() { setPlayer(null); }

export async function checkUsername(u) {
  const { data, error } = await supabase.rpc('check_username', { p_username: u });
  if (error) throw error;
  return data;   // ok | yours | invalid | reserved | taken
}

/** Returns { ok, error?, next_change_at? }. */
export async function saveUsername(u) {
  const { data, error } = await supabase.rpc('set_username', { p_username: u });
  if (error) throw error;
  if (data?.ok) await loadPlayer();
  return data;
}

/** Display name and/or visibility; pass undefined to leave one unchanged. Returns { ok, error? }. */
export async function savePublicProfile({ displayName, hidden } = {}) {
  const { data, error } = await supabase.rpc('set_public_profile', {
    p_display_name: displayName ?? null,
    p_hidden: hidden ?? null,
  });
  if (error) throw error;
  if (data?.ok && player) setPlayer({ ...player, display_name: data.display_name, hidden: data.hidden });
  return data;
}

// ---- the board ----
const cache = new Map();    // week -> rows, so revisiting the tab paints instantly

export const cachedBoard = (week) => cache.get(week) || null;

export async function fetchBoard(week, limit = 50) {
  const { data, error } = await supabase.rpc('leaderboard', { p_week: week, p_limit: limit });
  if (error) throw error;
  cache.set(week, data || []);
  return data || [];
}

/** The member's own score row for a week (visible even when hidden from the board). */
export async function fetchMyWeek(week) {
  const { data, error } = await supabase.from('weekly_scores')
    .select('points, sets_counted, days_trained').eq('week_start', week).maybeSingle();
  if (error) throw error;
  return data || { points: 0, sets_counted: 0, days_trained: 0 };
}
