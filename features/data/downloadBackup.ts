import type { NoticeMessage } from "@/components/ui/notice";
import { reportInBrowser } from "@/features/monitoring/reportInBrowser";
import type { Reporter } from "@/features/monitoring/reporter";
import type { BackupFile, BackupResult } from "./makeBackup";

const MADE =
  "Backup made. Look for the file in your downloads, then move it to a folder that isn't synced.";

/** Shown when the code that makes a backup can't be fetched, such as offline or after an update. */
const NOT_STARTED =
  "The backup didn't start, so no file was made. Reload the page and try again.";

const NOT_SAVED = "The backup file couldn't be downloaded. Try the backup again.";

/** Long enough for the browser to take the file before its address goes. */
const ADDRESS_LIFETIME_MS = 60_000;

export type DownloadDeps = {
  /** Loaded on click, so Supabase's browser client and the zip code stay out of the page's JavaScript. */
  load: () => Promise<() => Promise<BackupResult>>;
  save: (file: BackupFile) => void;
  /** Hears about code that can't be loaded and a file that can't be saved. `load` gives the backup its own. */
  report: Reporter;
};

/** Hands the file to the browser, straight from memory. It never goes to a server. */
function saveFile({ name, bytes }: BackupFile): void {
  const address = URL.createObjectURL(new Blob([bytes], { type: "application/zip" }));
  const link = document.createElement("a");
  link.href = address;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(address), ADDRESS_LIFETIME_MS);
}

const BROWSER: DownloadDeps = {
  load: async () => {
    const [{ makeBackupInTab }, { browserClient }] = await Promise.all([
      import("./tabSession"),
      import("@/features/auth/browserAuth"),
    ]);
    return () => makeBackupInTab(browserClient(), new Date(), reportInBrowser);
  },
  save: saveFile,
  report: reportInBrowser,
};

/**
 * Makes a backup and downloads it, and gives the message to show. The browser
 * never says whether the file reached the disk, so the message doesn't claim it.
 */
export async function downloadBackup(deps: DownloadDeps = BROWSER): Promise<NoticeMessage> {
  let make: () => Promise<BackupResult>;
  try {
    make = await deps.load();
  } catch (error) {
    deps.report(error);
    return { tone: "error", text: NOT_STARTED };
  }

  const result = await make();
  if (!result.ok) return { tone: "error", text: result.message };

  try {
    deps.save(result.file);
  } catch (error) {
    deps.report(error);
    return { tone: "error", text: NOT_SAVED };
  }
  return { tone: "done", text: MADE };
}
