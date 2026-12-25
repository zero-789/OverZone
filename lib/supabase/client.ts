"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

// One browser client for the whole tab. The publishable key is meant to be public;
// row level security in the database is what keeps each user's data private.
let client: SupabaseClient | null = null;
export function supabase(): SupabaseClient {
  return (client ??= createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { cookieOptions: { secure: location.protocol === "https:" } }, // the login never travels unencrypted; plain http is only for local tests
  ));
}
