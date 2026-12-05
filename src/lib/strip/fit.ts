import { BOOTH_CONFIG } from "@/config";
import type { PhotoSlot } from "@/templates";

/**
 * How a photo sits inside its slot. `zoom` is relative to "cover" (1 = the photo
 * exactly fills the slot). `panX`/`panY` move the photo's center away from the
 * slot's center, in template pixels.
 */
export interface PhotoAdjust {
  zoom: number;
  panX: number;
  panY: number;
}

export const DEFAULT_ADJUST: PhotoAdjust = { zoom: 1, panX: 0, panY: 0 };

interface Size {
  width: number;
  height: number;
}

function drawnSize(photo: Size, slot: PhotoSlot, zoom: number) {
  const cover = Math.max(slot.width / photo.width, slot.height / photo.height);
  const scale = cover * zoom;
  return { width: photo.width * scale, height: photo.height * scale };
}

/** Keeps zoom in range and pan within bounds so the photo always covers the slot. */
export function clampAdjust(photo: Size, slot: PhotoSlot, adj: PhotoAdjust): PhotoAdjust {
  const zoom = Math.min(BOOTH_CONFIG.maxZoom, Math.max(BOOTH_CONFIG.minZoom, adj.zoom));
  const d = drawnSize(photo, slot, zoom);
  const maxX = (d.width - slot.width) / 2;
  const maxY = (d.height - slot.height) / 2;
  return {
    zoom,
    panX: Math.min(maxX, Math.max(-maxX, adj.panX)),
    panY: Math.min(maxY, Math.max(-maxY, adj.panY)),
  };
}

/** Destination rectangle for drawing `photo` into `slot` with `adj` applied. */
export function photoRect(photo: Size, slot: PhotoSlot, adj: PhotoAdjust) {
  const { zoom, panX, panY } = clampAdjust(photo, slot, adj);
  const d = drawnSize(photo, slot, zoom);
  return {
    x: slot.x + slot.width / 2 + panX - d.width / 2,
    y: slot.y + slot.height / 2 + panY - d.height / 2,
    width: d.width,
    height: d.height,
  };
}
