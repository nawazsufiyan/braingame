// Native (Capacitor) integration. Every export is a safe no-op in the browser,
// so the web / PWA build behaves exactly as before.

import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { StatusBar, Style } from '@capacitor/status-bar';

export const isNative = Capacitor.isNativePlatform();

/** The Windows desktop app (Electron): its preload exposes window.desktop. */
const desktop = typeof window !== 'undefined' ? window.desktop : undefined;
export const isDesktop = !!desktop;

/**
 * Where Google sends the user back to inside the app: the Android intent filter
 * (AndroidManifest.xml) or the Windows protocol handler (electron/main.cjs).
 */
export const NATIVE_AUTH_REDIRECT = isDesktop ? 'virtualbraingym://callback' : 'com.virtualbraingym.app://callback';

/** Open a URL outside the app: the default browser on desktop, the system browser on Android. */
export function openExternal(url) {
  if (isDesktop) return desktop.openExternal(url);
  window.location.href = url;   // Capacitor hands off-app URLs to the OS
  return undefined;
}

/** Light status-bar icons over the app's near-black canvas. */
async function styleStatusBar() {
  try {
    await StatusBar.setStyle({ style: Style.Dark });
    // Only honoured on Android 14 and older; newer versions are always edge-to-edge,
    // where the app's own background (#050506) shows behind the bar.
    await StatusBar.setBackgroundColor({ color: '#050506' }).catch(() => {});
  } catch { /* plugin unavailable */ }
}

/**
 * Deep links: com.virtualbraingym.app://callback?code=... arrives here after Google sign-in.
 * The handler is given the parsed URL and finishes the Supabase session.
 */
export function onDeepLink(handler) {
  if (isDesktop) {
    const parse = (url) => { try { handler(new URL(url)); } catch (e) { console.warn('[desktop] bad deep link', url, e); } };
    const off = desktop.onDeepLink(parse);
    desktop.launchUrl().then((u) => { if (u) parse(u); }).catch(() => {});
    return off;
  }
  if (!isNative) return () => {};
  const sub = App.addListener('appUrlOpen', ({ url }) => {
    try { handler(new URL(url)); } catch (e) { console.warn('[native] bad deep link', url, e); }
  });
  // A cold start from the link: the event can fire before listeners exist, so also ask for it.
  App.getLaunchUrl().then((r) => { if (r?.url) handler(new URL(r.url)); }).catch(() => {});
  return () => { sub.then((s) => s.remove()); };
}

export function initNative() {
  if (isDesktop) document.documentElement.classList.add('is-desktop-app');
  if (!isNative) return;
  document.documentElement.classList.add('is-native', `is-${Capacitor.getPlatform()}`);
  styleStatusBar();
}

// ---- haptics ----
let enabled = true;
export function configureHaptics(on) { enabled = on !== false; }

const vib = (pattern) => { try { navigator.vibrate?.(pattern); } catch { /* unsupported */ } };

// Fast tapping can fire dozens of haptics a second; each native one is a bridge call plus a
// vibrator request. Anything closer than 45 ms is imperceptible, so skip it.
let lastPulse = 0;
const due = () => {
  const now = performance.now();
  if (now - lastPulse < 45) return false;
  lastPulse = now;
  return true;
};

/** Subtle feedback: native Taptic / vibration engine on devices, navigator.vibrate on the web. */
export const haptic = {
  /** A drill tap. */
  tap() {
    if (!enabled || !due()) return;
    if (isNative) Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
    else vib(8);
  },
  /** A rep scored right or wrong. */
  rep(ok) {
    if (!enabled) return;
    if (!due() && ok) return;   // a miss always buzzes, even right after a tap
    if (isNative) {
      if (ok) Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
      else Haptics.notification({ type: NotificationType.Warning }).catch(() => {});
    } else vib(ok ? 10 : [30, 40, 30]);
  },
  /** Load went up / a record. */
  up() {
    if (!enabled) return;
    if (isNative) Haptics.impact({ style: ImpactStyle.Medium }).catch(() => {});
    else vib([12, 60, 18]);
  },
  /** Streak extended. */
  streak() {
    if (!enabled) return;
    if (isNative) Haptics.impact({ style: ImpactStyle.Heavy }).catch(() => {});
    else vib([20, 80, 20, 80, 30]);
  },
  /** Session complete. */
  success() {
    if (!enabled) return;
    if (isNative) Haptics.notification({ type: NotificationType.Success }).catch(() => {});
    else vib([15, 70, 25]);
  },
};
