import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { ENV } from "./env.js";

let _client: SupabaseClient | null = null;

// Created on first use rather than at import time: createClient throws on an
// empty URL, and a throw at import crashes every API route (including public
// ones that never touch Supabase auth).
export function getSupabaseAdmin(): SupabaseClient {
  if (!_client) {
    if (!ENV.supabaseUrl || !ENV.supabaseServiceRoleKey) {
      throw new Error(
        "SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not configured"
      );
    }
    _client = createClient(ENV.supabaseUrl, ENV.supabaseServiceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  }
  return _client;
}
