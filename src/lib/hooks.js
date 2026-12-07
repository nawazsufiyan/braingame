import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { store } from '../core/store.js';

/** Re-render whenever the store saves. Returns the live (mutable) state object. */
export function useGym() {
  useSyncExternalStore(store.subscribe, () => store.version);
  return store.state;
}

export const ROUTES = ['today', 'program', 'gym', 'progress', 'league', 'member'];

/** Hash router: #/today, #/program ... */
export function useRoute() {
  const read = () => {
    const r = location.hash.replace(/^#\//, '');
    return ROUTES.includes(r) || r === 'privacy' ? r : 'today';
  };
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => setRoute(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}
export const go = (route) => { location.hash = `#/${route}`; };

/** Width of an element, kept current with ResizeObserver. */
export function useWidth() {
  const ref = useRef(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    setW(el.clientWidth);
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

/** Matches a media query and stays in sync. */
export function useMedia(query) {
  const [m, setM] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const mq = matchMedia(query);
    const on = () => setM(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [query]);
  return m;
}

/** Key shortcut while mounted. keys: { enter: fn, ' ': fn } */
export function useKeys(map, active = true) {
  const ref = useRef(map);
  ref.current = map;
  useEffect(() => {
    if (!active) return undefined;
    const on = (e) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const fn = ref.current[e.key.toLowerCase()];
      if (fn) { e.preventDefault(); fn(e); }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [active]);
}

// ---- toasts ----
const toastListeners = new Set();
export function toast(message) { toastListeners.forEach((fn) => fn(message)); }
export function useToasts() {
  const [items, setItems] = useState([]);
  useEffect(() => {
    const on = (message) => {
      const id = Math.random().toString(36).slice(2);
      setItems((xs) => [...xs.slice(-2), { id, message }]);
      setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), 3200);
    };
    toastListeners.add(on);
    return () => toastListeners.delete(on);
  }, []);
  return items;
}
