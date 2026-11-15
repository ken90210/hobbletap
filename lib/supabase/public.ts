import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { supabaseEnv } from "@/lib/env";

/** Anonymous client for public profile pages. It can only call get_public_profile(). */
export function createPublicClient() {
  const { url, key } = supabaseEnv();
  return createSupabaseClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
