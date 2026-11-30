import { h, wait, choice, randInt } from '../core/util.js';
import { audio } from '../core/audio.js';

const NOTES = [261.63, 329.63, 392.0, 523.25, 659.25];   // C4 E4 G4 C5 E5

const cfg = (L) => {
  const blind = L >= 9;
  return {
    blind,
    len: blind ? 3 + Math.floor((L - 9) / 2) : 3 + Math.floor((L - 1) / 2),
    gap: Math.max(330, 640 - L * 16),
  };
};

export default {
  id: 'echo',
  name: 'Echo',
  zone: 'memory',
  skill: 'Auditory sequence memory',
  tagline: 'Hear the phrase. Play it back, note for note.',
  how: [
    'A short melody plays across five pads, low to high.',
    'When it stops, play the same notes back in the same order.',
    'From Load 9 the pads stop lighting up and you work by ear alone.',
  ],
  controls: { touch: 'Tap the pads', keys: 'Keys 1 to 5' },
  needsAudio: true,
  sec: 55,
  reps: () => 5,
  describe: (L) => { const c = cfg(L); return `${c.len} notes · ${c.blind ? 'sound only' : 'sound + light'}`; },

  async run(ctx) {
    const { blind, len, gap } = cfg(ctx.load);
    const total = 5;
    const pads = NOTES.map((_, i) => h('button.ec-pad', { style: { '--i': i }, 'aria-label': `Note ${i + 1}` }, h('kbd', i + 1)));
    const board = h('div.ec-board.locked', pads);
    ctx.stage.replaceChildren(board);

    const play = (i, visible) => {
      audio.tone(NOTES[i], 0.36, { type: 'triangle', gain: 0.2, force: true });
      if (!visible) return;
      pads[i].classList.add('on');
      setTimeout(() => pads[i].classList.remove('on'), 240);
    };
    const options = pads.map((p, i) => [p, i]);
    const keys = { 1: 0, 2: 1, 3: 2, 4: 3, 5: 4 };
    let correct = 0, partial = 0;

    for (let r = 0; r < total; r++) {
      ctx.rep(r, total);
      board.classList.add('locked');
      ctx.say(blind ? 'Listen closely' : 'Listen and watch');
      await wait(750, ctx.signal);

      const seq = [];
      while (seq.length < len) {
        const n = randInt(0, NOTES.length - 1);
        if (n !== seq.at(-1)) seq.push(n);
      }
      for (const n of seq) {
        play(n, !blind);
        await wait(gap, ctx.signal);
      }

      board.classList.remove('locked');
      ctx.say(`Play it back · ${len} notes`);
      let got = 0;
      for (const n of seq) {
        const { value } = await choice({ options, keys, signal: ctx.signal });
        play(value, true);
        if (value !== n) break;
        got++;
      }
      const ok = got === len;
      if (ok) correct++;
      partial += got / len;
      board.classList.add('locked');
      await wait(260, ctx.signal);
      ctx.mark(ok);
      ctx.say(ok ? 'Clean' : `Broke at note ${got + 1}`);
      await wait(ok ? 600 : 1000, ctx.signal);
    }
    ctx.rep(total, total);
    return { reps: total, correct, quality: 0.5 * (correct / total) + 0.5 * (partial / total) };
  },
};
