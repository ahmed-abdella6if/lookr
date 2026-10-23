// Supabase Edge Function: POST { username, password } → { session } (see handler.js).
// SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are provided by the Edge
// runtime; the service-role key stays on the server. Optional: ALLOWED_ORIGINS (comma list).
import { createClient } from 'npm:@supabase/supabase-js@2.45.4'
import { createHandler } from './handler.js'

// Legacy keys first; projects that only have the new API keys get them as JSON maps.
const fromMap = (name: string) => { try { return JSON.parse(Deno.env.get(name) ?? '{}').default } catch { return undefined } }
const url = Deno.env.get('SUPABASE_URL')!
const anonKey = Deno.env.get('SUPABASE_ANON_KEY') || fromMap('SUPABASE_PUBLISHABLE_KEYS')
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || fromMap('SUPABASE_SECRET_KEYS')
const noSession = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
const admin = createClient(url, serviceKey, { auth: noSession })

Deno.serve(createHandler({
  lookup: async (username: string, ip: string | null) => {
    const { data, error } = await admin.rpc('username_login_begin', { p_username: username, p_ip: ip })
    if (error) throw error
    return data
  },
  succeeded: async (username: string) => {
    await admin.rpc('username_login_succeeded', { p_username: username })
  },
  signIn: async (email: string, password: string, ip: string | null) => {
    // a fresh client per request: no session is ever shared between users
    const client = createClient(url, anonKey, { auth: noSession, global: { headers: ip ? { 'x-forwarded-for': ip } : {} } })
    const { data, error } = await client.auth.signInWithPassword({ email, password })
    return { session: data?.session ?? null, error }
  },
  allowedOrigins: (Deno.env.get('ALLOWED_ORIGINS') ?? '').split(',').map((s) => s.trim()).filter(Boolean),
}))
