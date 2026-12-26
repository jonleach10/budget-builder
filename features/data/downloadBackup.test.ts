import { describe, expect, it, vi } from "vitest";
import { ignoreReports } from "@/features/monitoring/__fixtures__/fakeReporter";
import { downloadBackup } from "./downloadBackup";
import type { BackupFile } from "./makeBackup";

const FILE: BackupFile = { name: "backup.zip", bytes: new Uint8Array([1, 2, 3]) };

describe("downloadBackup", () => {
  it("saves the file once and says where to move it", async () => {
    const save = vi.fn();

    const notice = await downloadBackup({
      load: async () => async () => ({ ok: true, file: FILE }),
      save,
      report: ignoreReports,
    });

    expect(save.mock.calls).toEqual([[FILE]]);
    expect(notice).toEqual({
      tone: "done",
      text: "Backup made. Look for the file in your downloads, then move it to a folder that isn't synced.",
    });
  });

  it("saves nothing when the backup fails, and shows its message", async () => {
    const save = vi.fn();

    const notice = await downloadBackup({
      load: async () => async () => ({ ok: false, message: "The rules table came back incomplete." }),
      save,
      report: ignoreReports,
    });

    expect(save).not.toHaveBeenCalled();
    expect(notice).toEqual({
      tone: "error",
      text: "The rules table came back incomplete.",
    });
  });

  it("asks for a reload when the backup's code can't be fetched, such as after an update", async () => {
    const save = vi.fn();

    const notice = await downloadBackup({
      load: () => Promise.reject(new Error("SYNTHETIC chunk address")),
      save,
      report: ignoreReports,
    });

    expect(save).not.toHaveBeenCalled();
    expect(notice).toEqual({
      tone: "error",
      text: "The backup didn't start, so no file was made. Reload the page and try again.",
    });
  });

  it("says so when the browser won't take the file, without the browser's own words", async () => {
    const notice = await downloadBackup({
      load: async () => async () => ({ ok: true, file: FILE }),
      save: () => {
        throw new Error("SYNTHETIC browser text");
      },
      report: ignoreReports,
    });

    expect(notice).toEqual({
      tone: "error",
      text: "The backup file couldn't be downloaded. Try the backup again.",
    });
  });
});
