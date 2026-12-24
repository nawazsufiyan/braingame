// Authentication state for the whole app.
// phase: local (no Supabase configured) | loading | signedOut | guest | opening (pulling data) | ready

import { useSyncExternalStore } from 'react';
import { supabase, cloudEnabled } from '../core/supabase.js';
import { attach, detach, flush, wipe, syncStatus } from '../core/cloud.js';
import { store } from '../core/store.js';
import { isNative, isDesktop, NATIVE_AUTH_REDIRECT, onDeepLink, openExternal } from '../core/native.js';

const GUEST_KEY = 'virtualgym.guest';
const readGuest = () => { try { return localStorage.getItem(GUEST_KEY) === '1'; } catch { return false; } };
const writeGuest = (on) => { try { on ? localStorage.setItem(GUEST_KEY, '1') : localStorage.removeItem(GUEST_KEY); } catch { /* ignore */ } };

// notice: { text, ok } shown once on the sign-in screen (OAuth errors, "account deleted").
let auth = { phase: cloudEnabled ? 'loading' : 'local', user: null, notice: null };
const listeners = new Set();
function set(next) {
  auth = { ...auth, ...next };
  listeners.forEach((fn) => fn());
}
const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

// An OAuth provider can bounce back with ?error=...; tell the sign-in screen. The text in the URL is
// never shown: anyone could put their own words in a link to this site.
function oauthMessage(code) {
  return code === 'access_denied' ? 'Google sign-in was cancelled.' : 'Google sign-in did not finish. Please try again.';
}
const params = new URLSearchParams(location.search);
if (params.has('error') || params.has('error_description')) {
  auth.notice = { text: oauthMessage(params.get('error')), ok: false };
  history.replaceState(null, '', location.pathname + location.hash);
}

let attachedFor = null;
function onSession(session) {
  const user = session?.user ?? null;
  if (user) {
    if (location.search.includes('code=')) history.replaceState(null, '', location.pathname + (location.hash || '#/today'));
    if (attachedFor === user.id) { set({ user }); return; }
    attachedFor = user.id;
    writeGuest(false);
    set({ phase: 'opening', user });
    // Never await Supabase inside the auth callback: defer the data pull.
    setTimeout(async () => {
      try { await attach(user); } catch (e) { console.warn('[auth] attach', e); }
      if (attachedFor === user.id) set({ phase: 'ready' });
    }, 0);
  } else {
    attachedFor = null;
    detach();
    set({ phase: readGuest() ? 'guest' : 'signedOut', user: null });
  }
}

if (supabase) {
  supabase.auth.onAuthStateChange((_event, session) => onSession(session));

  // Android app: Google returns to com.virtualbraingym.app://callback?code=... (PKCE).
  const handled = new Set();
  onDeepLink(async (url) => {
    if (`${url.protocol}//${url.host}` !== NATIVE_AUTH_REDIRECT || handled.has(url.href)) return;
    handled.add(url.href);
    const q = url.searchParams;
    const hash = new URLSearchParams(url.hash.replace(/^#/, ''));
    const err = q.get('error') || hash.get('error') || ((q.has('error_description') || hash.has('error_description')) && 'unknown');
    if (err) { set({ notice: { text: oauthMessage(err), ok: false } }); return; }
    const code = q.get('code');
    if (!code) return;
    set({ phase: 'loading' });
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) set({ phase: readGuest() ? 'guest' : 'signedOut', notice: { text: friendly(error), ok: false } });
    // success: onAuthStateChange(SIGNED_IN) takes it from here
  });
}

export function useAuth() {
  return useSyncExternalStore(subscribe, () => auth);
}

export function useSync() {
  return useSyncExternalStore(syncStatus.subscribe, syncStatus.get);
}

const FRIENDLY = [
  [/invalid login credentials/i, 'That email and password do not match.'],
  [/user already registered|already been registered/i, 'There is already an account for this email. Sign in instead.'],
  [/email not confirmed/i, 'Confirm your email first. The link is in your inbox.'],
  [/password should be at least/i, 'Use at least 8 characters for your password.'],
  [/unable to validate email|invalid format|email address .* is invalid/i, 'That email address does not look right.'],
  [/rate limit|too many/i, 'Too many attempts. Wait a minute and try again.'],
  [/failed to fetch|network/i, 'Could not reach the gym. Check your connection.'],
];
export function friendly(error) {
  const msg = error?.message || String(error);
  return FRIENDLY.find(([re]) => re.test(msg))?.[1] || msg;
}

export async function signIn(email, password) {
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw error;
}

/** Returns { confirm: true } when the project still requires email confirmation. */
export async function signUp(name, email, password) {
  const { data, error } = await supabase.auth.signUp({
    email: email.trim(),
    password,
    options: { data: { name: name.trim() }, emailRedirectTo: `${location.origin}${location.pathname}` },
  });
  if (error) throw error;
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    throw new Error('User already registered');
  }
  return { confirm: !data.session };
}

export async function signInWithGoogle() {
  if (isNative || isDesktop) {
    // Google refuses sign-in inside embedded web views, so open the system browser;
    // the deep link above brings the code back.
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: NATIVE_AUTH_REDIRECT, skipBrowserRedirect: true },
    });
    if (error) throw error;
    await openExternal(data.url);
    return;
  }
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${location.origin}${location.pathname}` },
  });
  if (error) throw error;
}

/** Upload anything pending, end the session and clear this device's copy. */
export async function signOut() {
  await flush().catch(() => {});
  await supabase.auth.signOut().catch(() => {});
  attachedFor = null;
  detach();
  store.reset();
  writeGuest(false);
  location.hash = '#/today';
  set({ phase: 'signedOut', user: null, notice: null });
}

/** Remove every trace of the app from this device (training copy, guest flag, auth tokens). */
function clearDevice() {
  store.reset();
  try {
    for (const k of Object.keys(localStorage)) {
      if (k.startsWith('virtualgym') || k.startsWith('sb-')) localStorage.removeItem(k);
    }
  } catch { /* ignore */ }
}

/**
 * Permanently delete the signed-in account: the RPC removes every progress row and the
 * auth.users record server-side, then this device is cleared and signed out.
 */
export async function deleteAccount() {
  const { error } = await supabase.rpc('delete_own_account');
  if (error) throw error;
  attachedFor = null;
  detach();
  await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
  clearDevice();
  location.hash = '#/today';
  set({ phase: 'signedOut', user: null, notice: { text: 'Your account and all of its training data have been deleted.', ok: true } });
}

export function continueAsGuest() {
  if (store.state?.owner) store.reset();   // never show another member's device copy
  writeGuest(true);
  set({ phase: 'guest', notice: null });
}

/** From guest mode back to the sign-in screen. Local progress is kept and uploaded on sign-in. */
export function leaveGuest() {
  writeGuest(false);
  set({ phase: 'signedOut' });
}

export function clearNotice() { set({ notice: null }); }

/** Reset everything: the account's rows too when signed in. */
export async function resetAll() {
  if (auth.user) await wipe();
  store.reset();
}
