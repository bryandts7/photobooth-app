import { BOOTH_CONFIG } from "@/config";

/**
 * A short video clip recorded right after a shot, kept as JPEG frames so it
 * costs little memory (about 60 KB a frame) and needs no video decoder later.
 */
export interface VideoClip {
  frames: Blob[];
  fps: number;
  width: number;
  height: number;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Records `clipSeconds` of the camera at `clipFps`, mirrored like the photos. */
export async function recordClip(video: HTMLVideoElement, alive: () => boolean): Promise<VideoClip> {
  const { clipSeconds, clipFps, clipMaxWidth, mirrorPhotos } = BOOTH_CONFIG;
  const scale = Math.min(1, clipMaxWidth / video.videoWidth);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  const ctx = canvas.getContext("2d")!;
  if (mirrorPhotos) {
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
  }

  const total = Math.round(clipSeconds * clipFps);
  const pending: Promise<Blob>[] = [];
  const start = performance.now();
  for (let i = 0; i < total && alive(); i++) {
    const wait = start + (i * 1000) / clipFps - performance.now();
    if (wait > 0) await sleep(wait);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    // toBlob snapshots the canvas now, so the canvas can be reused for the next frame.
    pending.push(
      new Promise((resolve, reject) =>
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not encode frame"))), "image/jpeg", 0.85),
      ),
    );
  }
  return { frames: await Promise.all(pending), fps: clipFps, width: canvas.width, height: canvas.height };
}

export const decodeFrame = (clip: VideoClip, index: number) =>
  createImageBitmap(clip.frames[Math.max(0, Math.min(clip.frames.length - 1, index))]);

/** Clip frame to show at output frame `f`, playing forward then backward forever. */
export function boomerangIndex(f: number, length: number) {
  if (length <= 1) return 0;
  const cycle = 2 * length - 2;
  const i = f % cycle;
  return i < length ? i : cycle - i;
}
