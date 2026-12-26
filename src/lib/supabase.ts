import { createClient } from '@supabase/supabase-js'
import type { Session } from '@supabase/supabase-js'
import type { Database } from './database.types'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!url || !key) {
  throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY — check .env.local')
}

// Same name Supabase picks by default (changing it would sign everyone out) — spelled out so savedSession() can read it.
const SESSION_KEY = `sb-${new URL(url).hostname.split('.')[0]}-auth-token`

// Implicit flow (not the default PKCE) so a password-reset or invite link works
// even when opened on a different device/browser than the one that requested it —
// PKCE ties the link to a code verifier stored only in the requesting browser.
export const supabase = createClient<Database>(url, key, { auth: { flowType: 'implicit', storageKey: SESSION_KEY } })

/** The login saved on this device, even if its hourly pass has run out and there's no signal to renew it.
 * Supabase deletes it on sign-out or when the login is really dead, so if it's here the person is still signed in. */
export function savedSession(): Session | null {
  try {
    const saved = JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null') as Session | null
    return saved?.user?.id && saved.refresh_token ? saved : null
  } catch {
    return null
  }
}
