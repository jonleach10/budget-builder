"use client";

import {
  createContext,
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

type RunningDemo = Demo & {
  /** Shows that the demo has to be started again. */
  stop: () => void;
};

const StartedDemo = createContext<RunningDemo | null>(null);

type Start = { demo: Demo; embedded: boolean } | "starting" | "stopped";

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

  useEffect(() => {
    let isShown = true;
    // Kept from the first address, because the links inside the demo leave it out.
    const embedded = new URLSearchParams(window.location.search).has("embed");
    startDemo(visitorsDay()).then(
      (demo) => isShown && setStart({ demo, embedded }),
      () => isShown && setStart("stopped"),
    );
    return () => {
      isShown = false;
    };
  }, []);

  const stop = useCallback(() => setStart("stopped"), []);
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
              <StartedDemo value={{ ...start.demo, stop }}>{children}</StartedDemo>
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
 */
export function useDemoScreen<Screen>(
  load: (source: DataSource, today: string) => Promise<Screen>,
  key: string,
): Screen | undefined {
  const { client, today, stop } = useDemo();
  const [shown, setShown] = useState<Screen>();

  useEffect(() => {
    let isWanted = true;
    const source: DataSource = {
      connect: async () => client,
      // The screen says what is missing, as in the app. This says why, to whoever looks.
      report: (failure) => console.error(failure),
    };
    load(source, today).then((screen) => {
      if (isWanted) setShown(screen);
    }, (failure: unknown) => {
      console.error(failure);
      if (isWanted) stop();
    });
    return () => {
      isWanted = false;
    };
    // The key stands for everything `load` reads from the address.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new function each render asks for nothing new
  }, [client, today, stop, key]);

  return shown;
}
