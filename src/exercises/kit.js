// Helpers shared by exercise stations.
//
// Station contract:
//   { id, name, zone, skill, tagline, how[], controls{touch,keys}, sec, reps(load), describe(load), run(ctx) }
//   run(ctx) -> Promise<{ reps, correct, quality(0..1), avgMs? }>
//   ctx = { stage, load, signal, rep(done,total), say(text), mark(ok) }

import { h, clamp } from '../core/util.js';

/** Depleting time bar. start(ms) restarts it; stop() freezes it. */
export function timebar() {
  const fill = h('i');
  const el = h('div.timebar', fill);
  return {
    el,
    start(ms) {
      fill.style.transition = 'none';
      fill.style.transform = 'scaleX(1)';
      void fill.offsetWidth;                       // commit the reset before animating
      fill.style.transition = `transform ${ms}ms linear`;
      fill.style.transform = 'scaleX(0)';
    },
    stop() {
      const now = getComputedStyle(fill).transform;
      fill.style.transition = 'none';
      fill.style.transform = now;
    },
  };
}

/** 1 when avg is at or under `fast`, 0 at or over `slow`. */
export const speedScore = (avg, fast, slow) => clamp((slow - avg) / (slow - fast), 0, 1);

export const PALETTE = {
  amber: '#FFC53D', sky: '#3CC8FF', pink: '#FF5FA8', mint: '#2EE6A8', violet: '#B18CFF',
  red: '#FF5468', blue: '#4C9BFF', green: '#3DDC84', yellow: '#FFD23F',
};

/** SVG markup for a basic shape centred on (cx, cy) with size s. fill: solid | outline | double */
export function shapeSvg(shape, cx, cy, s, color, fill = 'solid') {
  const r = s / 2;
  const geom = (k) => {
    const q = r * k;
    if (shape === 'circle') return `<circle cx="${cx}" cy="${cy}" r="${q}"/>`;
    if (shape === 'square') return `<rect x="${cx - q * 0.9}" y="${cy - q * 0.9}" width="${q * 1.8}" height="${q * 1.8}" rx="${q * 0.12}"/>`;
    if (shape === 'triangle') return `<polygon points="${cx},${cy - q} ${cx + q},${cy + q * 0.85} ${cx - q},${cy + q * 0.85}"/>`;
    return `<polygon points="${cx},${cy - q * 1.1} ${cx + q * 0.9},${cy} ${cx},${cy + q * 1.1} ${cx - q * 0.9},${cy}"/>`; // diamond
  };
  if (fill === 'solid') return `<g fill="${color}">${geom(1)}</g>`;
  const outline = `<g fill="none" stroke="${color}" stroke-width="${Math.max(2.5, s * 0.09)}" stroke-linejoin="round">${geom(0.92)}</g>`;
  if (fill === 'outline') return outline;
  return `${outline}<g fill="${color}">${geom(0.42)}</g>`;
}
