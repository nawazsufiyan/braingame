// Tiny Web Audio synth (no audio files) + haptics.

import { haptic, configureHaptics } from './native.js';

let ctx = null;
let master = null;
const cfg = { sound: true, haptics: true };

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

export const audio = {
  configure(settings) { Object.assign(cfg, settings); configureHaptics(cfg.haptics); },
  unlock: ensure,
  /** force: play even when UI sounds are muted (used by exercises where sound IS the stimulus). */
  tone(freq, dur = 0.12, { type = 'sine', gain = 0.16, at = 0, force = false } = {}) {
    if (!cfg.sound && !force) return;
    const c = ensure();
    if (!c) return;
    const t = c.currentTime + Math.max(0, at);
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  },
  tap() { haptic.tap(); this.tone(520, 0.05, { type: 'triangle', gain: 0.08 }); },
  good() {
    this.tone(660, 0.09, { type: 'triangle' });
    this.tone(990, 0.14, { type: 'triangle', at: 0.07 });
  },
  bad() { this.tone(165, 0.22, { type: 'sawtooth', gain: 0.09 }); },
  tick() { this.tone(440, 0.06, { type: 'square', gain: 0.05 }); },
  go() { this.tone(880, 0.16, { type: 'square', gain: 0.07 }); },
  up() { haptic.up(); [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.16, { type: 'triangle', at: i * 0.09 })); },
  finish() { haptic.success(); [392, 523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.3, { type: 'triangle', at: i * 0.11, gain: 0.14 })); },
};

/** Rep feedback: native haptics in the app, vibration on the web (respects the Haptics setting). */
export function buzz(ok) { haptic.rep(ok); }
