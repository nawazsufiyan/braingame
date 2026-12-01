// Authentication state for the whole app.
// phase: local (no Supabase configured) | loading | signedOut | guest | opening (pulling data) | ready

import { useSyncExternalStore } from 'react';
import { supabase, cloudEnabled } from '../core/supabase.js';
import { attach, detach, flush, wipe, syncStatus } from '../core/cloud.js';
import { store } from '../core/store.js';

const GUEST_KEY = 'virtualgym.guest';
const readGuest = () => { try { return localStorage.getItem(GUEST_KEY) === '1'; } catch { return false; } };
const writeGuest = (on) => { try { on ? localStorage.setItem(GUEST_KEY, '1') : localStorage.removeItem(GUEST_KEY); } catch { /* ignore */ } };

let auth = { phase: cloudEnabled ? 'loading' : 'local', user: null, notice: null };
const listeners = new Set();
function set(next) {
  auth = { ...auth, ...next };
  listeners.forEach((fn) => fn());
}
const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

// An OAuth provider can bounce back with ?error=...; keep the message for the sign-in screen.
const params = new URLSearchParams(location.search);
if (params.has('error') || params.has('error_description')) {
  auth.notice = params.get('error_description') || params.get('error');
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
  [/password should be at least/i, 'Use at least 6 characters for your password.'],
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
