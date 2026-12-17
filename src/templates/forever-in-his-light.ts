import type { PhotoSlot, StripTemplate } from "./types";

// Artwork: public/templates/forever-in-his-light.webp (667 x 2000, stretched to
// the 600 x 1800 strip). Slots cover the placeholder boxes in the artwork with
// a 2 px bleed so no placeholder edge shows around the photos.
const slots: PhotoSlot[] = [
  { x: 38, y: 514, width: 522, height: 376 },
  { x: 38, y: 904, width: 522, height: 376 },
  { x: 38, y: 1293, width: 522, height: 377 },
];

export const foreverInHisLight: StripTemplate = {
  id: "forever-in-his-light",
  name: "Forever in His Light",
  size: { widthIn: 2, heightIn: 6, dpi: 300 },
  slots,
  // Under the last photo, right-aligned with it, level with the logo.
  // 111 px ≈ 9.4 mm: a Drive folder link at 3 px per module (see faithful-2026.ts).
  qr: { x: 449, y: 1679, size: 111 },
  backgroundImage: "/templates/forever-in-his-light.webp",
};
