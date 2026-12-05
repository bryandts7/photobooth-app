/** A rectangular hole in the template where a captured photo is placed. Units are template pixels. */
export interface PhotoSlot {
  x: number;
  y: number;
  width: number;
  height: number;
  /** Corner radius for the photo clip, in template pixels. */
  radius?: number;
}

/** Square where the session's QR code is printed (white box included). Template pixels. */
export interface QrSpot {
  x: number;
  y: number;
  size: number;
}

/**
 * A printable photo strip design.
 *
 * To add a new template, create a file in `src/templates/` that exports a
 * `StripTemplate` and register it in `src/templates/index.ts`. The number of
 * photos captured per session is `slots.length`.
 *
 * The artwork can be a picture (`backgroundImage`, e.g. exported from Canva),
 * drawn in code (`drawBackground`), or both.
 */
export interface StripTemplate {
  id: string;
  name: string;
  /** Physical print size. Pixel size is `inches * dpi`. */
  size: { widthIn: number; heightIn: number; dpi: number };
  slots: PhotoSlot[];
  /** Where to print the QR code linking to the guest's photos. No QR if omitted. */
  qr?: QrSpot;
  /**
   * CSS font shorthands (e.g. `700 64px "Cinzel"`) used by the draw functions.
   * They are loaded before anything is drawn so canvas text never falls back.
   */
  fonts?: string[];
  /**
   * URL of a picture (usually under `/public/templates/`) stretched to the full
   * strip, underneath the photos. Export it at the strip's aspect ratio.
   */
  backgroundImage?: string;
  /** Drawn underneath the photos, on top of `backgroundImage`. */
  drawBackground?(ctx: CanvasRenderingContext2D, width: number, height: number): void;
  /** Drawn last, on top of the photos (borders, stickers, etc.). */
  drawOverlay?(ctx: CanvasRenderingContext2D, width: number, height: number): void;
}

export function templatePixelSize(template: StripTemplate) {
  const { widthIn, heightIn, dpi } = template.size;
  return { width: Math.round(widthIn * dpi), height: Math.round(heightIn * dpi) };
}
