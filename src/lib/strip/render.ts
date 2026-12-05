import { roundRectPath } from "@/templates/decorations";
import { templatePixelSize, type StripTemplate } from "@/templates";
import { photoRect, type PhotoAdjust } from "./fit";
import { drawQr } from "./qr";

export type Photo = HTMLCanvasElement;
/** Anything the strip can draw in a photo slot: a photo, or a decoded video frame. */
export type StripImage = HTMLCanvasElement | ImageBitmap;

const images = new Map<string, HTMLImageElement>();

async function loadImage(url: string) {
  let img = images.get(url);
  if (!img) {
    img = new Image();
    img.src = url;
    await img.decode();
    images.set(url, img);
  }
  return img;
}

/** Loads every font and picture a template uses. Call before the first render. */
export async function loadTemplateAssets(template: StripTemplate) {
  await Promise.all([
    ...(template.fonts ?? []).map((f) => document.fonts.load(f)),
    ...(template.backgroundImage ? [loadImage(template.backgroundImage)] : []),
  ]);
}

function drawBackgroundLayer(ctx: CanvasRenderingContext2D, template: StripTemplate, width: number, height: number) {
  const img = template.backgroundImage ? images.get(template.backgroundImage) : undefined;
  if (template.backgroundImage && !img) throw new Error(`Template image not loaded: ${template.backgroundImage}`);
  if (img) {
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, width, height);
  }
  template.drawBackground?.(ctx, width, height);
}

// Template artwork is static, so draw it once per template and reuse it.
const layerCache = new Map<string, { background: HTMLCanvasElement; overlay: HTMLCanvasElement | null }>();

function makeLayer(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  draw(ctx);
  return canvas;
}

function getLayers(template: StripTemplate) {
  let layers = layerCache.get(template.id);
  if (!layers) {
    const { width, height } = templatePixelSize(template);
    layers = {
      background: makeLayer(width, height, (ctx) => drawBackgroundLayer(ctx, template, width, height)),
      overlay: template.drawOverlay
        ? makeLayer(width, height, (ctx) => template.drawOverlay!(ctx, width, height))
        : null,
    };
    layerCache.set(template.id, layers);
  }
  return layers;
}

interface RenderOptions {
  /** Slot to outline as selected. Editor only; never pass when printing. */
  selected?: number | null;
  /** Link to print as a QR code in the template's QR spot. */
  qr?: string | null;
}

/** Draws the full strip onto a context sized to the template's pixel size. */
export function renderStrip(
  ctx: CanvasRenderingContext2D,
  template: StripTemplate,
  photos: (StripImage | null)[],
  adjusts: PhotoAdjust[],
  { selected = null, qr = null }: RenderOptions = {},
) {
  const { width, height } = templatePixelSize(template);
  const layers = getLayers(template);

  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(layers.background, 0, 0);

  template.slots.forEach((slot, i) => {
    const photo = photos[i];
    ctx.save();
    roundRectPath(ctx, slot.x, slot.y, slot.width, slot.height, slot.radius);
    ctx.clip();
    if (photo) {
      const r = photoRect(photo, slot, adjusts[i]);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(photo, r.x, r.y, r.width, r.height);
    } else {
      ctx.fillStyle = "#d9d4c7";
      ctx.fillRect(slot.x, slot.y, slot.width, slot.height);
    }
    ctx.restore();
  });

  if (layers.overlay) ctx.drawImage(layers.overlay, 0, 0);
  if (qr && template.qr) drawQr(ctx, qr, template.qr);

  if (selected != null && template.slots[selected]) {
    const s = template.slots[selected];
    ctx.save();
    ctx.setLineDash([18, 12]);
    ctx.lineWidth = 6;
    ctx.strokeStyle = "#4fc3ff";
    roundRectPath(ctx, s.x - 3, s.y - 3, s.width + 6, s.height + 6, (s.radius ?? 0) + 3);
    ctx.stroke();
    ctx.restore();
  }
}

/** Renders the final, print-resolution strip as a PNG. */
export function renderStripToBlob(
  template: StripTemplate,
  photos: (Photo | null)[],
  adjusts: PhotoAdjust[],
  { qr = null }: { qr?: string | null } = {},
) {
  const { width, height } = templatePixelSize(template);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  renderStrip(canvas.getContext("2d")!, template, photos, adjusts, { qr });
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not render strip"))), "image/png"),
  );
}
