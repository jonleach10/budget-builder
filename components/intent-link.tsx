"use client";

import { createContext, useContext, useState, type ComponentProps } from "react";
import Link from "next/link";

/**
 * Whether a link fetches its whole page ahead. Until the pointer or focus comes
 * to it, a link fetches nothing: the app's screens have no loading shell, so
 * Next's default would fetch only the route's shape, through the proxy's
 * session check, for every link on screen. Once it has, the whole page, data
 * included, so the click is instant however long the server takes.
 */
export function prefetchFor(intent: boolean, fetchesAhead: boolean): boolean {
  return intent && fetchesAhead;
}

/**
 * Off in the demo. In a static build, a click that comes while Next is still fetching the
 * same page ahead can leave it waiting forever: it asks for the page's data at an address
 * that has only the page itself. The demo's pages are small files, so a click fetches them.
 */
export const FetchesAhead = createContext(true);

/**
 * A link to a page that needs new data, such as the next month, fetched in full
 * when the owner shows they may click it: a hover, a touch or keyboard focus.
 * It stays that way while it's on screen, so when its address moves on, as the
 * month arrows' do after a click, the new address is fetched ahead too.
 */
export function IntentLink({
  onMouseEnter,
  onMouseMove,
  onTouchStart,
  onFocus,
  ...props
}: Omit<ComponentProps<typeof Link>, "prefetch">) {
  const [intent, setIntent] = useState(false);
  const show = () => setIntent(true);
  const fetchesAhead = useContext(FetchesAhead);

  return (
    <Link
      {...props}
      prefetch={prefetchFor(intent, fetchesAhead)}
      onMouseEnter={(event) => {
        show();
        onMouseEnter?.(event);
      }}
      onMouseMove={(event) => {
        if (!intent) show();
        onMouseMove?.(event);
      }}
      onTouchStart={(event) => {
        show();
        onTouchStart?.(event);
      }}
      onFocus={(event) => {
        show();
        onFocus?.(event);
      }}
    />
  );
}
