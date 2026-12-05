import type { PhotoSlot, StripTemplate } from "./types";

// Artwork: public/templates/faithful-through-every-season.webp (591 x 1772,
// stretched to the 600 x 1800 strip). Slots cover the placeholder boxes in the
// artwork with a 2 px bleed so no placeholder edge shows around the photos.
const slots: PhotoSlot[] = [
  { x: 58, y: 59, width: 483, height: 449 },
  { x: 58, y: 547, width: 483, height: 448 },
  { x: 58, y: 1034, width: 483, height: 449 },
];

export const faithful2026: StripTemplate = {
  id: "faithful-through-every-season-2026",
  name: "Faithful Through Every Season",
  size: { widthIn: 2, heightIn: 6, dpi: 300 },
  slots,
  backgroundImage: "/templates/faithful-through-every-season.webp",
};
