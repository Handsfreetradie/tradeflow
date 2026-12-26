// Which business the person picked for this browser session. Session-scoped on purpose: a fresh
// sign-in asks again. Only a UI convenience — what someone can actually access is enforced by RLS.
export const CHOSEN_KEY = 'tf-active-business'
export const LAST_USED_KEY = 'tf-last-business'

const MEMBERSHIPS_KEY = 'tf-memberships'

export function readChoice(store: 'session' | 'local', key: string): string | null {
  try {
    return (store === 'session' ? sessionStorage : localStorage).getItem(key)
  } catch {
    return null
  }
}

export function writeChoice(store: 'session' | 'local', key: string, value: string | null) {
  try {
    const s = store === 'session' ? sessionStorage : localStorage
    if (value === null) s.removeItem(key)
    else s.setItem(key, value)
  } catch {
    // Storage can be unavailable (private windows etc.) — the chooser just asks again.
  }
}

/** Forget this session's business choice, so the next sign-in asks again. */
export function clearBusinessChoice() {
  writeChoice('session', CHOSEN_KEY, null)
}

/** Which businesses this person belongs to, remembered on the device so the app opens straight away and still
 * opens with no signal. Only decides which screens to show — the database checks every request itself. */
export function readSavedMemberships<T>(userId: string): T[] | null {
  try {
    const saved = JSON.parse(readChoice('local', MEMBERSHIPS_KEY) ?? 'null') as { userId: string; list: T[] } | null
    return saved?.userId === userId && Array.isArray(saved.list) && saved.list.length > 0 ? saved.list : null
  } catch {
    return null
  }
}

export function saveMemberships<T>(userId: string, list: T[]) {
  writeChoice('local', MEMBERSHIPS_KEY, JSON.stringify({ userId, list }))
}

export function clearSavedMemberships() {
  writeChoice('local', MEMBERSHIPS_KEY, null)
}
