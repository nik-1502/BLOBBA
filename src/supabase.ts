import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// Publishable credentials are intentionally public client configuration.
// RLS and authenticated RPCs protect the underlying database.
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || "https://mtubocebshtkeawxqdme.supabase.co"
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || "sb_publishable_uwyD5YNVG07yLd3sn5zeVQ_2FPOSdoA"

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey)

if (!isSupabaseConfigured) {
  console.error('[Supabase] Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY in .env')
} else {
  console.log('[Supabase] Client configured')
}

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null
