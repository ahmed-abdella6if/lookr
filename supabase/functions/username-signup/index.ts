// Supabase Edge Function: POST { username, password, fullName } → { session } (see handler.js).
// The service-role key is provided by the Edge runtime and stays on the server.
// Optional: ALLOWED_ORIGINS (comma list).
import { createClient } from 'npm:@supabase/supabase-js@2.45.4'
import { createHandler, INTERNAL_EMAIL_DOMAIN } from './handler.js'

// Legacy keys first; projects that only have the new API keys get them as JSON maps.
const fromMap = (name: string) => { try { return JSON.parse(Deno.env.get(name) ?? '{}').default } catch { return undefined } }
const url = Deno.env.get('SUPABASE_URL')!
const anonKey = Deno.env.get('SUPABASE_ANON_KEY') || fromMap('SUPABASE_PUBLISHABLE_KEYS')
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || fromMap('SUPABASE_SECRET_KEYS')
const noSession = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
const admin = createClient(url, serviceKey, { auth: noSession })

Deno.serve(createHandler({
  check: async (username: string, ip: string | null) => {
    const { data, error } = await admin.rpc('username_signup_begin', { p_username: username, p_ip: ip })
    if (error) throw error
    return data
  },
  createUser: async ({ email, password, username, fullName }: { email: string; password: string; username: string; fullName: string }) => {
    // confirmed on creation: Supabase sends no confirmation email
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { username, full_name: fullName } })
    return error ? { error } : { id: data.user.id }
  },
  usernameOf: async (id: string) => {
    const { data } = await admin.from('profiles').select('username').eq('id', id).maybeSingle()
    return data?.username ?? null
  },
  deleteUser: async (id: string) => { await admin.auth.admin.deleteUser(id) },
  signIn: async (email: string, password: string) => {
    const client = createClient(url, anonKey, { auth: noSession })
    const { data, error } = await client.auth.signInWithPassword({ email, password })
    return { session: data?.session ?? null, error }
  },
  newEmail: () => `${crypto.randomUUID()}@${INTERNAL_EMAIL_DOMAIN}`,
  allowedOrigins: (Deno.env.get('ALLOWED_ORIGINS') ?? '').split(',').map((s) => s.trim()).filter(Boolean),
}))
