import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { isSupabase, supabase } from '../lib/supabase.js'
import * as api from '../services/supabaseApi.js'

const AuthContext = createContext(null)

/**
 * Session + profile + brand memberships.
 * Roles: customer (any signed-in user), brand member (row in brand_members), admin (profiles.role).
 * Without a Supabase project the app runs in demo mode and every area stays open.
 */
export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [memberships, setMemberships] = useState([])
  const [loading, setLoading] = useState(isSupabase)

  const loadProfile = useCallback(async (user) => {
    if (!user) {
      setProfile(null)
      setMemberships([])
      return
    }
    try {
      const { profile: p, memberships: m } = await api.fetchProfile(user.id)
      setProfile(p)
      setMemberships(m ?? [])
    } catch {
      setProfile(null)
      setMemberships([])
    }
  }, [])

  useEffect(() => {
    if (!isSupabase) return
    let active = true
    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return
      setSession(data.session)
      await loadProfile(data.session?.user)
      if (active) setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next)
      // defer: supabase-js warns against awaiting other calls inside this callback
      setTimeout(() => loadProfile(next?.user), 0)
    })
    return () => {
      active = false
      sub.subscription.unsubscribe()
    }
  }, [loadProfile])

  // Pick up role / brand-membership changes (e.g. an admin just approved this user's brand)
  // whenever the tab regains focus.
  const userForRefresh = session?.user
  useEffect(() => {
    if (!isSupabase || !userForRefresh) return
    const onFocus = () => loadProfile(userForRefresh)
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [userForRefresh, loadProfile])

  const signIn = useCallback(async (email, password) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw new Error(error.message)
  }, [])

  const signUp = useCallback(async ({ email, password, fullName }) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName }, emailRedirectTo: `${window.location.origin}/account` },
    })
    if (error) throw new Error(error.message)
    return { needsConfirmation: !data.session }
  }, [])

  // Password reset: Supabase emails a link back to /login?mode=reset, where the recovery
  // session lets the user choose a new password.
  const requestPasswordReset = useCallback(async (email) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/login?mode=reset` })
    if (error) throw error
  }, [])
  const updatePassword = useCallback(async (password) => {
    const { error } = await supabase.auth.updateUser({ password })
    if (error) throw error
  }, [])

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
  }, [])

  const saveProfile = useCallback(
    async (patch) => {
      await api.updateProfile(session.user.id, patch)
      await loadProfile(session.user)
    },
    [session, loadProfile],
  )

  const value = useMemo(() => {
    const user = session?.user ?? null
    return {
      enabled: isSupabase,
      loading,
      user,
      profile,
      memberships,
      brandUuids: memberships.map((m) => m.brand_id),
      isAdmin: profile?.role === 'admin',
      isBrandMember: memberships.length > 0,
      signIn,
      signUp,
      signOut,
      requestPasswordReset,
      updatePassword,
      saveProfile,
      refreshProfile: () => loadProfile(user),
    }
  }, [session, profile, memberships, loading, signIn, signUp, signOut, requestPasswordReset, updatePassword, saveProfile, loadProfile])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
