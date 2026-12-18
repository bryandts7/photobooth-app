import { getSetting, setSetting } from "@/lib/storage/db";

/**
 * Millimetres the printer cuts off each edge when printing borderless.
 * Inkjet drivers enlarge the page slightly so ink runs past the paper edge,
 * and often shift it too; prints are shrunk and moved to undo it.
 */
export interface Calibration {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** Calibration is kept per page size: a 2×6 page and a 4×6 page are placed differently by the driver. */
export type PageFormat = "strip" | "sheet";

export const PAGE_FORMATS: { id: PageFormat; label: string; widthIn: number; heightIn: number; usedBy: string }[] = [
  { id: "strip", label: "2×6 page", widthIn: 2, heightIn: 6, usedBy: "the 2×6 in strip option (also when the printer puts it on 4×6 paper)" },
  { id: "sheet", label: "4×6 page", widthIn: 4, heightIn: 6, usedBy: "the two 4×6 sheet options" },
];

export const NO_CALIBRATION: Calibration = { top: 0, right: 0, bottom: 0, left: 0 };
export const SIDES = ["top", "right", "bottom", "left"] as const;
export const MAX_CUT_MM = 12;
export const MM_PER_IN = 25.4;

const KEY = "printCalibration";
type Stored = Partial<Record<PageFormat, Calibration>>;

async function readAll(): Promise<Stored> {
  const stored = await getSetting<Stored | Calibration>(KEY);
  if (!stored) return {};
  // Saved by the first version, which only calibrated 4×6 sheets.
  if ("top" in stored) return { sheet: stored };
  return stored;
}

export async function getCalibration(format: PageFormat): Promise<Calibration> {
  return { ...NO_CALIBRATION, ...((await readAll())[format] ?? {}) };
}

export async function setCalibration(format: PageFormat, c: Calibration) {
  await setSetting(KEY, { ...(await readAll()), [format]: c });
}

export const isCalibrated = (c: Calibration) => SIDES.some((s) => c[s] > 0);

/**
 * Where to draw a page of `widthIn` × `heightIn` so that, after the printer
 * crops `c`, all of it lands on the paper: uniform scale, centred in the part
 * of the page that survives. Returned as fractions of the page.
 */
export function compensation(c: Calibration, widthIn: number, heightIn: number) {
  const w = widthIn * MM_PER_IN;
  const h = heightIn * MM_PER_IN;
  const visibleW = w - c.left - c.right;
  const visibleH = h - c.top - c.bottom;
  const scale = Math.min(visibleW / w, visibleH / h);
  return {
    scale,
    x: (c.left + (visibleW - w * scale) / 2) / w,
    y: (c.top + (visibleH - h * scale) / 2) / h,
  };
}

/**
 * A ruler page the size of `format`. Along each edge, block N sits exactly
 * N mm in from the edge, so the first block that prints whole tells how many
 * mm were cut. Like the strips, it scales to fit the area Chrome leaves.
 */
export function calibrationPageHtml(format: PageFormat) {
  const { widthIn, heightIn } = PAGE_FORMATS.find((f) => f.id === format)!;
  const W = widthIn * MM_PER_IN;
  const H = heightIn * MM_PER_IN;
  const count = MAX_CUT_MM + 1;
  const narrow = W < 70;
  // Blocks along the top and bottom must fit the page width (13 blocks on a 2 in page).
  const pitchX = Math.min(5.5, (W - 10) / (count - 1));
  const pitchY = 5.5;
  const blockLen = Math.min(4, pitchX * 0.7);
  const startX = (W - (count - 1) * pitchX) / 2;
  // Narrow pages: side rulers in the upper part, instructions below them.
  const startY = narrow ? 26 : (H - (count - 1) * pitchY) / 2;
  const sideLabelY = startY + ((count - 1) * pitchY) / 2;
  const textTop = narrow ? startY + (count - 1) * pitchY + 8 : H / 2 - 14;
  const font = narrow ? 2.1 : 3;
  let marks = "";

  for (let i = 0; i < count; i++) {
    const x = startX + i * pitchX;
    const y = startY + i * pitchY;
    // Top and bottom: 1 mm tall blocks at depth i; labels further in, always visible.
    marks += `<rect x="${x - blockLen / 2}" y="${i}" width="${blockLen}" height="1"/><text x="${x}" y="${MAX_CUT_MM + 4.5}">${i}</text>`;
    marks += `<rect x="${x - blockLen / 2}" y="${H - i - 1}" width="${blockLen}" height="1"/><text x="${x}" y="${H - MAX_CUT_MM - 2.5}">${i}</text>`;
    // Left and right: 1 mm wide blocks at depth i.
    marks += `<rect x="${i}" y="${y - 2}" width="1" height="4"/><text x="${MAX_CUT_MM + 3.5}" y="${y + 1}">${i}</text>`;
    marks += `<rect x="${W - i - 1}" y="${y - 2}" width="1" height="4"/><text x="${W - MAX_CUT_MM - 3.5}" y="${y + 1}">${i}</text>`;
  }

  const side = (label: string, x: number, y: number, rotate = 0) =>
    `<text class="side" x="${x}" y="${y}" transform="rotate(${rotate} ${x} ${y})">${label}</text>`;
  const lines = narrow
    ? ["Printer calibration", "", "Each edge: find the", "first black block", "that printed whole.", "Its number = mm cut.", "Enter the 4 numbers", "in Booth settings."]
    : ["Photobooth printer calibration", "", "On each edge, find the first black block", "that printed completely. Its number is how", "many mm the printer cut from that edge.", "", "Enter the four numbers in Booth settings."];
  const text = lines
    .map((l, i) => (l ? `<text class="${i === 0 ? "info" : "small"}" x="${W / 2}" y="${textTop + i * (narrow ? 3.4 : 4)}">${l}</text>` : ""))
    .join("");

  return `<!doctype html><html><head><meta charset="utf-8"><style>
    @page { size: ${widthIn}in ${heightIn}in; margin: 0; }
    html, body { margin: 0; padding: 0; background: #fff; }
    svg { display: block; width: 100%; height: 100vh; font-family: Arial, Helvetica, sans-serif; }
    rect { fill: #000; }
    text { font-size: ${font}px; text-anchor: middle; fill: #000; }
    text.side { font-size: ${font + 0.3}px; font-weight: bold; fill: #c8102e; }
    .info { font-size: ${font + 0.4}px; font-weight: bold; }
    .small { font-size: ${font - 0.3}px; fill: #333; }
  </style></head><body>
  <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">
    ${marks}
    ${side("TOP", W / 2, MAX_CUT_MM + 9)}
    ${side("BOTTOM", W / 2, H - MAX_CUT_MM - 7)}
    ${side("LEFT", MAX_CUT_MM + 9, sideLabelY, -90)}
    ${side("RIGHT", W - MAX_CUT_MM - 9, sideLabelY, 90)}
    ${text}
  </svg></body></html>`;
}
