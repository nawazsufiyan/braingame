import { h, wait, choice, pick, shuffle, clamp, mean } from '../core/util.js';
import { timebar, speedScore, shapeSvg, PALETTE } from './kit.js';

const ATTRS = {
  shape: ['circle', 'square', 'triangle', 'diamond'],
  color: [PALETTE.amber, PALETTE.sky, PALETTE.pink, PALETTE.mint, PALETTE.violet],
  count: [1, 2, 3],
  fill: ['solid', 'outline', 'double'],
};
const NAMES = Object.keys(ATTRS);

const cfg = (L) => ({
  varying: L <= 3 ? 1 : L <= 8 ? 2 : L <= 14 ? 3 : 4,
  latinP: clamp(0.15 + L * 0.045, 0.15, 0.9),
  options: L < 6 ? 4 : 6,
  limit: Math.max(9000, 22000 - L * 650),
});

/** Build a 3x3 puzzle where each varying attribute follows its own rule across rows / columns. */
function generate(c) {
  const varying = new Set(shuffle(NAMES).slice(0, c.varying));
  const rules = {};
  for (const name of NAMES) {
    const vals = shuffle(ATTRS[name]).slice(0, 3);
    let mode = 'const';
    if (varying.has(name)) mode = Math.random() < c.latinP ? 'latin' : pick(['row', 'col']);
    rules[name] = { vals, mode, k: pick([1, 2]), o: pick([0, 1, 2]) };
  }
  const cell = (r, col) => {
    const out = {};
    for (const name of NAMES) {
      const { vals, mode, k, o } = rules[name];
      out[name] = mode === 'const' ? vals[0] : mode === 'row' ? vals[r] : mode === 'col' ? vals[col] : vals[(r * k + col + o) % 3];
    }
    return out;
  };
  const answer = cell(2, 2);
  const key = (x) => NAMES.map((n) => x[n]).join('|');
  const seen = new Set([key(answer)]);
  const options = [answer];
  const pool = [...varying, ...varying, ...NAMES];        // bias distractors toward the rules in play
  while (options.length < c.options) {
    const d = { ...answer };
    const n = pick(pool);
    d[n] = pick(rules[n].vals.filter((v) => v !== answer[n]));
    if (options.length > 2 && Math.random() < 0.35) {
      const n2 = pick(NAMES);
      d[n2] = pick(rules[n2].vals);
    }
    if (!seen.has(key(d))) { seen.add(key(d)); options.push(d); }
  }
  return { cell, options: shuffle(options), answer };
}

const LAYOUT = { 1: [[50, 50]], 2: [[30, 50], [70, 50]], 3: [[50, 30], [28, 70], [72, 70]] };
function draw(item) {
  const s = item.count === 1 ? 50 : 34;
  const body = LAYOUT[item.count].map(([x, y]) => shapeSvg(item.shape, x, y, s, item.color, item.fill)).join('');
  return `<svg viewBox="0 0 100 100" aria-hidden="true">${body}</svg>`;
}

export default {
  id: 'matrix',
  name: 'Matrix',
  zone: 'flex',
  skill: 'Pattern reasoning',
  tagline: 'Nine tiles, one missing. Crack the rule and fill the gap.',
  how: [
    'Every row and column follows hidden rules for shape, colour, count and fill.',
    'Work out what belongs in the empty corner and pick it from the tray.',
    'More load stacks more rules at once and adds near-miss options.',
  ],
  controls: { touch: 'Tap the missing tile', keys: 'Keys 1 to 6' },
  sec: 60,
  reps: () => 6,
  describe: (L) => { const c = cfg(L); return `${c.varying} rule${c.varying > 1 ? 's' : ''} at once · ${c.options} options · ${Math.round(c.limit / 1000)} s`; },

  async run(ctx) {
    const c = cfg(ctx.load);
    const total = 6;
    const grid = h('div.mx-grid');
    const tray = h('div.mx-tray', { style: { '--n': c.options / 2 } });
    const bar = timebar();
    ctx.stage.replaceChildren(h('div.mx-wrap', grid, bar.el, tray));
    ctx.say('Which tile completes the pattern?');

    let correct = 0;
    const rts = [];
    for (let r = 0; r < total; r++) {
      ctx.rep(r, total);
      const puzzle = generate(c);
      grid.replaceChildren();
      for (let i = 0; i < 9; i++) {
        const last = i === 8;
        grid.append(h(`div.mx-cell${last ? '.gap' : ''}`, last ? '?' : { html: draw(puzzle.cell(Math.floor(i / 3), i % 3)) }));
      }
      const btns = puzzle.options.map((o, i) => h('button.mx-opt', { html: draw(o) }, h('kbd', i + 1)));
      tray.replaceChildren(...btns);
      bar.start(c.limit);

      const keys = Object.fromEntries(puzzle.options.map((o, i) => [String(i + 1), o]));
      const res = await choice({ options: btns.map((b, i) => [b, puzzle.options[i]]), keys, timeout: c.limit, signal: ctx.signal });
      bar.stop();
      const ok = !res.timedOut && res.value === puzzle.answer;
      if (ok) { correct++; rts.push(res.rt); }
      btns[puzzle.options.indexOf(puzzle.answer)].classList.add('reveal');
      if (!ok && res.value) btns[puzzle.options.indexOf(res.value)].classList.add('wrong');
      grid.lastChild.innerHTML = draw(puzzle.answer);
      grid.lastChild.classList.add('filled');
      ctx.mark(ok);
      await wait(ok ? 700 : 1500, ctx.signal);
    }
    ctx.rep(total, total);
    const avgMs = rts.length ? mean(rts) : null;
    const acc = correct / total;
    return { reps: total, correct, avgMs, quality: acc * (0.88 + 0.12 * speedScore(avgMs ?? c.limit, c.limit * 0.25, c.limit)) };
  },
};
