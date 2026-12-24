import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { checkSession } from "./checkSession";
import { HOME_PATH, LOGIN_PATH, routeFor } from "./routeFor";
import { supabaseEnv } from "./supabaseEnv";

type CookieStore = Awaited<ReturnType<typeof cookies>>;

function clientFor(cookieStore: CookieStore, limitedFetch?: typeof fetch) {
  const { url, key } = supabaseEnv();

  return createServerClient(url, key, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // A page can't set cookies while it renders. The proxy has already
          // refreshed them for this request.
        }
      },
    },
    ...(limitedFetch && { global: { fetch: limitedFetch } }),
  });
}

/** Builds a client that acts as the logged-in user, under row-level security. */
export async function serverClient() {
  return clientFor(await cookies());
}

/**
 * Next treats the proxy as a routing step, not an access check, so app pages
 * call this as well. Row-level security stays the final check. With no answer
 * from the login service it goes to Log In, where the proxy checks again and
 * shows the outage page.
 */
export async function requireSession(): Promise<void> {
  const cookieStore = await cookies();
  const stage = await checkSession(
    (limitedFetch) => clientFor(cookieStore, limitedFetch).auth,
  );
  const target =
    stage === "unchecked" ? LOGIN_PATH : routeFor(HOME_PATH, stage);
  if (target !== null) redirect(target);
}
