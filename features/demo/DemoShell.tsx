"use client";

import {
  createContext,
  startTransition,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import { AppSidebar, items } from "@/components/app-sidebar";
import { FetchesAhead } from "@/components/intent-link";
import { Notice } from "@/components/ui/notice";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { ownersToday } from "@/features/savings/balanceInput";
import type { DataSource } from "@/lib/dataSource";
import { CrashCatcher } from "./CrashCatcher";
import { DemoBar } from "./DemoBar";
import { SCREENS } from "./settings";
import { startDemo, type Demo } from "./startDemo";

export type RunningDemo = Demo & {
  /** Reads again what is on screen now, after a change. It waits until every read is done. */
  changed: () => Promise<void>;
  /** Has a screen read again after each change, until it calls what this gives back. */
  onChange: (readAgain: () => Promise<void>) => () => void;
  /** Shows that the demo has to be started again. */
  stop: () => void;
};

const StartedDemo = createContext<RunningDemo | null>(null);

type Start = { demo: RunningDemo; embedded: boolean } | "starting" | "stopped";

const STOPPED = (
  <Notice
    message={{
      tone: "error",
      text: "The demo stopped working. Reload the page to start it again.",
    }}
  />
);

/** The demo with its screens told of each change. */
function runningDemo(demo: Demo, stop: () => void): RunningDemo {
  const screens = new Set<() => Promise<void>>();
  return {
    ...demo,
    stop,
    async changed() {
      await Promise.all([...screens].map((readAgain) => readAgain()));
    },
    onChange(readAgain) {
      screens.add(readAgain);
      return () => screens.delete(readAgain);
    },
  };
}

/**
 * The demo around its screens. It starts the sample data once for the whole visit, so a
 * change lasts from screen to screen, and a reload starts over.
 */
export function DemoShell({ children }: { children: ReactNode }) {
  const [start, setStart] = useState<Start>("starting");
  const path = usePathname();

  const stop = useCallback(() => setStart("stopped"), []);

  useEffect(() => {
    let isShown = true;
    // The address can say so too, but the links inside the demo leave that out, and a reload then asks again.
    const embedded = window.self !== window.top || new URLSearchParams(window.location.search).has("embed");
    startDemo(ownersToday()).then(
      (demo) => isShown && setStart({ demo: runningDemo(demo, stop), embedded }),
      () => isShown && stop(),
    );
    return () => {
      isShown = false;
    };
  }, [stop]);

  const isReady = typeof start === "object";
  return (
    <FetchesAhead value={false}>
      <DemoBar embedded={isReady && start.embedded} />
      <SidebarProvider remembers={false}>
        <AppSidebar
          screens={items.filter(({ url }) => SCREENS.includes(url))}
          // Below the bar, which is 44 pixels high here and stays in view.
          className="md:top-11 md:h-[calc(100svh-2.75rem)]"
        />
        <SidebarInset className="relative flex flex-1 flex-col">
          <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-2 md:hidden">
            <SidebarTrigger className="size-11" />
            <span className="text-body-sm font-medium text-moon-mist">Budget Builder</span>
          </header>
          <main className="flex-1 overflow-auto p-8">
            {start === "stopped" && STOPPED}
            {isReady && (
              <CrashCatcher key={path} instead={STOPPED}>
                <StartedDemo value={start.demo}>{children}</StartedDemo>
              </CrashCatcher>
            )}
          </main>
        </SidebarInset>
      </SidebarProvider>
    </FetchesAhead>
  );
}

/** The started demo, which every screen inside the shell has. */
export function useDemo(): RunningDemo {
  const demo = useContext(StartedDemo);
  if (demo === null) throw new Error("A demo screen needs a DemoShell around it.");
  return demo;
}

/**
 * What a screen shows, read the way its real page reads it. `key` names what was asked
 * for, such as a month. Until a new answer is in, the last one stays on screen, because
 * an empty moment would take the screen's own state with it.
 *
 * After a change it reads again, and shows the answer in a transition. So React keeps what
 * the screen shows early, such as a saved amount, until both are ready, and swaps them at
 * once, as with the app's own replies.
 */
export function useDemoScreen<Screen>(
  load: (source: DataSource, today: string) => Promise<Screen>,
  key: string,
): Screen | undefined {
  const { client, today, stop, onChange } = useDemo();
  const [shown, setShown] = useState<Screen>();

  useEffect(() => {
    let isWanted = true;
    const source: DataSource = {
      connect: async () => client,
      // The screen says what is missing, as in the app. This says why, to whoever looks.
      report: (failure) => console.error(failure),
    };
    async function read(show: (screen: Screen) => void): Promise<void> {
      try {
        const screen = await load(source, today);
        if (isWanted) show(screen);
      } catch (failure) {
        console.error(failure);
        if (isWanted) stop();
      }
    }

    void read(setShown);
    const leave = onChange(() => read((screen) => startTransition(() => setShown(screen))));
    return () => {
      isWanted = false;
      leave();
    };
    // The key stands for everything `load` reads from the address.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new function each render asks for nothing new
  }, [client, today, stop, onChange, key]);

  return shown;
}
