import { h, wait, until, randInt, clamp, mean } from '../core/util.js';
import { audio } from '../core/audio.js';

const LEAD = 4;
const cfg = (L) => ({
  silent: L < 6 ? 4 : L < 12 ? 6 : 8,
  tol: Math.max(34, 96 - L * 3.2),               // mean timing error (ms) allowed for a clean rep
  bpm: L < 8 ? [84, 118] : [58, 148],             // slow and fast tempi are both harder to hold
});

export default {
  id: 'beat-keeper',
  name: 'Beat Keeper',
  zone: 'coord',
  skill: 'Internal timing',
  tagline: 'Catch the pulse, then carry it alone when the click goes silent.',
  how: [
    'Four clicks set the tempo. Tap along to lock in.',
    'The click drops out. Keep tapping at exactly the same pace.',
    'You are scored on how steady your silent beats stay, in milliseconds.',
  ],
  controls: { touch: 'Tap the pad on every beat', keys: 'Space on every beat' },
  needsAudio: true,
  sec: 50,
  reps: () => 4,
  describe: (L) => { const c = cfg(L); return `${c.silent} silent beats · ±${Math.round(c.tol)} ms tolerance · ${c.bpm[0]}–${c.bpm[1]} BPM`; },

  async run(ctx) {
    const c = cfg(ctx.load);
    const total = 4;
    const dots = h('div.bk-dots');
    const readout = h('div.bk-readout');
    const pad = h('button.bk-pad', h('span.bk-ring'), h('span.bk-label', 'Tap'), h('kbd', 'Space'));
    ctx.stage.replaceChildren(h('div.bk-wrap', dots, pad, readout));

    let clean = 0, qsum = 0;
    const errs = [];
    for (let r = 0; r < total; r++) {
      ctx.rep(r, total);
      const bpm = randInt(c.bpm[0], c.bpm[1]);
      const iv = 60000 / bpm;
      const marks = Array.from({ length: LEAD + c.silent }, (_, i) => h(`i${i >= LEAD ? '.solo' : ''}`));
      dots.replaceChildren(...marks);
      readout.textContent = `${bpm} BPM`;
      ctx.say('Lock in to the click');
      await wait(900, ctx.signal);

      const t0 = performance.now() + 150;
      const taps = [];
      const timers = [];
      for (let i = 0; i < LEAD; i++) {
        audio.tone(i === 0 ? 1320 : 990, 0.07, { type: 'square', gain: 0.12, at: (150 + i * iv) / 1000, force: true });
        timers.push(setTimeout(() => {
          marks[i].classList.add('on');
          pad.classList.remove('pulse');
          void pad.offsetWidth;
          pad.classList.add('pulse');
        }, 150 + i * iv));
      }
      timers.push(setTimeout(() => ctx.say('Keep it going'), 150 + (LEAD - 0.4) * iv));

      try {
        await until(ctx.signal, (done, s) => {
          const tap = (e) => {
            e.preventDefault();
            const now = performance.now();
            taps.push(now);
            audio.tone(620, 0.04, { type: 'triangle', gain: 0.1 });
            pad.classList.remove('hit');
            void pad.offsetWidth;
            pad.classList.add('hit');
            const beat = Math.round((now - t0) / iv);
            if (beat >= LEAD && beat < marks.length) marks[beat].classList.add('on');
          };
          pad.addEventListener('pointerdown', tap, { signal: s });
          window.addEventListener('keydown', (e) => { if (!e.repeat && (e.key === ' ' || e.key === 'Enter')) tap(e); }, { signal: s });
          const end = setTimeout(done, t0 - performance.now() + (LEAD + c.silent - 0.5) * iv);
          s.addEventListener('abort', () => clearTimeout(end), { once: true });
        });
      } finally {
        timers.forEach(clearTimeout);
      }

      // Score the silent beats. A constant offset (device / audio latency) is removed first,
      // so the score reflects tempo steadiness rather than hardware lag.
      const expected = Array.from({ length: c.silent }, (_, j) => t0 + (LEAD + j) * iv);
      const pool = taps.filter((x) => x > t0 + (LEAD - 0.5) * iv);     // lead-in taps are warm-up only
      const signed = expected.map((t) => {
        let bi = -1, bd = iv / 2;
        pool.forEach((x, i) => { if (Math.abs(x - t) < bd) { bd = Math.abs(x - t); bi = i; } });
        return bi < 0 ? null : pool.splice(bi, 1)[0] - t;
      });
      const got = signed.filter((x) => x != null);                       // in beat order
      const sorted = [...got].sort((x, y) => x - y);
      const offset = got.length ? clamp(sorted[Math.floor(sorted.length / 2)], -150, 150) : 0;
      const dev = mean(signed.map((x) => (x == null ? iv / 2 : Math.abs(x - offset)))) + pool.length * 4;
      const drift = got.length > 2 ? got.at(-1) - got[0] : 0;            // later and later = slowing down

      const q = clamp(1 - dev / (c.tol * 3), 0, 1);
      const ok = dev <= c.tol;
      if (ok) clean++;
      qsum += ok ? Math.max(q, 0.9) : q;
      errs.push(dev);
      readout.textContent = `±${Math.round(dev)} ms${drift > 45 ? ' · dragging' : drift < -45 ? ' · rushing' : ''}`;
      ctx.mark(ok);
      ctx.say(ok ? 'Steady' : got.length < c.silent / 2 ? 'You dropped the beat' : 'Loose timing');
      await wait(1300, ctx.signal);
    }
    ctx.rep(total, total);
    return { reps: total, correct: clean, avgMs: mean(errs), quality: qsum / total };
  },
};
