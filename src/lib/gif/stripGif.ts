import { BOOTH_CONFIG } from "@/config";
import { templatePixelSize, type StripTemplate } from "@/templates";
import type { PhotoAdjust } from "@/lib/strip/fit";
import { renderStrip } from "@/lib/strip/render";
import { decodeFrame, type VideoClip } from "@/lib/capture/clip";
import type { GifJob } from "./gif.worker";

/** Frame order for one loop: forward through the frames, then back (a "boomerang"). */
function boomerang(length: number) {
  const forward = Array.from({ length }, (_, i) => i);
  return [...forward, ...forward.slice(1, -1).reverse()];
}

/**
 * Animated GIF of the whole strip, every photo slot playing a few frames of
 * its clip. `clips[slot]` frame 0 is the moment the photo was taken.
 */
export async function renderStripGif(template: StripTemplate, clips: VideoClip[], adjusts: PhotoAdjust[]) {
  const { width: tw, height: th } = templatePixelSize(template);
  const scale = BOOTH_CONFIG.gifWidth / tw;
  const width = Math.round(tw * scale);
  const height = Math.round(th * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);

  // One clip frame every gifFrameMs, starting at the shot.
  const step = Math.max(1, Math.round((BOOTH_CONFIG.gifFrameMs / 1000) * clips[0].fps));
  const length = Math.max(1, Math.min(BOOTH_CONFIG.gifFrames, ...clips.map((c) => Math.ceil(c.frames.length / step))));
  const frames: ArrayBuffer[] = [];
  const delays: number[] = [];
  const rendered = new Map<number, ArrayBuffer>();
  for (const f of length > 1 ? boomerang(length) : [0]) {
    let pixels = rendered.get(f);
    const repeat = pixels !== undefined;
    if (!pixels) {
      const images = await Promise.all(clips.map((c) => decodeFrame(c, f * step)));
      renderStrip(ctx, template, images, adjusts);
      images.forEach((img) => img.close());
      pixels = ctx.getImageData(0, 0, width, height).data.buffer;
      rendered.set(f, pixels);
    }
    // Buffers are transferred to the worker, so a repeated frame needs its own copy.
    frames.push(repeat ? pixels.slice(0) : pixels);
    delays.push(f === 0 ? BOOTH_CONFIG.gifHoldMs : BOOTH_CONFIG.gifFrameMs);
  }

  const worker = new Worker(new URL("./gif.worker.ts", import.meta.url), { type: "module" });
  try {
    const bytes = await new Promise<Uint8Array>((resolve, reject) => {
      worker.onmessage = (e: MessageEvent<Uint8Array>) => resolve(e.data);
      worker.onerror = (e) => reject(new Error(e.message || "GIF encoding failed"));
      const job: GifJob = { width, height, frames, delays };
      worker.postMessage(job, frames);
    });
    return new Blob([bytes as BlobPart], { type: "image/gif" });
  } finally {
    worker.terminate();
  }
}
