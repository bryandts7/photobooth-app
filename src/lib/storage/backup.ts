import { BACKUP_FOLDER_KEY, deleteSetting, getSetting, setSetting, type BackupStatus, type SessionRecord } from "./db";

// Copies every session into a folder on this laptop that staff pick once
// (Chrome's File System Access API). Chrome may ask to allow access again
// after it restarts; `ensurePermission(…, true)` must then run from a click.

export const backupSupported = () => typeof window !== "undefined" && typeof window.showDirectoryPicker === "function";

export async function chooseBackupFolder() {
  const handle = await window.showDirectoryPicker!({ id: "photobooth-backup", mode: "readwrite", startIn: "pictures" });
  await setSetting(BACKUP_FOLDER_KEY, handle);
  return handle;
}

export async function forgetBackupFolder() {
  await deleteSetting(BACKUP_FOLDER_KEY);
}

export async function getBackupFolder() {
  return getSetting<FileSystemDirectoryHandle>(BACKUP_FOLDER_KEY);
}

/** True if we may write. With `ask`, shows Chrome's prompt (only works during a click). */
export async function ensurePermission(handle: FileSystemDirectoryHandle, ask: boolean) {
  const opts = { mode: "readwrite" } as const;
  if ((await handle.queryPermission(opts)) === "granted") return true;
  if (!ask) return false;
  try {
    return (await handle.requestPermission(opts)) === "granted";
  } catch {
    return false; // no user gesture, or the prompt was dismissed
  }
}

const safeName = (name: string) => name.replace(/[\\/:*?"<>|]/g, "-").trim();

/** Writes the session to `<backup folder>/<event>/<session folder>/`. */
export async function backupSession(
  session: SessionRecord,
  opts: { ask: boolean; only?: string[] },
): Promise<SessionRecord["backup"]> {
  const root = await getBackupFolder();
  if (!root) return { status: "no-folder" };
  if (!(await ensurePermission(root, opts.ask))) return { status: "no-permission" };
  try {
    const eventDir = await root.getDirectoryHandle(safeName(session.eventName), { create: true });
    const dir = await eventDir.getDirectoryHandle(safeName(session.folderName), { create: true });
    for (const file of session.files.filter((f) => !opts.only || opts.only.includes(f.name))) {
      const writable = await (await dir.getFileHandle(file.name, { create: true })).createWritable();
      await writable.write(file.blob);
      await writable.close();
    }
    return { status: "saved" };
  } catch (err) {
    return { status: "failed", error: err instanceof Error ? err.message : String(err) };
  }
}

export const BACKUP_LABELS: Record<BackupStatus, string> = {
  saved: "Saved to backup folder",
  "no-folder": "No backup folder chosen",
  "no-permission": "Backup folder needs permission",
  failed: "Backup failed",
};
