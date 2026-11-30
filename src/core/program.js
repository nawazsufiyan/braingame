// The weekly split. Each day targets specific zones, like a push / pull / legs routine for the brain.
//
//   Mon  Memory & Focus          straight sets
//   Tue  Speed & Coordination    straight sets
//   Wed  Spatial & Logic         straight sets
//   Thu  Active Recovery         breathing + deload sets on your three weakest zones
//   Fri  Superset Friday         paired stations from contrasting zones, minimal rest
//   Sat  Full-Brain Circuit      one station per zone, run as rounds
//   Sun  Rest                    optional guided breathing

import { EXERCISES, ZONE_IDS, byZone } from './catalog.js';
import { exState, zoneStrength } from './progression.js';
import { weekNumber } from './util.js';

export const STRUCTURES = {
  straight: { label: 'Straight sets', note: 'Finish every set of a station before moving on. 20 s rest between sets.' },
  superset: { label: 'Supersets', note: 'Two stations from different zones back-to-back. Short rest inside the pair.' },
  circuit: { label: 'Circuit', note: 'One station per zone, then repeat the lap. The whole brain, one session.' },
  deload: { label: 'Deload', note: 'Breathing, then light sets at about 70% load on your weakest zones.' },
  rest: { label: 'Rest', note: 'No training. Adaptation happens between sessions, not during them.' },
};

export const WEEK = [
  {
    key: 'mon', day: 'Monday', title: 'Memory & Focus', structure: 'straight', zones: ['memory', 'focus'],
    note: 'Heavy day. Load working memory, then hold attention under interference.',
    blocks: [['flash-grid', 3], ['echo', 3], ['tracker', 2], ['color-clash', 2]],
  },
  {
    key: 'tue', day: 'Tuesday', title: 'Speed & Coordination', structure: 'straight', zones: ['speed', 'coord'],
    note: 'Fast-twitch day. Reaction time, precision, rhythm and two-hand independence.',
    blocks: [['quick-draw', 3], ['target-rush', 3], ['beat-keeper', 2], ['split-hands', 2]],
  },
  {
    key: 'wed', day: 'Wednesday', title: 'Spatial & Logic', structure: 'straight', zones: ['spatial', 'flex'],
    note: 'Reasoning day. Rotate shapes, hold routes, crack patterns, switch rules.',
    blocks: [['mirror-spin', 3], ['path-trace', 3], ['matrix', 2], ['rule-switch', 2]],
  },
  {
    key: 'thu', day: 'Thursday', title: 'Active Recovery', structure: 'deload', zones: [],
    note: 'Guided breathing, then light deload sets that target your three weakest zones.',
  },
  {
    key: 'fri', day: 'Friday', title: 'Superset Friday', structure: 'superset', zones: [...ZONE_IDS],
    note: 'Interleaving day. Paired stations force the brain to switch gears on the fly.',
    pairs: [['tracker', 'quick-draw'], ['path-trace', 'echo'], ['rule-switch', 'beat-keeper']],
  },
  {
    key: 'sat', day: 'Saturday', title: 'Full-Brain Circuit', structure: 'circuit', zones: [...ZONE_IDS],
    note: 'Every zone, one lap after another. Stations alternate each week.',
  },
  {
    key: 'sun', day: 'Sunday', title: 'Rest Day', structure: 'rest', zones: [],
    note: 'Sleep, walk, switch off. Optional two-minute breathing session.',
  },
];
export const DAY = Object.fromEntries(WEEK.map((d) => [d.key, d]));

/** The lowest-strength zones, and inside each one the weaker station. */
export function weakest(state, n = 3) {
  return ZONE_IDS
    .map((z, i) => ({ z, i, v: zoneStrength(state, z) }))
    .sort((a, b) => a.v - b.v || a.i - b.i)
    .slice(0, n)
    .map(({ z }) => byZone(z)
      .map((e, i) => ({ e, i, r: state.exercises[e.id]?.rating || 0 }))
      .sort((a, b) => a.r - b.r || a.i - b.i)[0].e.id);
}

/** Turn a day of the split into a flat list of steps the arena can run. */
export function compile(dayKey, state, now = new Date()) {
  const day = DAY[dayKey];
  const adj = (state.profile.intensity ?? 1) - 1;       // light -1, standard 0, intense +1
  const sets = (n) => Math.max(1, n + adj);
  const steps = [];

  if (day.structure === 'straight') {
    for (const [ex, n] of day.blocks) {
      for (let s = 1; s <= sets(n); s++) steps.push({ ex, set: s, of: sets(n), rest: 20 });
    }
  } else if (day.structure === 'superset') {
    const rounds = sets(2);
    for (const pair of day.pairs) {
      for (let r = 1; r <= rounds; r++) {
        pair.forEach((ex, i) => steps.push({ ex, set: r, of: rounds, rest: i === 0 ? 8 : 25, tag: 'Superset' }));
      }
    }
  } else if (day.structure === 'circuit') {
    const rounds = sets(2);
    const flip = weekNumber(now) % 2;
    const lap = ZONE_IDS.map((z) => byZone(z)[flip].id);
    for (let r = 1; r <= rounds; r++) {
      for (const ex of lap) steps.push({ ex, set: r, of: rounds, rest: 12, tag: `Lap ${r}` });
    }
  } else if (day.structure === 'deload') {
    steps.push({ ex: 'breathe', seconds: 60 });
    for (const ex of weakest(state)) steps.push({ ex, set: 1, of: 1, rest: 20, deload: true });
  } else {
    steps.push({ ex: 'breathe', seconds: 120 });
  }

  return { dayKey, title: day.title, structure: day.structure, steps, type: 'scheduled' };
}

/** One-station open-gym plan. */
export function openGymPlan(exId, load) {
  return {
    dayKey: null, title: `Open gym · ${EXERCISES[exId].name}`, structure: 'open', type: 'open',
    skipIntro: true,                       // the station sheet already explained the drill
    steps: [{ ex: exId, set: 1, of: 1, rest: 0, load }],
  };
}

export const loadForStep = (state, step) => {
  const working = exState(state, step.ex).load;
  if (step.load) return step.load;
  return step.deload ? Math.max(1, Math.round(working * 0.7)) : working;
};

/** Collapse steps into display rows: [{ ex, sets, reps, load, deload, seconds }] */
export function summarize(plan, state) {
  const rows = [];
  for (const step of plan.steps) {
    if (step.ex === 'breathe') { rows.push({ breathe: true, seconds: step.seconds }); continue; }
    let row = rows.find((r) => r.ex === step.ex);
    if (!row) {
      const load = loadForStep(state, step);
      row = { ex: step.ex, sets: 0, load, reps: EXERCISES[step.ex].reps(load), deload: !!step.deload };
      rows.push(row);
    }
    row.sets++;
  }
  return rows;
}

export function estimateMinutes(plan) {
  let sec = 0;
  for (const step of plan.steps) {
    sec += step.ex === 'breathe' ? step.seconds : (EXERCISES[step.ex].sec || 50) + (step.rest || 0) + 6;
  }
  return Math.max(1, Math.round(sec / 60));
}
