import "react-native-url-polyfill/auto";

import { createClient, processLock } from "@supabase/supabase-js";

import { installLaunchTraceFetch } from "./launch-trace";

installLaunchTraceFetch();

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabasePublishableKey =
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const isSupabaseConfigured = Boolean(
  supabaseUrl && supabasePublishableKey,
);

export const supabase =
  supabaseUrl && supabasePublishableKey
    ? createClient(supabaseUrl, supabasePublishableKey, {
        auth: {
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
          lock: processLock,
        },
        global: {
          fetch: (input, init) => globalThis.fetch(input, init),
        },
      })
    : null;
