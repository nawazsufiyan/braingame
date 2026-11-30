import { h, wait, choice, pick, mean } from '../core/util.js';
import { timebar, speedScore, shapeSvg, PALETTE } from './kit.js';

// Each rule sorts the same object a different way. Left / right answers per rule:
const RULES = {
  color: { label: 'Colour', left: 'Amber', right: 'Blue', side: (s) => (s.color === 'amber' ? 'l' : 'r') },
  shape: { label: 'Shape', left: 'Round', right: 'Square', side: (s) => (s.shape === 'circle' ? 'l' : 'r') },
  size: { label: 'Size', left: 'Small', right: 'Big', side: (s) => (s.big ? 'r' : 'l') },
};

const cfg = (L) => ({
  rules: L >= 12 ? ['color', 'shape', 'size'] : ['color', 'shape'],
  switchP: Math.min(0.6, 0.25 + L * 0.02),
  limit: Math.max(900, 3000 - L * 105),
  hidden: L >= 9,
});

export default {
  id: 'rule-switch',
  name: 'Rule Switch',
  zone: 'flex',
  skill: 'Task switching',
  tagline: 'Sort by colour. Now by shape. The rule flips without warning.',
  how: [
    'The banner names the active rule: COLOUR or SHAPE (later also SIZE).',
    'Sort the object left or right by that rule only. Left = Amber / Round / Small. Right = Blue / Square / Big.',
    'From Load 9 the button labels disappear, so the mapping lives in your head.',
  ],
  controls: { touch: 'Tap left or right', keys: 'F or ← for left · J or → for right' },
  sec: 35,
  reps: () => 16,
  describe: (L) => {
    const c = cfg(L);
    return `${c.rules.length} rules · ${(c.limit / 1000).toFixed(1)} s${c.hidden ? ' · hidden labels' : ''}`;
  },

  async run(ctx) {
    const c = cfg(ctx.load);
    const total = 16;
    const cue = h('div.rs-cue');
    const card = h('div.rs-card');
    const lText = h('span'), rText = h('span');
    const left = h('button.ans', h('kbd', 'F'), lText);
    const right = h('button.ans', rText, h('kbd', 'J'));
    const bar = timebar();
    ctx.stage.replaceChildren(h('div.rs-wrap', cue, card, bar.el, h('div.ans-row', left, right)));
    ctx.say('Sort by the active rule');

    let rule = pick(c.rules);
    let correct = 0;
    const rts = [];
    for (let r = 0; r < total; r++) {
      ctx.rep(r, total);
      if (r > 0 && Math.random() < c.switchP) rule = pick(c.rules.filter((x) => x !== rule));
      const R = RULES[rule];
      const stim = { color: pick(['amber', 'sky']), shape: pick(['circle', 'square']), big: c.rules.includes('size') ? Math.random() < 0.5 : true };

      cue.textContent = R.label;
      cue.dataset.rule = rule;
      cue.classList.remove('pop');
      void cue.offsetWidth;
      cue.classList.add('pop');
      lText.textContent = c.hidden ? 'Left' : R.left;
      rText.textContent = c.hidden ? 'Right' : R.right;
      card.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true">${shapeSvg(stim.shape, 50, 50, stim.big ? 74 : 40, PALETTE[stim.color])}</svg>`;
      bar.start(c.limit);

      const res = await choice({
        options: [[left, 'l'], [right, 'r']],
        keys: { f: 'l', arrowleft: 'l', j: 'r', arrowright: 'r' },
        timeout: c.limit,
        signal: ctx.signal,
      });
      bar.stop();
      const ok = !res.timedOut && res.value === R.side(stim);
      if (ok) { correct++; rts.push(res.rt); }
      ctx.mark(ok);
      card.innerHTML = '';
      await wait(ok ? 240 : 560, ctx.signal);
    }
    ctx.rep(total, total);
    const avgMs = rts.length ? mean(rts) : null;
    const acc = correct / total;
    return { reps: total, correct, avgMs, quality: acc * (0.8 + 0.2 * speedScore(avgMs ?? c.limit, c.limit * 0.3, c.limit)) };
  },
};
