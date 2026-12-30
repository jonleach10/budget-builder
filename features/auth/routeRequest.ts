import type { CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { checkSession } from "./checkSession";
import { LOGGED_OUT_REPLY } from "@/lib/loggedOut";
import type { AuthReader } from "./readAuthStage";
import { LOGIN_UNAVAILABLE_PATH, routeFor } from "./routeFor";

export type CookieAdapter = {
  getAll(): { name: string; value: string }[];
  setAll(
    cookies: { name: string; value: string; options: CookieOptions }[],
    headers: Record<string, string>,
  ): void;
};

/** A page opened by its address or reloaded, not a save, a click or a fetch. */
function isPageLoad(request: NextRequest): boolean {
  const accepts = request.headers.get("accept") ?? "";
  return request.method === "GET" && accepts.includes("text/html");
}

/**
 * Nobody knows whether this request is logged in, so it goes no further. A page
 * load shows the outage page at the address asked for. Anything else gets a bare
 * refusal, because a save sent on to a page would run there.
 */
function refuseUnchecked(request: NextRequest): NextResponse {
  const response = isPageLoad(request)
    ? NextResponse.rewrite(new URL(LOGIN_UNAVAILABLE_PATH, request.url), {
        request,
        status: 503,
      })
    : new NextResponse("The login service can't be reached.", { status: 503 });
  response.headers.set("cache-control", "no-store");
  return response;
}

/**
 * A redirect would send the save on to Log In, where nothing can answer it, and
 * the page would say the server can't be reached.
 */
function refuseLoggedOut(): NextResponse {
  return new NextResponse(LOGGED_OUT_REPLY, {
    status: 401,
    headers: { "content-type": "text/plain", "cache-control": "no-store" },
  });
}

/**
 * Refreshes the session and picks where the request goes. Any answer but the
 * page itself has to carry the refreshed cookies, or the browser keeps a token
 * that no longer works and the next request reads as logged out.
 */
export async function routeRequest(
  request: NextRequest,
  connect: (cookies: CookieAdapter, limitedFetch: typeof fetch) => AuthReader,
): Promise<NextResponse> {
  let page = NextResponse.next({ request });
  const cacheHeaders: Record<string, string> = {};

  const cookieAdapter: CookieAdapter = {
    getAll: () => request.cookies.getAll(),
    setAll(cookies, headers) {
      for (const { name, value } of cookies) request.cookies.set(name, value);
      // The page's own request has to see the new cookies too, which takes a
      // new response built from the updated request.
      page = NextResponse.next({ request });
      for (const { name, value, options } of cookies) {
        page.cookies.set(name, value, options);
      }
      // Supabase only sends these on its first call.
      Object.assign(cacheHeaders, headers);
    },
  };

  const stage = await checkSession((limitedFetch) =>
    connect(cookieAdapter, limitedFetch),
  );

  let response = page;
  if (stage === "unchecked") {
    response = refuseUnchecked(request);
  } else {
    const target = routeFor(request.nextUrl.pathname, stage);
    if (target !== null && stage !== "signed-in" && request.method === "POST") {
      response = refuseLoggedOut();
    } else if (target !== null) {
      response = NextResponse.redirect(new URL(target, request.url));
    }
  }

  if (response !== page) {
    for (const cookie of page.cookies.getAll()) response.cookies.set(cookie);
  }
  for (const [name, value] of Object.entries(cacheHeaders)) {
    response.headers.set(name, value);
  }
  return response;
}
