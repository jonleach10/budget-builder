/** The benchmark's command-line options, read without side effects. */

import { AUTH_MODES, type AuthMode } from "./latencyProxy.ts";

export const SECTIONS = [
  "build",
  "pages",
  "nav",
  "interactions",
  "import",
  "auth",
  "db",
  "shots",
] as const;

export type BenchSection = (typeof SECTIONS)[number];

export type BenchOptions = {
  label: string;
  scale: number;
  runs: number;
  navRuns: number;
  interactionRuns: number;
  importRuns: number;
  importSizes: number[];
  authRuns: number;
  dbRuns: number;
  sections: BenchSection[];
  shotDir: string | null;
  /**
   * Added to each Supabase request and to each response, through
   * bench/latencyProxy.ts. 20, the default, is hosted Supabase from a laptop,
   * about 40 ms a round trip; --latency 0 adds none.
   */
  latencyMs: number;
  /**
   * hs256, the default, makes every token check call Auth, as the hosted
   * project does; es256 checks tokens locally, as the sandbox signs them.
   */
  auth: AuthMode;
  /** The highest 1-minute load average to start at, or null for the default (bench/load.ts). */
  maxLoad: number | null;
  /** Start even when the machine is busier than maxLoad. */
  allowBusy: boolean;
  keepServer: boolean;
  outDir: string;
};

/** Every section but shots, which only runs when asked for with --shots. */
const DEFAULT_SECTIONS = SECTIONS.filter((section) => section !== "shots");

const LABEL_SHAPE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

function wholeNumber(flag: string, text: string | undefined, minimum: number): number {
  const value = Number(text);
  if (text === undefined || !Number.isInteger(value) || value < minimum) {
    throw new Error(`Give ${flag} a whole number of ${minimum} or more.`);
  }
  return value;
}

function sectionList(flag: string, text: string | undefined): BenchSection[] {
  const names = (text ?? "").split(",").filter(Boolean);
  const unknown = names.filter((name) => !(SECTIONS as readonly string[]).includes(name));
  if (names.length === 0 || unknown.length > 0) {
    throw new Error(`Give ${flag} one or more of: ${SECTIONS.join(", ")}.`);
  }
  return names as BenchSection[];
}

export function parseArgs(argv: readonly string[]): BenchOptions {
  const options: Omit<BenchOptions, "label"> & { label: string | null } = {
    label: null,
    scale: 1,
    runs: 7,
    navRuns: 3,
    interactionRuns: 7,
    importRuns: 3,
    importSizes: [2_000, 10_000],
    authRuns: 5,
    dbRuns: 3,
    sections: [...DEFAULT_SECTIONS],
    shotDir: null,
    latencyMs: 20,
    auth: "hs256",
    maxLoad: null,
    allowBusy: false,
    keepServer: false,
    outDir: "bench/results",
  };
  let only: BenchSection[] | null = null;
  let skip: BenchSection[] = [];
  let interactionRunsSet = false;

  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index];
    const value = argv[index + 1];
    const takesValue = () => {
      index += 1;
      return value;
    };

    switch (flag) {
      case "--label":
        options.label = takesValue() ?? null;
        break;
      case "--scale": {
        const scale = Number(takesValue());
        if (!Number.isFinite(scale) || scale < 1) throw new Error("Give --scale a number of 1 or more.");
        options.scale = scale;
        break;
      }
      case "--runs":
        options.runs = wholeNumber(flag, takesValue(), 1);
        break;
      case "--nav-runs":
        options.navRuns = wholeNumber(flag, takesValue(), 1);
        break;
      case "--interaction-runs":
        options.interactionRuns = wholeNumber(flag, takesValue(), 1);
        interactionRunsSet = true;
        break;
      case "--import-runs":
        options.importRuns = wholeNumber(flag, takesValue(), 1);
        break;
      case "--import-sizes":
        options.importSizes = (takesValue() ?? "")
          .split(",")
          .map((size) => wholeNumber(flag, size, 1));
        break;
      case "--auth-runs":
        options.authRuns = wholeNumber(flag, takesValue(), 1);
        break;
      case "--db-runs":
        options.dbRuns = wholeNumber(flag, takesValue(), 1);
        break;
      case "--only":
        only = sectionList(flag, takesValue());
        break;
      case "--skip":
        skip = sectionList(flag, takesValue());
        break;
      case "--shots":
        options.shotDir = takesValue() ?? null;
        if (options.shotDir === null || options.shotDir.startsWith("--")) {
          throw new Error("Give --shots a folder.");
        }
        break;
      case "--latency": {
        const latency = Number(takesValue());
        if (!Number.isFinite(latency) || latency < 0) {
          throw new Error("Give --latency a number of milliseconds, 0 or more.");
        }
        options.latencyMs = latency;
        break;
      }
      case "--auth": {
        const auth = takesValue();
        if (!(AUTH_MODES as readonly (string | undefined)[]).includes(auth)) {
          throw new Error(`Give --auth one of: ${AUTH_MODES.join(", ")}.`);
        }
        options.auth = auth as AuthMode;
        break;
      }
      case "--max-load": {
        const maxLoad = Number(takesValue());
        if (!Number.isFinite(maxLoad) || maxLoad <= 0) {
          throw new Error("Give --max-load a number above 0.");
        }
        options.maxLoad = maxLoad;
        break;
      }
      case "--allow-busy":
        options.allowBusy = true;
        break;
      case "--keep-server":
        options.keepServer = true;
        break;
      case "--out":
        options.outDir = takesValue() ?? options.outDir;
        break;
      default:
        throw new Error(`Unknown option ${flag}. See bench/README.md.`);
    }
  }

  if (options.label === null || !LABEL_SHAPE.test(options.label)) {
    throw new Error("Give --label a name of letters, digits, dots, dashes or underscores.");
  }
  if (!interactionRunsSet) options.interactionRuns = options.runs;

  let sections = only ?? [...DEFAULT_SECTIONS];
  if (options.shotDir !== null && !sections.includes("shots")) sections = [...sections, "shots"];
  sections = sections.filter((section) => !skip.includes(section));
  if (sections.includes("shots") && options.shotDir === null) {
    options.shotDir = "bench/.shots";
  }

  return { ...options, label: options.label, sections };
}

/** Such as 20261215-0930, in local time, for a result's file name. */
export function stamp(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`;
}
