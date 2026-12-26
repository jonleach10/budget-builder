import { useLayoutEffect } from "react";

/**
 * Names the browser's tab for as long as the component shows, then puts back the
 * name it covered. A `<title>` in the page isn't enough: after a click, Next adds
 * the screen's own title above it, sometimes once the page already shows, and the
 * browser reads the first one.
 */
export function useTabTitle(title: string): void {
  useLayoutEffect(() => {
    let covered = document.title;
    // With no title in the page yet, naming the tab adds one that React doesn't know about.
    let added: Element | null = null;
    const hold = () => {
      if (document.title === title) return;
      covered = document.title;
      const untitled = document.head.querySelector("title") === null;
      document.title = title;
      if (untitled) added = document.head.querySelector("title");
    };
    hold();
    const observer = new MutationObserver(hold);
    observer.observe(document.head, { childList: true, characterData: true, subtree: true });

    return () => {
      observer.disconnect();
      added?.remove();
      // Already the next screen's name if that screen came first.
      if (document.title === title) document.title = covered;
    };
  }, [title]);
}
