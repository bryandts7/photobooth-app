/// <reference lib="webworker" />
import { applyPalette, GIFEncoder, quantize } from "gifenc";

export interface GifJob {
  width: number;
  height: number;
  /** RGBA pixels, one buffer per frame. */
  frames: ArrayBuffer[];
  /** Milliseconds each frame is shown. */
  delays: number[];
}

// Pixels sampled per frame to build the shared palette.
const SAMPLE_STEP = 7;

self.onmessage = (e: MessageEvent<GifJob>) => {
  const { width, height, frames, delays } = e.data;
  const pixels = frames.map((f) => new Uint8Array(f));

  // One palette for every frame, so the static artwork doesn't flicker between frames.
  const perFrame = Math.ceil(pixels[0].length / 4 / SAMPLE_STEP);
  const sample = new Uint8Array(perFrame * pixels.length * 4);
  let o = 0;
  for (const p of pixels) {
    for (let i = 0; i < p.length; i += 4 * SAMPLE_STEP) {
      sample[o++] = p[i];
      sample[o++] = p[i + 1];
      sample[o++] = p[i + 2];
      sample[o++] = 255;
    }
  }
  const palette = quantize(sample.subarray(0, o), 256);

  const gif = GIFEncoder();
  pixels.forEach((p, i) => {
    const index = applyPalette(p, palette);
    gif.writeFrame(index, width, height, i === 0 ? { palette, delay: delays[i] } : { delay: delays[i] });
  });
  gif.finish();

  const bytes = gif.bytes();
  (self as unknown as DedicatedWorkerGlobalScope).postMessage(bytes, [bytes.buffer]);
};
