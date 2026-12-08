// The Arena: full-screen workout runner.
// An async runner walks the plan (intro -> 3-2-1 -> set -> verdict + rest -> ... -> summary) and drives
// React phases. Stations are imperative modules that mount into the play stage untouched.

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import CountUp from '../components/reactbits/CountUp/CountUp.jsx';
import { Icon, Glyph } from '../lib/icons.jsx';
import { useKeys } from '../lib/hooks.js';
import { until, wait, Aborted, fmtDur, mean } from '../core/util.js';
import { store } from '../core/store.js';
import { EXERCISES, ZONES, ZONE_IDS } from '../core/catalog.js';
import { applySet, recordSession, bsi, zoneStrength, verdictOf, streak, UP, DOWN } from '../core/progression.js';
import { loadForStep } from '../core/program.js';
import { audio, buzz } from '../core/audio.js';
import { haptic } from '../core/native.js';
import breathe from '../exercises/breathe.js';
import { PrimaryButton, Button, IconButton, ZoneChip, EASE, pad2 } from '../components/ui.jsx';
import { blurFx } from '../core/perf.js';

const MS_LABEL = { 'beat-keeper': 'Timing error' };
const phaseMotion = {
  get initial() { return { opacity: 0, y: 26, scale: 0.97, ...blurFx(10) }; },
  get animate() { return { opacity: 1, y: 0, scale: 1, ...blurFx(0), transition: { duration: 0.5, ease: EASE } }; },
  get exit() { return { opacity: 0, y: -14, scale: 0.98, ...blurFx(8), transition: { duration: 0.22 } }; },
};

export default function Arena({ plan, onClose }) {
  const [view, setView] = useState({ phase: 'boot' });
  const [hud, setHud] = useState({ say: '', count: '', progress: 0 });
  const [flash, setFlash] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const quit = useRef(new AbortController());
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    audio.unlock();
    document.body.classList.add('in-arena');
    run({ plan, signal: quit.current.signal, setView, setHud, setFlash })
      .catch((e) => { if (!(e instanceof Aborted)) console.error('[arena]', e); })
      .finally(() => { document.body.classList.remove('in-arena'); onClose(); });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const finished = view.phase === 'summary';
  useKeys({ escape: () => { if (!finished) setConfirm((c) => !c); } });

  const zc = view.zone ? ZONES[view.zone].color : '#D3C39F';
  return (
    <motion.div className={`arena is-${view.phase}`} style={{ '--zc': zc }}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
      <div className="arena__bg" aria-hidden="true" />
      <header className="ar-hud">
        {!finished && <IconButton icon="x" label="End session" onClick={() => setConfirm(true)} />}
        <div className="ar-hud__titles">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={view.title} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }}>
              <div className="ar-hud__name">{view.title}</div>
              <div className="ar-hud__sub">{view.subtitle}</div>
            </motion.div>
          </AnimatePresence>
        </div>
        {view.phase === 'play' && hud.count && <span className="ar-hud__count">{hud.count}</span>}
      </header>
      {view.phase === 'play' && (
        <>
          <div className="ar-prog"><motion.i animate={{ scaleX: hud.progress }} transition={{ duration: 0.4, ease: EASE }} /></div>
          <div className="ar-say" aria-live="polite">
            <AnimatePresence mode="wait" initial={false}>
              <motion.span key={hud.say} initial={{ opacity: 0, y: 6, ...blurFx(4) }} animate={{ opacity: 1, y: 0, ...blurFx(0) }} exit={{ opacity: 0, y: -6, ...blurFx(4) }} transition={{ duration: 0.18 }}>{hud.say}</motion.span>
            </AnimatePresence>
          </div>
        </>
      )}

      <AnimatePresence mode="wait">
        {view.phase === 'intro' && <Intro key={`intro-${view.ex.id}`} {...view} />}
        {view.phase === 'countdown' && <Countdown key={`cd-${view.key}`} n={view.n} />}
        {(view.phase === 'play' || view.phase === 'calm') && <Stage key={`stage-${view.key}`} onStage={view.onStage} calm={view.phase === 'calm'} />}
        {view.phase === 'rest' && <Rest key={`rest-${view.key}`} {...view} />}
        {view.phase === 'summary' && <Summary key="summary" {...view} />}
      </AnimatePresence>

      <AnimatePresence>
        {flash && (
          <motion.div key={flash.n} className={`ar-flash ${flash.ok ? 'is-ok' : 'is-no'}`} aria-hidden="true"
            initial={{ opacity: 1 }} animate={{ opacity: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.55 }} />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {confirm && !finished && (
          <motion.div className="ar-confirm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div className="ar-card" variants={phaseMotion} initial="initial" animate="animate" exit="exit">
              <h3 className="display">End the session?</h3>
              <p className="muted">Finished sets stay in your log. The set in progress is discarded.</p>
              <div className="btn-row">
                <Button variant="ghost" onClick={() => setConfirm(false)}>Keep training</Button>
                <Button variant="danger" onClick={() => { setConfirm(false); quit.current.abort(); }}>End session</Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ---------------------------------------------------------------- runner

async function run({ plan, signal, setView, setHud, setFlash }) {
  const state = store.state;
  const before = { bsi: bsi(state), zones: Object.fromEntries(ZONE_IDS.map((z) => [z, zoneStrength(state, z)])) };
  const log = { sets: [], prs: [], t0: Date.now() };
  const playable = plan.steps.filter((s) => s.ex !== 'breathe');
  const seen = new Set();
  let completed = false, fault = null, key = 0, flashes = 0;

  const ask = (v) => until(signal, (done) => setView({ ...v, done }));
  const mountStage = (v) => until(signal, (done) => setView({ ...v, key: ++key, onStage: done }));

  try {
    for (let i = 0; i < plan.steps.length; i++) {
      const step = plan.steps[i];
      if (step.ex === 'breathe') {
        const stage = await mountStage({ phase: 'calm', title: 'Recovery', subtitle: 'Box breathing · 4-4-4-4', zone: null });
        await breathe.run({ stage, signal, seconds: step.seconds });
        continue;
      }
      const ex = EXERCISES[step.ex];
      const load = loadForStep(state, step);
      const n = playable.indexOf(step) + 1;
      const head = { zone: ex.zone, title: ex.name, subtitle: `Set ${step.set}/${step.of} · Load ${pad2(load)}${step.deload ? ' · deload' : ''}` };

      if (!seen.has(ex.id)) {
        seen.add(ex.id);
        if (!plan.skipIntro) {
          await ask({ phase: 'intro', ex, step, load, zone: ex.zone, title: ZONES[ex.zone].name, subtitle: `Set ${pad2(n)} of ${pad2(playable.length)} this session` });
        }
      }

      key++;
      for (const c of [3, 2, 1]) {
        setView({ phase: 'countdown', n: c, key, ...head });
        audio.tick();
        await wait(560, signal);
      }
      audio.go();

      setHud({ say: 'Get ready', count: '', progress: 0 });
      const stage = await mountStage({ phase: 'play', ...head });
      const ctx = {
        stage, load, signal,
        rep: (done, total) => setHud((h) => ({ ...h, count: `${pad2(Math.min(done + 1, total))} / ${pad2(total)}`, progress: done / total })),
        say: (text) => setHud((h) => ({ ...h, say: text })),
        mark: (ok) => {
          if (ok) audio.good(); else audio.bad();
          buzz(ok);
          setFlash({ ok, n: ++flashes });
        },
      };
      const result = await ex.run(ctx);
      setHud((h) => ({ ...h, progress: 1 }));
      await wait(380, signal);

      const out = applySet(state, ex.id, load, result, { deload: step.deload });
      log.sets.push({ ex: ex.id, load, reps: result.reps, correct: result.correct, quality: out.quality, avgMs: result.avgMs ?? null, points: out.points, delta: out.delta, pr: out.pr });
      if (out.pr) log.prs.push({ ex: ex.id, load });
      store.save();
      if (out.delta > 0) audio.up();

      const next = plan.steps[i + 1];
      if (next) {
        await until(signal, (done, s) => {
          const t = setTimeout(done, step.rest * 1000);
          s.addEventListener('abort', () => clearTimeout(t), { once: true });
          setView({
            phase: 'rest', key: ++key, ex, result, out, next, seconds: step.rest, done,
            zone: ex.zone, title: ex.name, subtitle: `${pad2(n)} of ${pad2(playable.length)} sets complete`,
          });
        });
      }
    }
    completed = true;
  } catch (e) {
    if (!(e instanceof Aborted)) fault = e;
  }
  if (fault) console.error('[arena]', fault);
  if (!log.sets.length && !completed) return;

  const streakBefore = streak(state);
  const session = recordSession(state, plan, log, completed && !fault);
  store.save();
  if (session.completed) {
    audio.finish();
    if (streak(state) > streakBefore) setTimeout(() => haptic.streak(), 450);
  }
  await until(null, (done) => setView({
    phase: 'summary', session, before, plan, done, zone: null,
    title: 'Session summary', subtitle: new Date(session.ts).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }),
  }));
}

// ---------------------------------------------------------------- phases

const Spec = ({ label, value, wide }) => <div className={`spec${wide ? ' spec--wide' : ''}`}><small>{label}</small><b>{value}</b></div>;

function Intro({ ex, step, load, done }) {
  useKeys({ enter: () => done(), ' ': () => done() });
  const zone = ZONES[ex.zone];
  return (
    <motion.div className="ar-scroll" variants={phaseMotion} initial="initial" animate="animate" exit="exit">
      <div className="ar-card ar-intro">
        <div className="row-between"><ZoneChip zone={ex.zone} /><span className="eyebrow">{step.deload ? 'Deload set' : step.tag || zone.muscle}</span></div>
        <div className="station__head"><Glyph id={ex.id} size="xl" /><div><h2 className="display">{ex.name}</h2><p className="muted">{ex.skill}</p></div></div>
        <p className="lead">{ex.tagline}</p>
        <ol className="how">{ex.how.map((t) => <li key={t}>{t}</li>)}</ol>
        <div className="controls">
          <div className="touch-only"><Icon name="touch" />{ex.controls.touch}</div>
          <div className="keys-only"><Icon name="keyboard" />{ex.controls.keys}</div>
          {ex.needsAudio && <div><Icon name="headphones" />Turn your sound on. This station is played by ear.</div>}
        </div>
        <div className="specs">
          <Spec label="Dose" value={`${step.of} × ${ex.reps(load)}`} />
          <Spec label="Load" value={`${pad2(load)}${step.deload ? ' · deload' : ''}`} />
          <Spec label="At this load" value={ex.describe(load)} wide />
        </div>
        <div className="sticky-cta"><PrimaryButton plain block onClick={() => done()} kbd="Enter">Start set {step.set}<Icon name="arrow" size={17} /></PrimaryButton></div>
      </div>
    </motion.div>
  );
}

function Countdown({ n }) {
  return (
    <motion.div className="ar-countdown" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, scale: 1.1, ...blurFx(10), transition: { duration: 0.2 } }}>
      <span className="ar-countdown__halo" />
      <motion.svg className="ar-countdown__ring" viewBox="0 0 100 100" aria-hidden="true">
        <motion.circle cx="50" cy="50" r="47" pathLength="1" initial={{ pathLength: 1 }} animate={{ pathLength: (n - 1) / 3 }} transition={{ duration: 0.5, ease: EASE }} />
      </motion.svg>
      <AnimatePresence mode="popLayout">
        <motion.b key={n} className="ar-countdown__n"
          initial={{ opacity: 0, scale: 0.5, ...blurFx(14) }}
          animate={{ opacity: 1, scale: 1, ...blurFx(0), transition: { type: 'spring', stiffness: 320, damping: 22 } }}
          exit={{ opacity: 0, scale: 1.6, ...blurFx(14), transition: { duration: 0.25 } }}>{n}</motion.b>
      </AnimatePresence>
    </motion.div>
  );
}

/** Host element for a station. React renders no children here, so the station owns the DOM inside. */
function Stage({ onStage, calm }) {
  const ref = useRef(null);
  const fired = useRef(false);
  useLayoutEffect(() => {
    if (!fired.current && ref.current) { fired.current = true; onStage(ref.current); }
  }, [onStage]);
  return (
    <motion.div className={`ar-stage${calm ? ' ar-stage--calm' : ''}`} ref={ref}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.2 } }} transition={{ duration: 0.35 }} />
  );
}

function QualityMeter({ q }) {
  const pct = Math.round(q * 100);
  return (
    <div className="meter">
      <div className="meter__top"><span className="eyebrow">Set quality</span><b><CountUp to={pct} duration={0.9} />%</b></div>
      <div className="meter__track">
        <motion.i initial={{ scaleX: 0 }} animate={{ scaleX: Math.max(0.015, q) }} transition={{ duration: 1, ease: EASE, delay: 0.15 }} />
        <span className="meter__tick" style={{ left: `${DOWN * 100}%` }} />
        <span className="meter__tick" style={{ left: `${UP * 100}%` }} />
      </div>
      <div className="meter__legend"><span>Deload</span><span>Hold</span><span>Load up</span></div>
    </div>
  );
}

function Rest({ ex, result, out, next, seconds, done }) {
  useKeys({ enter: () => done(), ' ': () => done() });
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    const t0 = performance.now();
    const iv = setInterval(() => {
      const l = Math.max(0, seconds - Math.floor((performance.now() - t0) / 1000));
      setLeft((prev) => { if (l !== prev && l > 0 && l <= 3) audio.tick(); return l; });
    }, 200);
    return () => clearInterval(iv);
  }, [seconds]);
  const v = verdictOf(out);
  const nextEx = next.ex === 'breathe' ? null : EXERCISES[next.ex];
  return (
    <motion.div className="ar-scroll" variants={phaseMotion} initial="initial" animate="animate" exit="exit">
      <div className="ar-card ar-rest">
        <div className="verdict-row">
          <motion.div className={`verdict is-${v.kind}`} initial={{ opacity: 0, x: -14 }} animate={{ opacity: 1, x: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 24, delay: 0.1 }}>
            <span>{v.title}</span>
            {v.value != null && <><Icon name="arrow" size={22} /><b>{pad2(v.value)}</b></>}
          </motion.div>
          {out.pr && (
            <motion.span className="pr" initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 18, delay: 0.45 }}>
              <Icon name="trophy" size={13} />Personal record
            </motion.span>
          )}
        </div>
        <p className="muted">{v.note}</p>
        <QualityMeter q={out.quality} />
        <div className="specs">
          <Spec label="Reps" value={`${result.correct}/${result.reps}`} />
          {result.avgMs != null && <Spec label={MS_LABEL[ex.id] || 'Avg response'} value={`${Math.round(result.avgMs)} ms`} />}
          <Spec label="XP" value={`+${out.points}`} />
        </div>
        <div className="rest-row">
          <div className="rest-ring">
            <svg viewBox="0 0 60 60" aria-hidden="true">
              <circle cx="30" cy="30" r="26" className="rest-ring__track" />
              <motion.circle cx="30" cy="30" r="26" className="rest-ring__run" pathLength="1"
                initial={{ pathLength: 1 }} animate={{ pathLength: 0 }} transition={{ duration: seconds, ease: 'linear' }} />
            </svg>
            <b>{left}</b>
          </div>
          <div className="rest-next">
            <span className="eyebrow">Rest · next up</span>
            <b>{nextEx ? nextEx.name : 'Box breathing'}</b>
            {nextEx && <small>Set {next.set} of {next.of} · Load {pad2(loadForStep(store.state, next))}</small>}
          </div>
        </div>
        <div className="sticky-cta"><Button block onClick={() => done()} kbd="Enter">Skip rest</Button></div>
      </div>
    </motion.div>
  );
}

const list = { animate: { transition: { staggerChildren: 0.07, delayChildren: 0.25 } } };
const pop = { initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0, transition: { duration: 0.5, ease: EASE } } };

function Summary({ session, before, plan, done }) {
  useKeys({ enter: () => done() });
  const state = store.state;
  const after = bsi(state);
  const diff = after - before.bsi;
  const gains = ZONE_IDS.map((z) => ({ z, now: zoneStrength(state, z), d: zoneStrength(state, z) - before.zones[z] })).filter((g) => g.d !== 0);
  const quality = session.sets.length ? Math.round(mean(session.sets.map((s) => s.quality)) * 100) : null;
  const bestPr = {};
  for (const p of session.prs) bestPr[p.ex] = Math.max(bestPr[p.ex] || 0, p.load);
  const st = streak(state);
  const arrow = (d) => (d > 0 ? 'up' : d < 0 ? 'down' : 'hold');
  return (
    <motion.div className="ar-scroll" variants={phaseMotion} initial="initial" animate="animate" exit="exit">
      <motion.div className="ar-card ar-summary" variants={list} initial="initial" animate="animate">
        <motion.p className="eyebrow" variants={pop}>{session.completed ? 'Session complete' : 'Ended early · progress saved'}</motion.p>
        <motion.h2 className="display" variants={pop}>{plan.title}</motion.h2>
        <motion.div className="specs" variants={pop}>
          <Spec label="Time" value={fmtDur(session.durationSec)} />
          <Spec label="Sets" value={session.sets.length} />
          <Spec label="Reps" value={session.volume} />
          {quality != null && <Spec label="Quality" value={`${quality}%`} />}
          <Spec label="XP" value={`+${session.xp}`} />
        </motion.div>
        {session.sets.length > 0 && (
          <motion.div className="sum-bsi" variants={pop}>
            <div>
              <span className="eyebrow">Brain Strength Index</span>
              <div className="sum-bsi__num"><span className="was">{before.bsi}</span><Icon name="arrow" size={16} /><b><CountUp from={before.bsi} to={after} duration={1.6} delay={0.5} /></b></div>
            </div>
            <span className={`delta ${diff >= 0 ? 'is-pos' : 'is-neg'}`}>{diff >= 0 ? '+' : ''}{diff}</span>
            <span className="sum-streak"><Icon name="flame" size={15} />{st} day{st === 1 ? '' : 's'}</span>
          </motion.div>
        )}
        {gains.length > 0 && (
          <motion.div className="sum-zones" variants={pop}>
            {gains.map((g) => (
              <div key={g.z} className="sum-zone" style={{ '--zc': ZONES[g.z].color }}>
                <i className="dot" /><span>{ZONES[g.z].name}</span><b>{g.now}</b><em className={g.d > 0 ? 'is-pos' : 'is-neg'}>{g.d > 0 ? '+' : ''}{g.d}</em>
              </div>
            ))}
          </motion.div>
        )}
        {Object.keys(bestPr).length > 0 && (
          <motion.div className="sum-prs" variants={pop}>
            {Object.entries(bestPr).map(([id, l]) => <span key={id} className="pr"><Icon name="trophy" size={13} />{EXERCISES[id].name} · Load {pad2(l)}</span>)}
          </motion.div>
        )}
        {session.sets.length > 0 && (
          <motion.div className="sum-log" variants={pop}>
            {session.sets.map((s, i) => (
              <div key={i} className="sum-set">
                <Glyph id={s.ex} size="sm" />
                <span className="sum-set__name">{EXERCISES[s.ex].name}</span>
                <span className="mono-sm">L{pad2(s.load)}</span>
                <span className="mono-sm">{Math.round(s.quality * 100)}%</span>
                <span className={`verdict-ico is-${arrow(s.delta)}`}><Icon name={arrow(s.delta)} size={15} /></span>
              </div>
            ))}
          </motion.div>
        )}
        {!session.sets.length && <motion.p className="lead" variants={pop}>Recovery logged. Rest is part of the program, not a break from it.</motion.p>}
        <motion.div className="sticky-cta" variants={pop}><PrimaryButton plain block onClick={() => done()} kbd="Enter">Back to the club<Icon name="arrow" size={17} /></PrimaryButton></motion.div>
      </motion.div>
    </motion.div>
  );
}
