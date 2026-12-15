"use client";

import { useState, type ComponentProps } from "react";
import Link from "next/link";

/**
 * Whether a link fetches its whole page ahead. Until the pointer or focus comes
 * to it, a link fetches only the page's loading shell as it scrolls into view,
 * as every link does. Once it has, the page's data too, so the click is instant
 * however long the server takes.
 */
export function prefetchFor(intent: boolean): true | null {
  return intent ? true : null;
}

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

  return (
    <Link
      {...props}
      prefetch={prefetchFor(intent)}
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
