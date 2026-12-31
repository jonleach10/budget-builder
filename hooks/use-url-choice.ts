import { useEffect, useState } from "react";
import { asAddressed, choose, heldChoice, type HeldChoice } from "@/lib/urlChoice";

/**
 * A choice shown from data the screen already holds, kept in the address. Gives
 * the choice to show, and a function that shows another at once and pushes its
 * address, with no request to the server.
 */
export function useUrlChoice<Choice extends string>(
  fromUrl: Choice,
  hrefOf: (choice: Choice) => string,
): readonly [Choice, (next: Choice) => void] {
  const [held, setHeld] = useState<HeldChoice<Choice>>({
    fromUrl,
    chosen: fromUrl,
  });
  const shown = heldChoice(held, fromUrl);
  if (shown !== held) setHeld(shown);

  // Back can come before the router has taken in the choice's address. It then goes
  // from the address before to the same one, and `fromUrl` never changes.
  useEffect(() => {
    const goByAddress = () => setHeld(asAddressed);
    window.addEventListener("popstate", goByAddress);
    return () => window.removeEventListener("popstate", goByAddress);
  }, []);

  return [
    shown.chosen,
    (next: Choice) => choose(shown, next, setHeld, hrefOf, window.history),
  ];
}
