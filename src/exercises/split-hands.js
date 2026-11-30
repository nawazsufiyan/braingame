import { h, wait, choice, pick, rand, clamp } from '../core/util.js';
import { audio } from '../core/audio.js';
import { shapeSvg, PALETTE } from './kit.js';

const SHAPES = ['circle', 'square', 'triangle'];
const COLORS = ['amber', 'sky', 'pink'];

const cfg = (L) => ({
  interval: Math.max(640, 1500 - L * 46),
  dual: L >= 7,          // left hand sorts by colour, right hand by shape
});

export default {
  id: 'split-hands',
  name: 'Split Hands',
  zone: 'coord',
  skill: 'Two-hand independence',
  tagline: 'Two streams, two rules, two hands. Run them at the same time.',
  how: [
    'Each side shows its own stream of shapes at its own pace.',
    'LEFT hand: tap only when the left side shows a CIRCLE. RIGHT hand: tap only for a SQUARE.',
    'From Load 7 the left rule becomes a colour (AMBER) while the right stays a shape.',
  ],
  controls: { touch: 'Left thumb on the left pad, right thumb on the right pad', keys: 'F = left hand · J = right hand' },
  sec: 30,
  reps: () => 28,
  describe: (L) => { const c = cfg(L); return `${(c.interval / 1000).toFixed(2)} s per shape · ${c.dual ? 'colour vs shape rules' : 'shape rules'}`; },

  async run(ctx) {
    const c = cfg(ctx.load);
    const perSide = 14;
    const stats = { hits: 0, targets: 0, false: 0, lures: 0, done: 0 };

    const makeSide = (side, ruleText, keyName) => {
      const view = h('div.sh-view');
      const pad = h('button.sh-pad', h('span', side === 'l' ? 'Left' : 'Right'), h('kbd', keyName));
      const el = h(`div.sh-side.${side}`, h('div.sh-rule', ruleText), view, pad);
      return { el, view, pad };
    };
    const L = makeSide('l', c.dual ? 'Tap for AMBER' : 'Tap for CIRCLE', 'F');
    const R = makeSide('r', 'Tap for SQUARE', 'J');
    ctx.stage.replaceChildren(h('div.sh-wrap', L.el, R.el));
    ctx.say('Both hands, independent rules');

    const flash = (side, cls) => {
      side.el.classList.remove('good', 'bad');
      void side.el.offsetWidth;
      side.el.classList.add(cls);
    };

    const runSide = async (side, key, isTarget, makeStim, interval) => {
      await wait(rand(500, 1100), ctx.signal);
      for (let i = 0; i < perSide; i++) {
        const t0 = performance.now();
        const wantTarget = Math.random() < 0.42;
        let stim;
        do { stim = makeStim(); } while (isTarget(stim) !== wantTarget);
        side.view.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true">${shapeSvg(stim.shape, 50, 50, 64, stim.color)}</svg>`;

        const res = await choice({ options: [[side.pad, 1]], keys: { [key]: 1 }, timeout: interval * 0.66, signal: ctx.signal });
        side.view.innerHTML = '';
        if (wantTarget) stats.targets++; else stats.lures++;
        if (!res.timedOut) {
          if (wantTarget) { stats.hits++; flash(side, 'good'); audio.tap(); }
          else { stats.false++; flash(side, 'bad'); ctx.mark(false); }
        } else if (wantTarget) {
          flash(side, 'bad');
          ctx.mark(false);
        }
        ctx.rep(++stats.done, perSide * 2);
        await wait(Math.max(120, interval - (performance.now() - t0)), ctx.signal);
      }
    };

    const plain = () => ({ shape: pick(SHAPES), color: '#E6EAF0' });
    const coloured = () => { const col = pick(COLORS); return { shape: pick(SHAPES), color: PALETTE[col], col }; };
    const make = c.dual ? coloured : plain;

    ctx.rep(0, perSide * 2);
    await Promise.all([      // the two streams run concurrently at different tempos
      runSide(L, 'f', c.dual ? (s) => s.col === 'amber' : (s) => s.shape === 'circle', make, c.interval),
      runSide(R, 'j', (s) => s.shape === 'square', make, c.interval * 1.17),
    ]);

    const hitRate = stats.targets ? stats.hits / stats.targets : 1;
    const faRate = stats.lures ? stats.false / stats.lures : 0;
    const correct = stats.hits + (stats.lures - stats.false);
    return { reps: perSide * 2, correct, quality: clamp(hitRate - faRate, 0, 1) };
  },
};
