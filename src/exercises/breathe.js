// Recovery module: box breathing (in 4 · hold 4 · out 4 · hold 4). Not scored.

import { h, wait } from '../core/util.js';
import { audio } from '../core/audio.js';

const PHASES = [
  { label: 'Breathe in', cls: 'in', tone: 392 },
  { label: 'Hold', cls: 'hold-in', tone: 0 },
  { label: 'Breathe out', cls: 'out', tone: 294 },
  { label: 'Hold', cls: 'hold-out', tone: 0 },
];

export default {
  id: 'breathe',
  name: 'Box Breathing',
  async run({ stage, signal, seconds = 60 }) {
    const orb = h('div.br-orb');
    const label = h('div.br-label', 'Settle in');
    const left = h('div.br-left');
    const skip = h('button.btn.ghost.sm', 'Finish early');
    stage.replaceChildren(h('div.br-wrap', h('div.br-stage', orb, label), left, skip));

    // Local controller: aborts when the session is quit OR when the athlete finishes early.
    const local = new AbortController();
    const onOuter = () => local.abort();
    signal.addEventListener('abort', onOuter, { once: true });
    skip.addEventListener('click', () => local.abort(), { once: true });

    const cycles = Math.max(1, Math.round(seconds / 16));
    try {
      await wait(900, local.signal);
      for (let c = 0; c < cycles; c++) {
        left.textContent = `Cycle ${c + 1} of ${cycles}`;
        for (const p of PHASES) {
          label.textContent = p.label;
          orb.dataset.phase = p.cls;
          if (p.tone) audio.tone(p.tone, 1.4, { gain: 0.05 });
          await wait(4000, local.signal);
        }
      }
    } catch (e) {
      if (signal.aborted) throw e;          // real quit: propagate. Otherwise it was "finish early".
    } finally {
      signal.removeEventListener('abort', onOuter);
    }
    return { recovery: true };
  },
};
