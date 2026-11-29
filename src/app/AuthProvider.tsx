import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import type { Staff } from '../types/domain'
import { isSupabaseConfigured, supabase } from '../lib/supabase'

type AuthState = { session: Session | null; staff: Staff | null; loading: boolean; configured: boolean }
const AuthContext = createContext<AuthState>({ session: null, staff: null, loading: true, configured: isSupabaseConfigured })

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [staff, setStaff] = useState<Staff | null>(null)
  const [loading, setLoading] = useState(isSupabaseConfigured)

  useEffect(() => {
    if (!supabase) { setLoading(false); return }
    let active = true
    const loadStaff = async (nextSession: Session | null) => {
      setSession(nextSession)
      if (!nextSession) { setStaff(null); setLoading(false); return }
      const client = supabase
      if (!client) { setStaff(null); setLoading(false); return }
      const { data } = await client.from('staff_profiles').select('*').eq('id', nextSession.user.id).maybeSingle()
      if (active) { setStaff(data); setLoading(false) }
    }
    void supabase.auth.getSession().then(({ data }) => loadStaff(data.session))
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setLoading(true)
      void loadStaff(nextSession)
    })
    return () => { active = false; subscription.unsubscribe() }
  }, [])

  return <AuthContext.Provider value={{ session, staff, loading, configured: isSupabaseConfigured }}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
