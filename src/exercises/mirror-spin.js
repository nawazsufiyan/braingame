import { h, wait, choice, pick, mean } from '../core/util.js';
import { timebar, speedScore } from './kit.js';

const cfg = (L) => ({
  cells: L <= 3 ? 4 : L <= 8 ? 5 : L <= 14 ? 6 : 7,
  stepDeg: L < 6 ? 90 : L < 12 ? 45 : 15,
  both: L >= 10,
  limit: Math.max(3500, 9000 - L * 280),
});

// ---- polyomino generation: only shapes whose mirror image is genuinely different ----
const norm = (cells) => {
  const mx = Math.min(...cells.map((c) => c[0])), my = Math.min(...cells.map((c) => c[1]));
  return cells.map(([x, y]) => [x - mx, y - my]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
};
const sig = (cells) => norm(cells).map((c) => c.join(',')).join(';');
const rot = (cells) => cells.map(([x, y]) => [-y, x]);
const mir = (cells) => cells.map(([x, y]) => [-x, y]);

function isChiral(cells) {
  const m = sig(mir(cells));
  let r = cells;
  for (let i = 0; i < 4; i++) {
    if (sig(r) === m) return false;
    r = rot(r);
  }
  return true;
}

function genShape(n) {
  for (;;) {
    const cells = [[0, 0]];
    const seen = new Set(['0,0']);
    while (cells.length < n) {
      const [x, y] = pick(cells);
      const [dx, dy] = pick([[1, 0], [-1, 0], [0, 1], [0, -1]]);
      const k = `${x + dx},${y + dy}`;
      if (!seen.has(k)) { seen.add(k); cells.push([x + dx, y + dy]); }
    }
    const shape = norm(cells);
    const w = Math.max(...shape.map((c) => c[0])) + 1, ht = Math.max(...shape.map((c) => c[1])) + 1;
    if (Math.max(w, ht) <= 4 && isChiral(shape)) return shape;
  }
}

function render(shape, angle, mirrored) {
  const w = Math.max(...shape.map((c) => c[0])) + 1, ht = Math.max(...shape.map((c) => c[1])) + 1;
  const u = 104 / Math.hypot(w, ht);
  const rects = shape.map(([x, y]) =>
    `<rect x="${(x - w / 2) * u}" y="${(y - ht / 2) * u}" width="${u}" height="${u}" rx="${u * 0.14}"/>`).join('');
  return `<svg viewBox="-60 -60 120 120" aria-hidden="true"><g class="ms-shape" transform="rotate(${angle}) scale(${mirrored ? -1 : 1} 1)">${rects}</g></svg>`;
}

export default {
  id: 'mirror-spin',
  name: 'Mirror Spin',
  zone: 'spatial',
  skill: 'Mental rotation',
  tagline: 'Same shape turned around, or its mirror twin? Rotate it in your head.',
  how: [
    'Two shapes appear. The right one has been rotated.',
    'Decide: is it the SAME shape, or a MIRRORED copy?',
    'More load means bigger shapes, awkward angles and less time.',
  ],
  controls: { touch: 'Tap Same or Mirrored', keys: 'S or ← for Same · M or → for Mirrored' },
  sec: 45,
  reps: () => 10,
  describe: (L) => { const c = cfg(L); return `${c.cells}-block shapes · ${c.stepDeg}° turns · ${(c.limit / 1000).toFixed(1)} s`; },

  async run(ctx) {
    const c = cfg(ctx.load);
    const total = 10;
    const a = h('div.ms-card'), b = h('div.ms-card');
    const same = h('button.ans', h('span', 'Same'), h('kbd', 'S'));
    const flip = h('button.ans', h('span', 'Mirrored'), h('kbd', 'M'));
    const bar = timebar();
    ctx.stage.replaceChildren(h('div.ms-wrap', h('div.ms-pair', a, b), bar.el, h('div.ans-row', same, flip)));
    ctx.say('Same or mirrored?');

    let correct = 0;
    const rts = [];
    const turns = 360 / c.stepDeg;
    for (let r = 0; r < total; r++) {
      ctx.rep(r, total);
      const shape = genShape(c.cells);
      const mirrored = Math.random() < 0.5;
      const base = c.both ? Math.floor(Math.random() * turns) * c.stepDeg : 0;
      const delta = (1 + Math.floor(Math.random() * (turns - 1))) * c.stepDeg;
      a.innerHTML = render(shape, base, false);
      b.innerHTML = render(shape, base + delta, mirrored);
      bar.start(c.limit);

      const res = await choice({
        options: [[same, false], [flip, true]],
        keys: { s: false, arrowleft: false, m: true, arrowright: true },
        timeout: c.limit,
        signal: ctx.signal,
      });
      bar.stop();
      const ok = !res.timedOut && res.value === mirrored;
      if (ok) { correct++; rts.push(res.rt); }
      (mirrored ? flip : same).classList.add('reveal');
      ctx.mark(ok);
      await wait(ok ? 350 : 800, ctx.signal);
      same.classList.remove('reveal');
      flip.classList.remove('reveal');
      a.innerHTML = '';
      b.innerHTML = '';
      await wait(160, ctx.signal);
    }
    ctx.rep(total, total);
    const avgMs = rts.length ? mean(rts) : null;
    const acc = correct / total;
    return { reps: total, correct, avgMs, quality: acc * (0.82 + 0.18 * speedScore(avgMs ?? c.limit, c.limit * 0.3, c.limit)) };
  },
};
