import { createServerClient } from "@supabase/ssr";
import type { NextRequest } from "next/server";
import { routeRequest } from "@/features/auth/routeRequest";
import { supabaseEnv } from "@/features/auth/supabaseEnv";
import { contentSecurityPolicy, POLICY_HEADER } from "@/lib/contentSecurityPolicy";

/** Null in development, where React needs eval and the policy would block it. */
function policyFor(supabaseUrl: string): string | null {
  if (process.env.NODE_ENV !== "production") return null;
  // Next only fills these in during a build when they're written out in full.
  return contentSecurityPolicy(crypto.randomUUID(), [supabaseUrl, process.env.NEXT_PUBLIC_SENTRY_DSN]);
}

export async function proxy(request: NextRequest) {
  const { url, key } = supabaseEnv();
  const policy = policyFor(url);
  // Next reads the nonce from the request, and puts it on the page's scripts.
  if (policy !== null) request.headers.set(POLICY_HEADER, policy);

  const response = await routeRequest(
    request,
    (cookies, limitedFetch) =>
      createServerClient(url, key, { cookies, global: { fetch: limitedFetch } })
        .auth,
  );
  if (policy !== null) response.headers.set(POLICY_HEADER, policy);
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon\\.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
