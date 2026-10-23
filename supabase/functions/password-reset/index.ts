// Supabase Edge Function: admin-assisted password reset (see handler.js).
// The service-role key is provided by the Edge runtime and stays on the server.
// Optional: ALLOWED_ORIGINS (comma list).
import { createClient } from 'npm:@supabase/supabase-js@2.45.4'
import { createHandler } from './handler.js'

const fromMap = (name: string) => { try { return JSON.parse(Deno.env.get(name) ?? '{}').default } catch { return undefined } }
const url = Deno.env.get('SUPABASE_URL')!
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || fromMap('SUPABASE_SECRET_KEYS')
const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } })

const rpc = async (fn: string, args: Record<string, unknown>) => {
  const { data, error } = await admin.rpc(fn, args)
  if (error) throw error
  return data
}

Deno.serve(createHandler({
  // the access token is verified by Supabase Auth; the admin role is checked in the database
  callerId: async (token: string) => {
    const { data, error } = await admin.auth.getUser(token)
    return error ? null : data.user?.id ?? null
  },
  issue: (adminId: string, targetId: string, codeHash: string) => rpc('issue_password_reset_code', { p_admin: adminId, p_target: targetId, p_code_hash: codeHash }),
  redeem: (username: string, codeHash: string, ip: string | null) => rpc('redeem_password_reset_code', { p_username: username, p_code_hash: codeHash, p_ip: ip }),
  setPassword: async (userId: string, password: string) => {
    const { error } = await admin.auth.admin.updateUserById(userId, { password })
    return { error }
  },
  reopen: (codeId: number) => rpc('reopen_password_reset_code', { p_code: codeId }),
  revokeSessions: (userId: string) => rpc('revoke_user_sessions', { p_user: userId }),
  allowedOrigins: (Deno.env.get('ALLOWED_ORIGINS') ?? '').split(',').map((s) => s.trim()).filter(Boolean),
}))
