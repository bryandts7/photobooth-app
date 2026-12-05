import { listSessions, saveSession, type SessionRecord } from "@/lib/storage/db";
import { BoothError } from "./booth-api";
import { createFolder, uploadFile } from "./drive";
import { getDriveEvent, topUpReservedIds } from "./event";
import { notifySessionChange } from "@/lib/session/events";

// Uploads finished sessions to Google Drive in the background, oldest first,
// and keeps retrying until each one is in. Safe to run repeatedly: folders use
// their reserved ID and already-uploaded files are skipped.

const RETRY_MS = 30_000;
/** A video still "making" after this long was interrupted (page closed); upload without it. */
const VIDEO_GIVE_UP_MS = 3 * 60_000;

const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

/** These mean nothing else will work right now, so stop and wait for the next try. */
const stopsQueue = (err: unknown) => err instanceof BoothError || (err instanceof TypeError && !navigator.onLine);

async function uploadSession(session: SessionRecord, fallbackEvent: { id: string; name: string } | undefined) {
  if (!session.eventFolderId) {
    // Saved before an event was chosen: it goes into the current event.
    if (!fallbackEvent) throw new BoothError("not-configured", "Choose an event in Booth settings.");
    session.eventFolderId = fallbackEvent.id;
    session.eventName = fallbackEvent.name;
  }
  if (!session.upload.folderCreated) {
    session.driveFolderId = await createFolder(session.folderName, session.eventFolderId, session.driveFolderId);
    session.upload.folderCreated = true;
    await saveSession(session);
  }
  session.upload.fileIds ??= {};
  for (const file of session.files) {
    if (session.upload.fileIds[file.name]) continue;
    session.upload.fileIds[file.name] = await uploadFile(session.driveFolderId!, file.name, file.blob);
    await saveSession(session);
  }
  session.upload.status = "uploaded";
  session.upload.uploadedAt = Date.now();
  session.upload.lastError = undefined;
  await saveSession(session);
}

async function runQueue() {
  const pending = (await listSessions()).filter((s) => s.upload.status !== "uploaded").reverse();
  if (pending.length === 0) return;
  const event = await getDriveEvent();
  for (const session of pending) {
    if (session.video?.status === "making") {
      // Wait for the story video so the folder is complete; it re-runs the queue when done.
      if (Date.now() - session.createdAt < VIDEO_GIVE_UP_MS) continue;
      session.video = { status: "failed", error: "Interrupted before the video was finished." };
      await saveSession(session);
    }
    try {
      await uploadSession(session, event);
    } catch (err) {
      session.upload.status = "failed";
      session.upload.attempts += 1;
      session.upload.lastError = message(err);
      await saveSession(session);
      if (stopsQueue(err)) break;
    } finally {
      notifySessionChange();
    }
  }
}

/** Runs one pass of the queue. Only one tab uploads at a time. */
export async function uploadNow() {
  const work = async () => {
    await runQueue();
    // Keep the pool of reserved folder IDs topped up while we're online.
    if (await getDriveEvent()) await topUpReservedIds().catch(() => undefined);
  };
  if (navigator.locks) {
    await navigator.locks.request("photobooth-upload", { ifAvailable: true }, async (lock) => {
      if (lock) await work();
    });
  } else {
    await work();
  }
}

/** Starts background uploading: now, every 30 s, and whenever the internet comes back. */
export function startUploader() {
  const tick = () => void uploadNow().catch((err) => console.warn("Upload pass failed:", message(err)));
  tick();
  const timer = setInterval(tick, RETRY_MS);
  window.addEventListener("online", tick);
  return () => {
    clearInterval(timer);
    window.removeEventListener("online", tick);
  };
}
