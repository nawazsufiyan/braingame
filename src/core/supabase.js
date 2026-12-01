// Supabase client. When the env vars are missing the app still runs, local-only.
import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = url && key
  ? createClient(url, key, {
    auth: {
      persistSession: true,       // session survives reloads (localStorage)
      autoRefreshToken: true,
      detectSessionInUrl: true,   // finishes OAuth redirects
      flowType: 'pkce',           // ?code= instead of #access_token, so it never collides with the hash router
    },
  })
  : null;

export const cloudEnabled = !!supabase;

/** Which external providers are switched on in the Supabase project (public endpoint). */
let providers;
export function enabledProviders() {
  if (!supabase) return Promise.resolve({});
  providers ??= fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } })
    .then((r) => (r.ok ? r.json() : {}))
    .then((j) => j.external || {})
    .catch(() => ({}));
  return providers;
}
