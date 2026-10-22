import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

// When no project is configured the app runs entirely on local mock data.
export const supabase = url && key ? createClient(url, key) : null
export const isSupabase = Boolean(supabase)
