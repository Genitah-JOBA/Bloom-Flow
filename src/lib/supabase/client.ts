"use client";

import { createBrowserClient } from "@supabase/ssr";
import { SUPABASE_KEY, SUPABASE_URL } from "./config";
import type { Database } from "./database.types";

/** Client Supabase côté navigateur (Client Components). Soumis à la RLS comme le serveur. */
export function createClient() {
  return createBrowserClient<Database>(SUPABASE_URL, SUPABASE_KEY);
}
