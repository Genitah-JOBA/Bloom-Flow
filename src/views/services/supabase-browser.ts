"use client";

import { createBrowserClient } from "@supabase/ssr";
import { SUPABASE_KEY, SUPABASE_URL } from "@/shared/config";
import type { Database } from "@/shared/types/database.types";

/** Client Supabase côté navigateur (Client Components). Soumis à la RLS comme le serveur. */
export function createClient() {
  return createBrowserClient<Database>(SUPABASE_URL, SUPABASE_KEY);
}
