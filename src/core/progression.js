// Training science of the gym: load (difficulty), progressive overload, strength ratings, XP, streaks.

import { EXERCISES, ZONE_IDS, byZone } from './catalog.js';
import { clamp, dateKey, addDays, dayKeyOf, startOfWeek, DAY_KEYS, sum } from './util.js';

export const MAX_LOAD = 20;
export const UP = 0.85;    // set quality at or above this -> add load
export const DOWN = 0.55;  // set quality below this -> deload

export const RANKS = [
  { name: 'Rookie', xp: 0 },
  { name: 'Regular', xp: 3000 },
  { name: 'Athlete', xp: 12000 },
  { name: 'Elite', xp: 40000 },
  { name: 'Legend', xp: 120000 },
];

export function exState(state, id) {
  return (state.exercises[id] ??= {
    load: clamp(state.profile.baseLoad ?? 1, 1, MAX_LOAD),
    rating: 0, bestLoad: 0, bestPoints: 0, bestMs: null, sets: 0, last: null,
  });
}

/**
 * Apply one finished set. Returns the verdict shown to the athlete.
 * - quality (0..1) decides overload: up / hold / deload
 * - deload sets (active recovery) never move the working load or the rating
 * - sets played below the working load (open gym practice) cannot lower it
 */
export function applySet(state, exId, load, result, { deload = false, date = new Date() } = {}) {
  const ex = exState(state, exId);
  const quality = clamp(result.quality || 0, 0, 1);
  const points = Math.round(quality * (40 + load * 12));
  const practice = load < ex.load;
  let delta = 0;

  if (!deload && !practice) {
    if (quality >= UP) delta = ex.sets < 4 && quality >= 0.95 ? 2 : 1;   // fast calibration for new stations
    else if (quality < DOWN) delta = -1;
    const next = clamp(load + delta, 1, MAX_LOAD);
    delta = next - load;
    ex.load = next;
  }
  if (!deload) {
    const power = Math.round((load - 1 + quality) * 50);              // 0..1000
    ex.rating = ex.sets ? Math.round(ex.rating * 0.65 + power * 0.35) : power;
  }

  let pr = false;
  if (quality >= UP && load > ex.bestLoad) { ex.bestLoad = load; pr = true; }
  if (points > ex.bestPoints) ex.bestPoints = points;
  if (result.avgMs && (ex.bestMs == null || result.avgMs < ex.bestMs)) ex.bestMs = Math.round(result.avgMs);
  ex.sets += 1;
  ex.last = dateKey(date);

  return { quality, points, delta, pr, newLoad: ex.load, practice, deload };
}

export function recordSession(state, plan, log, completed, { date = new Date(), durationSec } = {}) {
  // Completion bonus rewards finishing a programmed session, not single open-gym sets.
  const bonus = !completed ? 0 : plan.type === 'open' ? 0 : log.sets.length ? 100 : 30;
  const points = sum(log.sets.map((s) => s.points)) + bonus;
  const session = {
    id: `${date.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
    date: dateKey(date),
    ts: date.getTime(),
    type: plan.type,          // scheduled | makeup | open | recovery
    dayKey: plan.dayKey,
    title: plan.title,
    completed,
    durationSec: durationSec ?? Math.round((Date.now() - log.t0) / 1000),
    sets: log.sets,
    prs: log.prs,
    volume: sum(log.sets.map((s) => s.reps)),
    xp: points,
    bsi: bsi(state),
  };
  state.sessions.push(session);
  state.xp += points;
  return session;
}

// ---- derived metrics ----

/** Zone strength 0..1000: mean rating of its stations (untrained stations count as zero). */
export function zoneStrength(state, zoneId) {
  const list = byZone(zoneId);
  return Math.round(sum(list.map((e) => state.exercises[e.id]?.rating || 0)) / list.length);
}

/** Brain Strength Index: the mean of all six zones. Neglecting a zone drags it down. */
export function bsi(state) {
  return Math.round(sum(ZONE_IDS.map((z) => zoneStrength(state, z))) / ZONE_IDS.length);
}

export function rankOf(xp) {
  let i = 0;
  while (i < RANKS.length - 1 && xp >= RANKS[i + 1].xp) i++;
  const cur = RANKS[i], next = RANKS[i + 1] || null;
  return { ...cur, index: i, next, progress: next ? (xp - cur.xp) / (next.xp - cur.xp) : 1 };
}

/** Consecutive training days. Sunday is a programmed rest day, so it never breaks a streak. */
export function streak(state, now = new Date()) {
  const days = new Set(state.sessions.filter((s) => s.completed).map((s) => s.date));
  let d = new Date(now);
  if (!days.has(dateKey(d))) d = addDays(d, -1);   // not trained yet today: streak is still alive
  let n = 0;
  for (let i = 0; i < 730; i++) {
    if (days.has(dateKey(d))) n++;
    else if (dayKeyOf(d) !== 'sun') break;
    d = addDays(d, -1);
  }
  return n;
}

/** Mon..Sun of the current week with completion flags. */
export function weekStatus(state, now = new Date()) {
  const start = startOfWeek(now);
  const todayK = dateKey(now);
  const from = dateKey(start), to = dateKey(addDays(start, 6));
  const inWeek = state.sessions.filter((s) => s.completed && s.type !== 'open' && s.date >= from && s.date <= to);
  return DAY_KEYS.map((key, i) => {
    const date = addDays(start, i);
    const k = dateKey(date);
    return {
      key, date, dateKey: k,
      isToday: k === todayK,
      isPast: k < todayK,
      rest: key === 'sun',
      done: inWeek.some((s) => s.dayKey === key),
    };
  });
}

export function totals(state) {
  const done = state.sessions;
  return {
    sessions: done.filter((s) => s.completed).length,
    volume: sum(done.map((s) => s.volume)),
    minutes: Math.round(sum(done.map((s) => s.durationSec)) / 60),
    sets: sum(done.map((s) => s.sets.length)),
  };
}

export const verdictOf = (out) => {
  if (out.deload) return { kind: 'hold', title: 'Recovery set', value: null, note: 'Deload work. Your working load is untouched.' };
  if (out.practice) return { kind: 'hold', title: 'Practice set', value: null, note: 'Below your working load, so nothing changes.' };
  if (out.delta > 0) return { kind: 'up', title: 'Load up', value: out.newLoad, note: 'Clean set. More weight on the bar next time.' };
  if (out.delta < 0) return { kind: 'down', title: 'Deload', value: out.newLoad, note: 'Too heavy today. Drop the load and rebuild form.' };
  return { kind: 'hold', title: 'Hold', value: out.newLoad, note: 'Solid work. Own this load before adding more.' };
};

export { EXERCISES };
