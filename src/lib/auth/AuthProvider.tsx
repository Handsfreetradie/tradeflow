import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { savedSession, supabase } from '@/lib/supabase'
import { clearOfflineCache } from '@/lib/offline/db'
import { clearBusinessChoice, clearSavedMemberships } from '@/lib/auth/business-choice'

export type Role = 'owner' | 'employee'

interface AuthState {
  session: Session | null
  role: Role | null
  fullName: string | null
  loading: boolean
  isPasswordRecovery: boolean
  signIn: (email: string, password: string) => Promise<{ error: string | null }>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState | undefined>(undefined)

/** Same person with the same details — only the access token differs (a routine refresh). */
function isSameSession(a: Session | null, b: Session | null) {
  if (!a || !b) return a === b
  return (
    a.user.id === b.user.id &&
    JSON.stringify(a.user.app_metadata) === JSON.stringify(b.user.app_metadata) &&
    JSON.stringify(a.user.user_metadata) === JSON.stringify(b.user.user_metadata)
  )
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false)

  useEffect(() => {
    const keep = (next: Session | null) => setSession((prev) => (isSameSession(prev, next) ? prev : next))

    // With no signal, renewing an expired pass can only time out — go in on the saved login instead of the sign-in screen.
    const offlineSession = navigator.onLine ? null : savedSession()
    if (offlineSession) {
      setSession(offlineSession)
      setLoading(false)
    }
    supabase.auth.getSession().then(({ data }) => {
      keep(data.session ?? savedSession())
      setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((event, newSession) => {
      // Supabase re-announces the login every time the browser tab regains focus. Handing React a
      // brand-new session object each time made every data store reload and blank the screen,
      // wiping anything typed but not yet saved. Keep the same object unless the person changed.
      keep(newSession ?? (event === 'SIGNED_OUT' ? null : savedSession()))
      if (event === 'PASSWORD_RECOVERY') setIsPasswordRecovery(true)
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  const role = (session?.user.app_metadata?.role as Role | undefined) ?? null
  const fullName = (session?.user.user_metadata?.full_name as string | undefined) ?? null

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    return { error: error?.message ?? null }
  }

  const signOut = async () => {
    clearBusinessChoice()
    clearSavedMemberships()
    await supabase.auth.signOut()
    await clearOfflineCache()
  }

  return (
    <AuthContext.Provider value={{ session, role, fullName, loading, isPasswordRecovery, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
