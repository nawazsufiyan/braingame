import { h, wait, choice, pick, rand, mean } from '../core/util.js';
import { audio } from '../core/audio.js';
import { speedScore } from './kit.js';

const cfg = (L) => ({
  limit: Math.max(380, 900 - L * 26),
  decoy: L < 3 ? 0 : Math.min(0.35, 0.1 + L * 0.015),
  sided: L >= 8,
});

export default {
  id: 'quick-draw',
  name: 'Quick Draw',
  zone: 'speed',
  skill: 'Reaction time & impulse control',
  tagline: 'Wait for green. Strike the instant it fires. Never flinch on red.',
  how: [
    'The pad is dark. Hold still, jumping early is a foul.',
    'Green fires after a random delay. Hit it as fast as you can.',
    'Red is a decoy: do nothing. From Load 8 green fires left or right and you must hit the matching side.',
  ],
  controls: { touch: 'Tap the pad (or the lit side)', keys: 'Space · from Load 8: F = left, J = right' },
  sec: 40,
  reps: () => 10,
  describe: (L) => {
    const c = cfg(L);
    return `${c.limit} ms window · ${c.decoy ? Math.round(c.decoy * 100) + '% decoys' : 'no decoys'}${c.sided ? ' · left / right' : ''}`;
  },

  async run(ctx) {
    const c = cfg(ctx.load);
    const total = 10;
    const msg = h('div.qd-msg');
    const left = h('button.qd-half.l', h('kbd', 'F'));
    const right = h('button.qd-half.r', h('kbd', 'J'));
    const pad = h('div.qd-pad', { 'data-state': 'idle' }, c.sided ? [left, right] : null, msg);
    ctx.stage.replaceChildren(pad);

    const options = c.sided ? [[left, 'l'], [right, 'r']] : [[pad, 'go']];
    const keys = c.sided
      ? { f: 'l', arrowleft: 'l', j: 'r', arrowright: 'r' }
      : { ' ': 'go', enter: 'go', f: 'go', j: 'go' };
    const anyKey = Object.fromEntries([' ', 'enter', 'f', 'j', 'arrowleft', 'arrowright'].map((k) => [k, 'x']));
    const show = (state, text, side = '') => {
      pad.dataset.state = state;
      pad.dataset.side = side;
      msg.textContent = text;
    };

    let correct = 0;
    const rts = [];
    ctx.say(c.sided ? 'Hit the side that fires green' : 'Hit green · ignore red');

    for (let r = 0; r < total; r++) {
      ctx.rep(r, total);
      show('wait', 'Wait');
      const early = await choice({ options: options.map(([el]) => [el, 'x']), keys: anyKey, timeout: rand(1000, 2800), signal: ctx.signal });
      if (!early.timedOut) {
        show('fail', 'Too soon');
        ctx.mark(false);
        await wait(900, ctx.signal);
        continue;
      }

      const decoy = Math.random() < c.decoy;
      const side = c.sided ? pick(['l', 'r']) : '';
      show(decoy ? 'decoy' : 'go', c.sided ? '' : decoy ? 'No' : 'Go', side);
      audio.go();
      const res = await choice({ options, keys, timeout: decoy ? 750 : c.limit, signal: ctx.signal });

      let ok;
      if (decoy) {
        ok = res.timedOut;
        show(ok ? 'hit' : 'fail', ok ? 'Held' : 'Decoy');
      } else if (res.timedOut) {
        ok = false;
        show('fail', 'Too slow');
      } else if (c.sided && res.value !== side) {
        ok = false;
        show('fail', 'Wrong side');
      } else {
        ok = true;
        rts.push(res.rt);
        show('hit', `${Math.round(res.rt)} ms`);
      }
      if (ok) correct++;
      ctx.mark(ok);
      await wait(800, ctx.signal);
    }
    ctx.rep(total, total);
    const avgMs = rts.length ? mean(rts) : null;
    const acc = correct / total;
    return { reps: total, correct, avgMs, quality: acc * (0.7 + 0.3 * speedScore(avgMs ?? c.limit, 230, c.limit)) };
  },
};
