import { h, wait, until, pick, randInt } from '../core/util.js';
import { audio } from '../core/audio.js';

const cfg = (L) => ({
  size: L <= 4 ? 4 : L <= 11 ? 5 : 6,
  len: Math.min(4 + Math.floor((L - 1) * 0.6), 15),
  step: Math.max(170, 420 - L * 13),
  fading: L >= 8,
});

function genPath(size, len) {
  for (;;) {
    const path = [randInt(0, size * size - 1)];
    const used = new Set(path);
    while (path.length < len) {
      const cur = path.at(-1), x = cur % size, y = Math.floor(cur / size);
      const next = [[1, 0], [-1, 0], [0, 1], [0, -1]]
        .map(([dx, dy]) => [x + dx, y + dy])
        .filter(([a, b]) => a >= 0 && b >= 0 && a < size && b < size)
        .map(([a, b]) => b * size + a)
        .filter((i) => !used.has(i));
      if (!next.length) break;
      const n = pick(next);
      path.push(n);
      used.add(n);
    }
    if (path.length === len) return path;
  }
}

export default {
  id: 'path-trace',
  name: 'Path Trace',
  zone: 'spatial',
  skill: 'Spatial route memory',
  tagline: 'Watch the route run across the grid, then draw it back.',
  how: [
    'A route lights up cell by cell from the marked start.',
    'When it disappears, drag (or tap) through the same cells in order.',
    'From Load 8 the trail fades behind the head, so you only ever see one cell.',
  ],
  controls: { touch: 'Drag your finger along the route', keys: 'Click-drag or click each cell' },
  sec: 50,
  reps: () => 5,
  describe: (L) => { const c = cfg(L); return `${c.size}×${c.size} grid · ${c.len}-cell route${c.fading ? ' · fading trail' : ''}`; },

  async run(ctx) {
    const c = cfg(ctx.load);
    const total = 5;
    const tiles = Array.from({ length: c.size * c.size }, () => h('div.pt-cell'));
    const grid = h('div.pt-grid', { style: { '--n': c.size } }, tiles);
    ctx.stage.replaceChildren(grid);
    let correct = 0, partial = 0;

    for (let r = 0; r < total; r++) {
      ctx.rep(r, total);
      tiles.forEach((t) => { t.className = 'pt-cell'; });
      const path = genPath(c.size, c.len);
      ctx.say('Watch the route');
      await wait(600, ctx.signal);

      for (let i = 0; i < path.length; i++) {
        tiles[path[i]].classList.add('show');
        if (i === 0) tiles[path[i]].classList.add('start');
        audio.tone(300 + i * 28, 0.07, { type: 'triangle', gain: 0.07 });
        await wait(c.step, ctx.signal);
        if (c.fading && i > 0) tiles[path[i]].classList.remove('show');
      }
      await wait(c.fading ? 150 : 500, ctx.signal);
      tiles.forEach((t) => t.classList.remove('show'));
      tiles[path[0]].classList.add('traced');
      ctx.say(`Draw it back · ${c.len} cells`);

      // Start cell is pre-marked; the athlete continues from the second cell.
      const reached = await until(ctx.signal, (done, s) => {
        let k = 1, down = false;
        const cellAt = (e) => {
          const box = grid.getBoundingClientRect();
          const u = box.width / c.size;
          const fx = (e.clientX - box.left) / u, fy = (e.clientY - box.top) / u;
          const col = Math.floor(fx), row = Math.floor(fy);
          if (col < 0 || row < 0 || col >= c.size || row >= c.size) return -1;
          const ix = fx - col, iy = fy - row;
          if (ix < 0.14 || ix > 0.86 || iy < 0.14 || iy > 0.86) return -1;   // ignore cell edges while dragging
          return row * c.size + col;
        };
        const visit = (e) => {
          const i = cellAt(e);
          if (i < 0 || i === path[k - 1]) return;
          if (i === path[k]) {
            tiles[i].classList.add('traced');
            audio.tone(300 + k * 28, 0.06, { type: 'triangle', gain: 0.07 });
            k++;
            if (k === path.length) done(k);
          } else if (!path.slice(0, k).includes(i)) {       // re-touching the trail is harmless
            tiles[i].classList.add('wrong');
            done(k);
          }
        };
        grid.addEventListener('pointerdown', (e) => { e.preventDefault(); down = true; visit(e); }, { signal: s });
        grid.addEventListener('pointermove', (e) => {
          if (!down) return;
          const evs = e.getCoalescedEvents?.() ?? [];
          (evs.length ? evs : [e]).forEach(visit);            // coalesced points keep fast drags from skipping cells
        }, { signal: s });
        window.addEventListener('pointerup', () => { down = false; }, { signal: s });
        window.addEventListener('pointercancel', () => { down = false; }, { signal: s });
      });

      const ok = reached === path.length;
      if (ok) correct++;
      partial += (reached - 1) / (path.length - 1);
      ctx.mark(ok);
      ctx.say(ok ? 'Route locked' : `${reached - 1} of ${path.length - 1} steps`);
      if (!ok) path.forEach((i) => tiles[i].classList.add('answer'));
      await wait(ok ? 650 : 1300, ctx.signal);
    }
    ctx.rep(total, total);
    return { reps: total, correct, quality: 0.5 * (correct / total) + 0.5 * (partial / total) };
  },
};
