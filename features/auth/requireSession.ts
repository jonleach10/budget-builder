import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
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
 * One check, and one time limit, for a page and its layout. Next shares equal
 * calls within a render, but not ones that can be stopped, as these can. React
 * keeps the answer for one render only, and an action checks every time.
 */
const checkThisRender = cache(async () => {
  const cookieStore = await cookies();
  return checkSession((limitedFetch) => clientFor(cookieStore, limitedFetch).auth);
});

/**
 * Next treats the proxy as a routing step, not an access check, so app pages
 * call this as well. Row-level security stays the final check. With no answer
 * from the login service it goes to Log In, where the proxy checks again and
 * shows the outage page.
 */
export async function requireSession(): Promise<void> {
  const stage = await checkThisRender();
  const target =
    stage === "unchecked" ? LOGIN_PATH : routeFor(HOME_PATH, stage);
  if (target !== null) redirect(target);
}
