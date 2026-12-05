import { BOOTH_CONFIG } from "@/config";
import { templatePixelSize, type StripTemplate } from "@/templates";
import type { PhotoAdjust } from "@/lib/strip/fit";
import { renderStrip, type Photo } from "@/lib/strip/render";
import type { GifJob } from "./gif.worker";

/** Frame order for one loop: forward through the burst, then back (a "boomerang"). */
function boomerang(length: number) {
  const forward = Array.from({ length }, (_, i) => i);
  return [...forward, ...forward.slice(1, -1).reverse()];
}

/**
 * Animated GIF of the whole strip, with every photo slot playing its burst.
 * `bursts[slot]` holds that slot's frames; frame 0 is the main photo.
 */
export async function renderStripGif(template: StripTemplate, bursts: Photo[][], adjusts: PhotoAdjust[]) {
  const { width: tw, height: th } = templatePixelSize(template);
  const scale = BOOTH_CONFIG.gifWidth / tw;
  const width = Math.round(tw * scale);
  const height = Math.round(th * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);

  const length = Math.min(...bursts.map((b) => b.length));
  const order = length > 1 ? boomerang(length) : [0];
  const frames: ArrayBuffer[] = [];
  const delays: number[] = [];
  for (const f of order) {
    renderStrip(ctx, template, bursts.map((b) => b[f]), adjusts);
    frames.push(ctx.getImageData(0, 0, width, height).data.buffer);
    delays.push(f === 0 ? BOOTH_CONFIG.gifHoldMs : BOOTH_CONFIG.burstIntervalMs);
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
