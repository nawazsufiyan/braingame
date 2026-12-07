// Sample history generator: simulates a few weeks of realistic training so charts and
// progression can be reviewed without grinding through sessions first.

import { addDays, dayKeyOf, clamp } from './util.js';
import { EXERCISES } from './catalog.js';
import { compile, loadForStep } from './program.js';
import { applySet, recordSession } from './progression.js';

export function seedDemo(state, days = 24) {
  state.sessions = [];
  state.exercises = {};
  state.xp = 0;
  const now = new Date();
  for (let d = days; d >= 1; d--) {
    const date = addDays(now, -d);
    date.setHours(19, 15, 0, 0);
    const key = dayKeyOf(date);
    if (key === 'sun' || Math.random() < 0.13) continue;       // rest day, or a skipped session
    const plan = compile(key, state, date);
    const log = { sets: [], prs: [], t0: date.getTime() };
    let seconds = 0;
    for (const step of plan.steps) {
      if (step.ex === 'breathe') { seconds += step.seconds; continue; }
      const ex = EXERCISES[step.ex];
      const load = loadForStep(state, step);
      const quality = clamp(0.97 - load * 0.022 + (Math.random() - 0.5) * 0.3, 0.3, 1);
      const reps = ex.reps(load);
      const result = { reps, correct: Math.round(reps * quality), quality };
      const out = applySet(state, ex.id, load, result, { deload: step.deload, date });
      log.sets.push({ ex: ex.id, load, reps, correct: result.correct, quality: out.quality, avgMs: null, points: out.points, delta: out.delta, pr: out.pr });
      if (out.pr) log.prs.push({ ex: ex.id, load });
      seconds += (ex.sec || 50) + (step.rest || 0);
    }
    const session = recordSession(state, plan, log, true, { date, durationSec: seconds });
    session.id = `demo-${session.id}`;   // sample history never counts toward the weekly league
  }
}
