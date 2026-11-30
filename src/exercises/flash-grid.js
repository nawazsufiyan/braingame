import { h, wait, until, shuffle } from '../core/util.js';
import { audio } from '../core/audio.js';

const cfg = (L) => {
  const size = L <= 2 ? 3 : L <= 7 ? 4 : L <= 13 ? 5 : 6;
  return {
    size,
    cells: Math.min(3 + Math.floor((L - 1) * 0.65), Math.floor(size * size * 0.5)),
    show: Math.max(650, 1500 - L * 45),
  };
};

export default {
  id: 'flash-grid',
  name: 'Flash Grid',
  zone: 'memory',
  skill: 'Visual working memory',
  tagline: 'A pattern flashes. Rebuild it from memory.',
  how: [
    'Cells light up for about a second, then go dark.',
    'Tap every cell that was lit. Order does not matter.',
    'More load means a bigger grid, more cells and a shorter flash.',
  ],
  controls: { touch: 'Tap the cells', keys: 'Click the cells' },
  sec: 45,
  reps: () => 6,
  describe: (L) => { const c = cfg(L); return `${c.size}×${c.size} grid · ${c.cells} cells · ${(c.show / 1000).toFixed(1)} s flash`; },

  async run(ctx) {
    const { size, cells, show } = cfg(ctx.load);
    const total = 6;
    const tiles = Array.from({ length: size * size }, (_, i) => h('button.fg-cell', { 'data-i': i, 'aria-label': `Cell ${i + 1}` }));
    const grid = h('div.fg-grid.locked', { style: { '--n': size } }, tiles);
    ctx.stage.replaceChildren(grid);
    let correct = 0, partial = 0;

    for (let r = 0; r < total; r++) {
      ctx.rep(r, total);
      tiles.forEach((t) => { t.className = 'fg-cell'; });
      grid.classList.add('locked');
      ctx.say('Memorise');
      await wait(550, ctx.signal);

      const target = new Set(shuffle(tiles.map((_, i) => i)).slice(0, cells));
      target.forEach((i) => tiles[i].classList.add('lit'));
      await wait(show, ctx.signal);
      target.forEach((i) => tiles[i].classList.remove('lit'));
      await wait(220, ctx.signal);

      grid.classList.remove('locked');
      ctx.say(`Rebuild · ${cells} cells`);
      const picked = await until(ctx.signal, (done, s) => {
        const set = new Set();
        grid.addEventListener('pointerdown', (e) => {
          const t = e.target.closest('.fg-cell');
          if (!t) return;
          e.preventDefault();
          const i = +t.dataset.i;
          if (set.has(i)) { set.delete(i); t.classList.remove('picked'); }
          else { set.add(i); t.classList.add('picked'); audio.tap(); }
          if (set.size === cells) done(set);
        }, { signal: s });
      });

      grid.classList.add('locked');
      let hits = 0;
      tiles.forEach((t, i) => {
        t.classList.remove('picked');
        if (target.has(i) && picked.has(i)) { t.classList.add('hit'); hits++; }
        else if (picked.has(i)) t.classList.add('miss');
        else if (target.has(i)) t.classList.add('ghost');
      });
      const ok = hits === cells;
      if (ok) correct++;
      partial += hits / cells;
      ctx.mark(ok);
      ctx.say(ok ? 'Perfect' : `${hits} of ${cells}`);
      await wait(ok ? 650 : 1200, ctx.signal);
    }
    ctx.rep(total, total);
    return { reps: total, correct, quality: 0.5 * (correct / total) + 0.5 * (partial / total) };
  },
};
