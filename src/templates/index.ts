import { faithful2026 } from "./faithful-2026";
import { foreverInHisLight } from "./forever-in-his-light";
import type { StripTemplate } from "./types";

export type { PhotoSlot, QrSpot, StripTemplate } from "./types";
export { templatePixelSize } from "./types";

/**
 * All available templates, in the order shown in the editor. The first is the
 * default. Guests pick one after capture, so every template should have the
 * same number of slots (templates with a different count are hidden).
 */
export const TEMPLATES: StripTemplate[] = [faithful2026, foreverInHisLight];

export function getTemplate(id: string): StripTemplate {
  return TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0];
}
