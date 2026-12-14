"use client";

import { createBrowserClient } from "@supabase/ssr";

const DESIGN_AUTH_COOKIE_NAME = "kiki_design_auth";

export function createDesignBrowserClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !supabaseKey) {
    throw new Error("Konfigurasi Supabase Jasa Desain belum ditemukan.");
  }

  return createBrowserClient(supabaseUrl, supabaseKey, {
    cookieOptions: { name: DESIGN_AUTH_COOKIE_NAME },
    isSingleton: false,
  });
}
