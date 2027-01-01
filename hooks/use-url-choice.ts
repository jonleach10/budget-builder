import { useEffect, useEffectEvent, useState } from "react";
import { asAddressed, choose, heldChoice, onThisPage, type HeldChoice } from "@/lib/urlChoice";

/**
 * A choice shown from data the screen already holds, kept in the address. Gives
 * the choice to show, and a function that shows another at once and pushes its
 * address, with no request to the server.
 */
export function useUrlChoice<Choice extends string>(
  fromUrl: Choice,
  /** The choice an address names, and the address of a choice. */
  { read, hrefOf }: { read: (search: URLSearchParams) => Choice; hrefOf: (choice: Choice) => string },
): readonly [Choice, (next: Choice) => void] {
  const [held, setHeld] = useState<HeldChoice<Choice>>({
    fromUrl,
    chosen: fromUrl,
  });
  const shown = heldChoice(held, fromUrl);
  if (shown !== held) setHeld(shown);

  // The router can be behind when Back comes: by a moment after a click, and until the
  // save ends while one runs. The browser's own address is right at once.
  const goByAddress = useEffectEvent(() => {
    const addressed = read(new URLSearchParams(window.location.search));
    setHeld((current) => asAddressed(current, addressed));
  });
  useEffect(() => {
    const { pathname } = window.location;
    const onPopState = () => {
      // Back to another page leaves this one as it is until it goes.
      if (window.location.pathname === pathname) goByAddress();
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  return [
    shown.chosen,
    (next: Choice) =>
      choose(
        shown,
        next,
        setHeld,
        (choice) => onThisPage(hrefOf(choice), window.location.pathname),
        window.history,
      ),
  ];
}
