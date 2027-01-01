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
import { AppSidebar, items } from "@/components/app-sidebar";
import { Notice } from "@/components/ui/notice";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import type { DataSource } from "@/lib/dataSource";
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

/** The day where the visitor is, so nobody sees next month on the last evening of this one. */
function visitorsDay(): string {
  const now = new Date();
  const [month, day] = [now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, "0"));
  return `${now.getFullYear()}-${month}-${day}`;
}

/**
 * The demo around its screens. It starts the sample data once for the whole visit, so a
 * change lasts from screen to screen, and a reload starts over.
 */
export function DemoShell({ children }: { children: ReactNode }) {
  const [start, setStart] = useState<Start>("starting");

  const stop = useCallback(() => setStart("stopped"), []);

  useEffect(() => {
    let isShown = true;
    // Kept from the first address, because the links inside the demo leave it out.
    const embedded = new URLSearchParams(window.location.search).has("embed");
    startDemo(visitorsDay()).then(
      (demo) => isShown && setStart({ demo: runningDemo(demo, stop), embedded }),
      () => isShown && stop(),
    );
    return () => {
      isShown = false;
    };
  }, [stop]);

  const isReady = typeof start === "object";
  return (
    <>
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
            {start === "stopped" && (
              <Notice
                message={{
                  tone: "error",
                  text: "The demo stopped working. Reload the page to start it again.",
                }}
              />
            )}
            {isReady && (
              <StartedDemo value={start.demo}>{children}</StartedDemo>
            )}
          </main>
        </SidebarInset>
      </SidebarProvider>
    </>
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
