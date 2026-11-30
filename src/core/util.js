// Small shared toolkit: DOM builder, abortable async helpers, random + date utilities.

export class Aborted extends Error {
  constructor() { super('aborted'); this.name = 'AbortError'; }
}

/** h('div.card.big', { onclick }, child, [children]) -> HTMLElement */
export function h(spec, attrs, ...kids) {
  const [head, ...classes] = spec.split('.');
  const [tag, id] = head.split('#');
  const el = document.createElement(tag || 'div');
  if (id) el.id = id;
  if (classes.length) el.className = classes.join(' ');
  if (attrs != null && (typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs))) {
    kids.unshift(attrs);
    attrs = null;
  }
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'style' && typeof v === 'object') {
      for (const [p, val] of Object.entries(v)) {
        if (p.startsWith('--')) el.style.setProperty(p, val); else el.style[p] = val;
      }
    } else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'class') el.className += ' ' + v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid instanceof Node ? kid : String(kid));
  }
  return el;
}

const NEVER = new AbortController().signal;

/**
 * Promise that resolves when setup() calls done(value), and rejects with Aborted when `signal` aborts.
 * setup receives a local signal that is aborted on either outcome, so listeners clean themselves up.
 */
export function until(signal, setup) {
  signal ??= NEVER;
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(new Aborted());
    const ac = new AbortController();
    const onAbort = () => { ac.abort(); reject(new Aborted()); };
    signal.addEventListener('abort', onAbort, { once: true });
    setup((value) => {
      signal.removeEventListener('abort', onAbort);
      ac.abort();
      resolve(value);
    }, ac.signal);
  });
}

export const wait = (ms, signal) => until(signal, (done, s) => {
  const t = setTimeout(done, ms);
  s.addEventListener('abort', () => clearTimeout(t), { once: true });
});

/** Runs frame(elapsedMs, dtMs) every animation frame for `ms`. */
export function animate(signal, ms, frame) {
  return until(signal, (done, s) => {
    const t0 = performance.now();
    let last = t0, raf = 0;
    const tick = (now) => {
      const dt = Math.min(50, now - last);
      last = now;
      frame(now - t0, dt);
      if (now - t0 >= ms) done(); else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    s.addEventListener('abort', () => cancelAnimationFrame(raf), { once: true });
  });
}

/**
 * Wait for one of several inputs. options: [[element, value]], keys: { key: value }.
 * Resolves { value, rt, timedOut }.
 */
export function choice({ options = [], keys = {}, timeout = 0, signal, event = 'pointerdown' }) {
  const t0 = performance.now();
  return until(signal, (done, s) => {
    const fin = (value, timedOut = false) => done({ value, rt: performance.now() - t0, timedOut });
    for (const [el, value] of options) {
      el.addEventListener(event, (e) => {
        if (event === 'pointerdown') e.preventDefault();
        fin(value);
      }, { signal: s });
    }
    window.addEventListener('keydown', (e) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k in keys) { e.preventDefault(); fin(keys[k]); }
    }, { signal: s });
    if (timeout) {
      const t = setTimeout(() => fin(null, true), timeout);
      s.addEventListener('abort', () => clearTimeout(t), { once: true });
    }
  });
}

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const rand = (a, b) => a + Math.random() * (b - a);
export const randInt = (a, b) => Math.floor(rand(a, b + 1));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const mean = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);
export const sum = (arr) => arr.reduce((a, b) => a + b, 0);
export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---- dates (all local time) ----
export const DAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
export const dayKeyOf = (d) => DAY_KEYS[(d.getDay() + 6) % 7];
export function dateKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function addDays(d, n) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}
export function startOfWeek(d) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  return addDays(x, -((x.getDay() + 6) % 7));
}
export function weekNumber(d) {
  const x = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = x.getUTCDay() || 7;
  x.setUTCDate(x.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(x.getUTCFullYear(), 0, 1));
  return Math.ceil(((x - y0) / 86400000 + 1) / 7);
}
export function fmtDur(sec) {
  const m = Math.floor(sec / 60), s = Math.round(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}
export const fmtNum = (n) => (n >= 10000 ? (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : n.toLocaleString());
