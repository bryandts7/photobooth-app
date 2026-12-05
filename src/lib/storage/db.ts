import { openDB, type DBSchema, type IDBPDatabase } from "idb";

export interface SessionFile {
  name: string;
  blob: Blob;
}

export type BackupStatus = "saved" | "no-folder" | "no-permission" | "failed";

/** A finished guest session. Kept in the browser until it's safely in Google Drive. */
export interface SessionRecord {
  id: string;
  eventName: string;
  booth: string;
  number: number;
  /** Short name printed and shown to staff, e.g. "A-014". */
  label: string;
  /** Folder name in the backup folder and in Drive, e.g. "A-014 – 19.42". */
  folderName: string;
  templateId: string;
  createdAt: number;
  files: SessionFile[];
  backup: { status: BackupStatus; error?: string };
  /** Drive event folder the session uploads into (the event chosen when it was saved). */
  eventFolderId?: string;
  /** Drive folder for this session: a reserved ID, so the QR works before upload. */
  driveFolderId?: string;
  /** Link printed as a QR code on the strip. */
  qrUrl?: string;
  /** The 9:16 story video, made in the background after the strip prints. */
  video?: { status: "making" | "done" | "failed" | "unsupported"; error?: string };
  upload: {
    status: "waiting" | "uploaded" | "failed";
    attempts: number;
    lastError?: string;
    uploadedAt?: number;
    folderCreated?: boolean;
    /** Drive file ID per uploaded file name, so retries don't upload twice. */
    fileIds?: Record<string, string>;
  };
}

interface BoothDB extends DBSchema {
  sessions: { key: string; value: SessionRecord; indexes: { createdAt: number } };
  settings: { key: string; value: unknown };
}

let dbPromise: Promise<IDBPDatabase<BoothDB>> | null = null;

function db() {
  dbPromise ??= openDB<BoothDB>("photobooth", 1, {
    upgrade(d) {
      d.createObjectStore("sessions", { keyPath: "id" }).createIndex("createdAt", "createdAt");
      d.createObjectStore("settings");
    },
  });
  return dbPromise;
}

export async function getSetting<T>(key: string): Promise<T | undefined> {
  return (await (await db()).get("settings", key)) as T | undefined;
}

export async function setSetting(key: string, value: unknown) {
  await (await db()).put("settings", value, key);
}

export async function deleteSetting(key: string) {
  await (await db()).delete("settings", key);
}

/** Next session number for this booth at this event (1, 2, 3…). Survives reloads. */
export async function nextSessionNumber(eventName: string, booth: string) {
  const tx = (await db()).transaction("settings", "readwrite");
  const key = `counter|${eventName}|${booth}`;
  const next = (((await tx.store.get(key)) as number | undefined) ?? 0) + 1;
  await tx.store.put(next, key);
  await tx.done;
  return next;
}

export async function saveSession(session: SessionRecord) {
  await (await db()).put("sessions", session);
}

/** Newest first. */
export async function listSessions() {
  return (await (await db()).getAllFromIndex("sessions", "createdAt")).reverse();
}

export async function getSession(id: string) {
  return (await db()).get("sessions", id);
}

// Settings keys.
export const BOOTH_NAME_KEY = "boothName";
export const BACKUP_FOLDER_KEY = "backupFolder";
export const DEFAULT_BOOTH_NAME = "A";

export async function getBoothName() {
  return (await getSetting<string>(BOOTH_NAME_KEY)) || DEFAULT_BOOTH_NAME;
}
