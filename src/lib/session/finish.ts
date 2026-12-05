import { BOOTH_CONFIG } from "@/config";
import type { StripTemplate } from "@/templates";
import type { PhotoAdjust } from "@/lib/strip/fit";
import { renderStripToBlob, type Photo } from "@/lib/strip/render";
import { renderStripGif } from "@/lib/gif/stripGif";
import { renderStoryVideo, VideoUnsupportedError } from "@/lib/video/storyVideo";
import type { VideoClip } from "@/lib/capture/clip";
import { notifySessionChange } from "./events";
import { uploadNow } from "@/lib/drive/uploader";
import { getBoothName, getSession, nextSessionNumber, saveSession, type SessionFile, type SessionRecord } from "@/lib/storage/db";
import { backupSession, ensurePermission, getBackupFolder } from "@/lib/storage/backup";
import { folderUrl } from "@/lib/drive/drive";
import { getDriveEvent, takeReservedId } from "@/lib/drive/event";

export const STRIP_FILE = "strip.png";
export const GIF_FILE = "strip.gif";
export const VIDEO_FILE = "video.mp4";

function toJpeg(photo: Photo) {
  return new Promise<Blob>((resolve, reject) =>
    photo.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not encode photo"))), "image/jpeg", 0.92),
  );
}

const pad = (n: number, width: number) => String(n).padStart(width, "0");

interface FinishInput {
  template: StripTemplate;
  photos: Photo[];
  clips: VideoClip[];
  adjusts: PhotoAdjust[];
}

/**
 * Locks in the guest's strip: renders every file, numbers the session, saves it
 * in the browser (the upload queue), and copies it to the backup folder.
 * Call from a click handler so Chrome can ask for backup-folder access.
 */
export async function finishSession({ template, photos, clips, adjusts }: FinishInput): Promise<SessionRecord> {
  // Ask for folder access first, while the click still counts as a user gesture.
  const folder = await getBackupFolder();
  if (folder) await ensurePermission(folder, true);

  // A reserved Drive folder ID gives the guest a working link before anything
  // is uploaded, even offline. With no event chosen or no IDs left: no QR.
  const event = await getDriveEvent();
  const driveFolderId = event ? await takeReservedId() : undefined;
  const qrUrl = driveFolderId ? folderUrl(driveFolderId) : undefined;

  const [strip, gif, ...originals] = await Promise.all([
    renderStripToBlob(template, photos, adjusts, { qr: qrUrl }),
    renderStripGif(template, clips, adjusts),
    ...photos.map(toJpeg),
  ]);
  const files: SessionFile[] = [
    ...originals.map((blob, i) => ({ name: `photo-${i + 1}.jpg`, blob })),
    { name: STRIP_FILE, blob: strip },
    { name: GIF_FILE, blob: gif },
  ];

  const eventName = event?.name ?? BOOTH_CONFIG.eventName;
  const booth = await getBoothName();
  const number = await nextSessionNumber(eventName, booth);
  const createdAt = Date.now();
  const time = new Date(createdAt);
  const label = `${booth}-${pad(number, 3)}`;

  const session: SessionRecord = {
    id: crypto.randomUUID(),
    eventName,
    booth,
    number,
    label,
    folderName: `${label} – ${pad(time.getHours(), 2)}.${pad(time.getMinutes(), 2)}`,
    templateId: template.id,
    createdAt,
    files,
    backup: { status: "no-folder" },
    eventFolderId: event?.id,
    driveFolderId,
    qrUrl,
    // Made by addStoryVideo after printing; the uploader waits for it.
    video: { status: "making" },
    upload: { status: "waiting", attempts: 0 },
  };
  // Save before anything that can fail, so the photos are never lost.
  await saveSession(session);

  session.backup = await backupSession(session, { ask: false });
  await saveSession(session);
  return session;
}

export const sessionFile = (session: SessionRecord, name: string) => session.files.find((f) => f.name === name)?.blob;

/**
 * Makes the 9:16 story video for a finished session and adds it to the
 * session's files, backup and upload. Runs in the background after printing;
 * the session uploads without a video if this fails.
 */
export async function addStoryVideo(sessionId: string, { template, clips, adjusts }: Omit<FinishInput, "photos">) {
  let video: SessionRecord["video"];
  let blob: Blob | null = null;
  try {
    blob = await renderStoryVideo(template, clips, adjusts);
    video = { status: "done" };
  } catch (err) {
    console.error("Story video failed:", err);
    video = err instanceof VideoUnsupportedError
      ? { status: "unsupported", error: err.message }
      : { status: "failed", error: err instanceof Error ? err.message : String(err) };
  }

  // Re-read: the session may have changed (e.g. backup status) while the video was made.
  const session = await getSession(sessionId);
  if (!session) return;
  session.video = video;
  if (blob) {
    session.files = [...session.files.filter((f) => f.name !== VIDEO_FILE), { name: VIDEO_FILE, blob }];
    if (session.backup.status === "saved") session.backup = await backupSession(session, { ask: false, only: [VIDEO_FILE] });
  }
  await saveSession(session);
  notifySessionChange();
  // The uploader skipped this session while the video was being made.
  void uploadNow();
}
