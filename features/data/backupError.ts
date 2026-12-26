export type BackupErrorCode =
  | "app-newer"
  | "app-older"
  | "changed-meanwhile"
  | "nothing-readable"
  | "table-incomplete";

/**
 * A backup that read its tables and stopped. It takes a code only, because a
 * backup holds every row in memory when it stops. makeBackup.ts has the messages.
 */
export class BackupError extends Error {
  readonly code: BackupErrorCode;

  constructor(code: BackupErrorCode) {
    super("A backup stopped before it made a file.");
    this.name = "BackupError";
    this.code = code;
  }
}
