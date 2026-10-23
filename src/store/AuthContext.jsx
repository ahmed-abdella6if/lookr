import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { isSupabase, supabase } from '../lib/supabase.js'
import * as api from '../services/supabaseApi.js'
import { isEmailIdentifier } from '../lib/username.js'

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

  // An identifier with "@" is an email (Supabase Auth directly). Anything else is a username:
  // the username-login Edge Function resolves it server-side and returns only the session,
  // so the browser never learns which email a username belongs to.
  // Resolves with the account's roles (loaded before returning) so the login page can send
  // admins and brand owners straight to their dashboard.
  const signIn = useCallback(async (identifier, password) => {
    let user
    if (isEmailIdentifier(identifier)) {
      const { data, error } = await supabase.auth.signInWithPassword({ email: identifier, password })
      if (error) throw new Error(error.message)
      user = data.user
    } else {
      const { data, error } = await supabase.functions.invoke('username-login', { body: { username: identifier, password } })
      if (error) {
        const body = await error.context?.json?.().catch(() => null)
        throw new Error(body?.error ?? error.message)
      }
      const { data: s, error: sessionError } = await supabase.auth.setSession({ access_token: data.session.access_token, refresh_token: data.session.refresh_token })
      if (sessionError) throw new Error(sessionError.message)
      user = s.user
    }
    try {
      const { profile: p, memberships: m } = await api.fetchProfile(user.id)
      setProfile(p)
      setMemberships(m ?? [])
      return { isAdmin: p?.role === 'admin', isBrandMember: (m ?? []).length > 0 }
    } catch {
      return { isAdmin: false, isBrandMember: false }
    }
  }, [])

  // New accounts use a username and password only — no email. The username-signup Edge
  // Function creates the account server-side (nothing is emailed) and returns its session.
  const signUp = useCallback(async ({ username, password, fullName }) => {
    const { data, error } = await supabase.functions.invoke('username-signup', { body: { username, password, fullName } })
    if (error) {
      const body = await error.context?.json?.().catch(() => null)
      throw new Error(body?.error ?? error.message)
    }
    if (!data?.session) return { signedIn: false } // created; the person signs in with their username
    const { error: sessionError } = await supabase.auth.setSession({ access_token: data.session.access_token, refresh_token: data.session.refresh_token })
    if (sessionError) throw new Error(sessionError.message)
    return { signedIn: true }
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
