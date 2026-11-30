import { h, wait, until, rand, clamp, mean } from '../core/util.js';
import { audio } from '../core/audio.js';
import { speedScore } from './kit.js';

const cfg = (L) => ({
  life: Math.max(520, 1700 - L * 60),
  size: Math.max(40, 86 - L * 2.4),
  decoy: L >= 5 ? Math.min(0.3, 0.08 + (L - 5) * 0.015) : 0,
});

export default {
  id: 'target-rush',
  name: 'Target Rush',
  zone: 'speed',
  skill: 'Visual search & aiming speed',
  tagline: 'Targets blink in and out. Find them, hit them, waste nothing.',
  how: [
    'A target appears somewhere on the field and starts to shrink.',
    'Hit it before it vanishes. Stray taps on empty space cost you.',
    'From Load 5 crossed-out decoys appear. Leave those alone.',
  ],
  controls: { touch: 'Tap the targets', keys: 'Click the targets' },
  sec: 35,
  reps: () => 20,
  describe: (L) => {
    const c = cfg(L);
    return `${Math.round(c.size)} px targets · ${(c.life / 1000).toFixed(2)} s each${c.decoy ? ' · decoys' : ''}`;
  },

  async run(ctx) {
    const c = cfg(ctx.load);
    const total = 20;
    const field = h('div.tr-field');
    ctx.stage.replaceChildren(field);
    ctx.say(c.decoy ? 'Hit the targets · skip the crossed decoys' : 'Hit every target');
    await wait(60, ctx.signal);

    const W = field.clientWidth, H = field.clientHeight;
    const half = c.size / 2;
    const minJump = Math.hypot(W, H) * 0.22;
    let last = { x: W / 2, y: H / 2 };
    let correct = 0, strays = 0;
    const rts = [];

    for (let r = 0; r < total; r++) {
      ctx.rep(r, total);
      await wait(rand(180, 420), ctx.signal);
      const decoy = Math.random() < c.decoy;
      let pos, tries = 0;
      do {
        pos = { x: rand(half + 6, W - half - 6), y: rand(half + 6, H - half - 6) };
      } while (Math.hypot(pos.x - last.x, pos.y - last.y) < minJump && tries++ < 30);
      last = pos;

      const life = decoy ? Math.min(c.life, 900) : c.life;
      const target = h(`div.tr-target${decoy ? '.decoy' : ''}`, {
        style: { left: `${pos.x}px`, top: `${pos.y}px`, width: `${c.size}px`, height: `${c.size}px`, '--life': `${life}ms` },
      });
      field.append(target);

      const res = await until(ctx.signal, (done, s) => {
        const t0 = performance.now();
        const timer = setTimeout(() => done({ hit: false }), life);
        s.addEventListener('abort', () => clearTimeout(timer), { once: true });
        field.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          const box = field.getBoundingClientRect();
          const d = Math.hypot(e.clientX - box.left - pos.x, e.clientY - box.top - pos.y);
          if (d <= half + 10) done({ hit: true, rt: performance.now() - t0 });
          else {
            strays++;
            field.classList.remove('stray');
            void field.offsetWidth;
            field.classList.add('stray');
          }
        }, { signal: s });
      });

      const ok = decoy ? !res.hit : res.hit;
      if (ok) correct++;
      if (res.hit && !decoy) { rts.push(res.rt); audio.tap(); }
      if (!ok) ctx.mark(false);
      target.classList.add(res.hit ? 'pop' : 'fade');
      setTimeout(() => target.remove(), 180);
    }
    ctx.rep(total, total);
    const avgMs = rts.length ? mean(rts) : null;
    const acc = clamp(correct / total - strays * 0.02, 0, 1);
    return { reps: total, correct, avgMs, quality: acc * (0.75 + 0.25 * speedScore(avgMs ?? c.life, 380, c.life)) };
  },
};
