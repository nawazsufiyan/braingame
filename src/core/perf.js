// Visual effects tier.
//   full: live WebGL aurora + orb, light-trail buttons, shimmering labels, glass blur, blur transitions
//   lite: the same look frozen still: WebGL drawn once, static gradients, no backdrop blur,
//         no blur in transitions, no click sparks. Built for entry-level Android GPUs.
//
// Mode 'auto' picks lite for the Android app, low-memory / low-core / data-saver devices and
// reduced-motion users, and also switches to lite if the first seconds run below ~45 fps.

import { useSyncExternalStore } from 'react';
import { Capacitor } from '@capacitor/core';

const KEY = 'virtualgym.fx';
const read = () => { try { return localStorage.getItem(KEY) || 'auto'; } catch { return 'auto'; } };

let mode = read();          // auto | full | lite
let detectedLite = detect();
let lite = resolve();
let version = 0;
const listeners = new Set();

function detect() {
  if (Capacitor.getPlatform() === 'android') return true;
  const nav = navigator;
  if (nav.connection?.saveData) return true;
  if (nav.deviceMemory && nav.deviceMemory <= 4) return true;
  if (nav.hardwareConcurrency && nav.hardwareConcurrency <= 4) return true;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return true;
  return false;
}

function resolve() { return mode === 'lite' || (mode === 'auto' && detectedLite); }

function apply() {
  const next = resolve();
  document.documentElement.classList.toggle('lite', next);
  if (next !== lite) { lite = next; version++; listeners.forEach((fn) => fn()); }
}
document.documentElement.classList.toggle('lite', lite);

export const fx = {
  get lite() { return lite; },
  get mode() { return mode; },
  setMode(m) {
    mode = m;
    try { m === 'auto' ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, m); } catch { /* ignore */ }
    version++;
    apply();
    listeners.forEach((fn) => fn());
  },
};

const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
/** Re-renders when the tier changes. Returns true in lite mode. */
export function useLite() { useSyncExternalStore(subscribe, () => version); return lite; }
export function useFxMode() { useSyncExternalStore(subscribe, () => version); return mode; }

/** Blur used in entrance/exit transitions; nothing in lite mode (filter animations are expensive on mobile GPUs). */
export const blurFx = (px) => (lite ? {} : { filter: `blur(${px}px)` });

// Frame-rate watchdog for 'auto' on devices that looked capable: sample a few seconds
// after start-up and drop to lite if frames are consistently slow.
if (mode === 'auto' && !detectedLite && typeof requestAnimationFrame === 'function') {
  setTimeout(() => {
    const times = [];
    let last = 0;
    const step = (t) => {
      if (document.hidden) { last = 0; requestAnimationFrame(step); return; }
      if (last) times.push(t - last);
      last = t;
      if (times.length < 150) { requestAnimationFrame(step); return; }
      times.sort((a, b) => a - b);
      const p75 = times[Math.floor(times.length * 0.75)];
      if (p75 > 22) { detectedLite = true; apply(); }
    };
    requestAnimationFrame(step);
  }, 2500);
}
