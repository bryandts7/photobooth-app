import { BufferTarget, CanvasSource, canEncodeVideo, Mp4OutputFormat, Output } from "mediabunny";
import { BOOTH_CONFIG } from "@/config";
import { templatePixelSize, type StripTemplate } from "@/templates";
import type { PhotoAdjust } from "@/lib/strip/fit";
import { renderStrip } from "@/lib/strip/render";
import { boomerangIndex, decodeFrame, type VideoClip } from "@/lib/capture/clip";

export class VideoUnsupportedError extends Error {}

/**
 * 6 Mbit/s × 5 s ≈ 3.8 MB: sharp on phones, and under Drive's 5 MB limit for
 * simple uploads, which keeps videos on the same upload path as the photos.
 */
const BITRATE = 6_000_000;

/**
 * The template's artwork with its photo boxes filled in the artwork's own
 * average colour, so placeholder pictures don't show through the blur.
 */
function artworkWithoutSlots(template: StripTemplate, artwork: CanvasImageSource) {
  const { width: tw, height: th } = templatePixelSize(template);
  const canvas = document.createElement("canvas");
  canvas.width = tw;
  canvas.height = th;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(artwork, 0, 0, tw, th);

  const inSlot = (x: number, y: number) =>
    template.slots.some((s) => x >= s.x && x < s.x + s.width && y >= s.y && y < s.y + s.height);
  const data = ctx.getImageData(0, 0, tw, th).data;
  let r = 0, g = 0, b = 0, n = 0;
  for (let y = 0; y < th; y += 6) {
    for (let x = 0; x < tw; x += 6) {
      if (inSlot(x, y)) continue;
      const i = (y * tw + x) * 4;
      r += data[i];
      g += data[i + 1];
      b += data[i + 2];
      n++;
    }
  }
  ctx.fillStyle = `rgb(${Math.round(r / n)}, ${Math.round(g / n)}, ${Math.round(b / n)})`;
  for (const s of template.slots) ctx.fillRect(s.x - 4, s.y - 4, s.width + 8, s.height + 8);
  return canvas;
}

/** The artwork, blurred and darkened, covering the whole 9:16 frame. */
function drawBackdrop(ctx: CanvasRenderingContext2D, template: StripTemplate, artwork: CanvasImageSource | null) {
  const { width, height } = BOOTH_CONFIG.video;
  ctx.fillStyle = "#2a1a12";
  ctx.fillRect(0, 0, width, height);
  if (!artwork) return;
  const { width: tw, height: th } = templatePixelSize(template);
  const scale = Math.max(width / tw, height / th) * 1.15; // a little extra so blurred edges stay off-screen
  ctx.save();
  ctx.filter = "blur(36px) brightness(0.6)";
  ctx.drawImage(artworkWithoutSlots(template, artwork), (width - tw * scale) / 2, (height - th * scale) / 2, tw * scale, th * scale);
  ctx.restore();
}

async function loadArtwork(template: StripTemplate) {
  if (!template.backgroundImage) return null;
  const img = new Image();
  img.src = template.backgroundImage;
  await img.decode();
  return img;
}

/**
 * A 9:16 MP4 for phone stories: the strip centred on a blurred copy of its
 * artwork, each photo slot playing its clip forward and back. No QR code.
 */
export async function renderStoryVideo(template: StripTemplate, clips: VideoClip[], adjusts: PhotoAdjust[]) {
  const { width, height, seconds, fps, margin } = BOOTH_CONFIG.video;
  if (typeof VideoEncoder === "undefined" || !(await canEncodeVideo("avc", { width, height, frameRate: fps, bitrate: BITRATE }))) {
    throw new VideoUnsupportedError("This browser can't encode H.264 video.");
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;

  // The static backdrop is drawn once and copied in each frame.
  const backdrop = document.createElement("canvas");
  backdrop.width = width;
  backdrop.height = height;
  drawBackdrop(backdrop.getContext("2d")!, template, await loadArtwork(template));

  const { width: tw, height: th } = templatePixelSize(template);
  const scale = (height - margin * 2) / th;
  const sw = tw * scale;
  const sx = Math.round((width - sw) / 2);
  const sy = margin;

  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target: new BufferTarget() });
  const source = new CanvasSource(canvas, { codec: "avc", bitrate: BITRATE });
  output.addVideoTrack(source, { frameRate: fps });
  await output.start();

  const total = Math.round(seconds * fps);
  for (let f = 0; f < total; f++) {
    // Output frames advance at the clip's own speed, so motion plays in real time.
    const images = await Promise.all(clips.map((c) => decodeFrame(c, boomerangIndex(Math.round((f * c.fps) / fps), c.frames.length))));
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(backdrop, 0, 0);
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.55)";
    ctx.shadowBlur = 40;
    ctx.shadowOffsetY = 12;
    ctx.fillStyle = "#000";
    ctx.fillRect(sx, sy, sw, th * scale);
    ctx.restore();
    ctx.setTransform(scale, 0, 0, scale, sx, sy);
    renderStrip(ctx, template, images, adjusts);
    images.forEach((img) => img.close());
    await source.add(f / fps, 1 / fps);
  }
  await output.finalize();
  return new Blob([output.target.buffer!], { type: "video/mp4" });
}
