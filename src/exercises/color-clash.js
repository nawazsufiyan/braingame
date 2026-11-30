import { h, wait, choice, pick, shuffle, mean } from '../core/util.js';
import { timebar, speedScore, PALETTE } from './kit.js';

const COLORS = [
  { id: 'red', name: 'RED', hex: PALETTE.red },
  { id: 'blue', name: 'BLUE', hex: PALETTE.blue },
  { id: 'green', name: 'GREEN', hex: PALETTE.green },
  { id: 'yellow', name: 'YELLOW', hex: PALETTE.yellow },
];

const cfg = (L) => ({
  limit: Math.max(750, 2600 - L * 95),
  clash: Math.min(0.9, 0.5 + L * 0.03),
  shuffled: L >= 6,
  inked: L >= 11,
});

export default {
  id: 'color-clash',
  name: 'Color Clash',
  zone: 'focus',
  skill: 'Inhibition under interference',
  tagline: 'Name the ink, not the word. Your reading reflex is the enemy.',
  how: [
    'A colour word appears, printed in a different ink.',
    'Choose the colour of the INK. Ignore what the word says.',
    'From Load 6 the buttons shuffle. From Load 11 they lie about their own colour too.',
  ],
  controls: { touch: 'Tap the matching colour', keys: 'Keys 1 to 4, or D F J K' },
  sec: 40,
  reps: () => 16,
  describe: (L) => {
    const c = cfg(L);
    return `${(c.limit / 1000).toFixed(1)} s per word${c.inked ? ' · lying buttons' : c.shuffled ? ' · shuffling buttons' : ''}`;
  },

  async run(ctx) {
    const c = cfg(ctx.load);
    const total = 16;
    const word = h('div.cc-word');
    const bar = timebar();
    const btns = COLORS.map((_, i) => h('button.cc-btn', h('span.cc-label'), h('kbd', i + 1)));
    ctx.stage.replaceChildren(h('div.cc-wrap', word, bar.el, h('div.cc-row', btns)));
    ctx.say('Pick the ink colour');

    let correct = 0;
    const rts = [];
    let order = COLORS;
    const paint = () => {
      btns.forEach((b, i) => {
        const col = order[i];
        const label = b.firstChild;
        label.textContent = col.name;
        b.classList.toggle('inked', c.inked);
        if (c.inked) {
          b.style.background = '';
          label.style.color = pick(COLORS.filter((x) => x !== col)).hex;
        } else {
          b.style.background = col.hex;
          label.style.color = '#0B0D10';
        }
      });
    };
    paint();
    await wait(500, ctx.signal);

    for (let r = 0; r < total; r++) {
      ctx.rep(r, total);
      const ink = pick(COLORS);
      const text = Math.random() < c.clash ? pick(COLORS.filter((x) => x !== ink)) : ink;
      if (c.shuffled) order = shuffle(COLORS);
      paint();
      word.textContent = text.name;
      word.style.color = ink.hex;
      word.classList.remove('pop');
      void word.offsetWidth;
      word.classList.add('pop');
      bar.start(c.limit);

      const keys = {};
      ['1', '2', '3', '4'].forEach((k, i) => { keys[k] = order[i].id; });
      ['d', 'f', 'j', 'k'].forEach((k, i) => { keys[k] = order[i].id; });
      const res = await choice({ options: btns.map((b, i) => [b, order[i].id]), keys, timeout: c.limit, signal: ctx.signal });
      bar.stop();

      const ok = !res.timedOut && res.value === ink.id;
      if (ok) { correct++; rts.push(res.rt); }
      ctx.mark(ok);
      word.textContent = '';
      await wait(ok ? 260 : 520, ctx.signal);
    }
    ctx.rep(total, total);
    const avgMs = rts.length ? mean(rts) : null;
    const acc = correct / total;
    return { reps: total, correct, avgMs, quality: acc * (0.8 + 0.2 * speedScore(avgMs ?? c.limit, c.limit * 0.35, c.limit)) };
  },
};
