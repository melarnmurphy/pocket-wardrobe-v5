import { cache } from "react";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getPublicEnv } from "@/lib/env";
import type { Database } from "@/types/database";

/** One client per request, so that every loader on a page shares the same verified session. */
export const createClient = cache(async () => {
  const env = getPublicEnv();
  const cookieStore = await cookies();
  type CookieMutation = {
    name: string;
    value: string;
    options?: Parameters<typeof cookieStore.set>[2];
  };

  return createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookieValues: CookieMutation[]) {
          try {
            cookieValues.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options);
            });
          } catch {
            // Rendering cannot write cookies. proxy.ts has already refreshed the
            // session for this request, so nothing is lost here.
          }
        }
      }
    }
  );
});
