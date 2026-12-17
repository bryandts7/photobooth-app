import { getSetting, setSetting } from "@/lib/storage/db";

/**
 * Millimetres the printer cuts off each edge of a 4×6 sheet when printing
 * borderless. Inkjet drivers enlarge the page slightly so ink runs past the
 * paper edge, and often shift it too; prints are shrunk and moved to undo it.
 */
export interface Calibration {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export const NO_CALIBRATION: Calibration = { top: 0, right: 0, bottom: 0, left: 0 };
export const SIDES = ["top", "right", "bottom", "left"] as const;
export const MAX_CUT_MM = 12;

const KEY = "printCalibration";
export const MM_PER_IN = 25.4;

export async function getCalibration(): Promise<Calibration> {
  return { ...NO_CALIBRATION, ...((await getSetting<Calibration>(KEY)) ?? {}) };
}

export const setCalibration = (c: Calibration) => setSetting(KEY, c);

export const isCalibrated = (c: Calibration) => SIDES.some((s) => c[s] > 0);

/**
 * Where to draw a page of `widthIn` × `heightIn` so that, after the printer
 * crops `c`, all of it lands on the paper: uniform scale, centred in the part
 * of the page that survives.
 */
export function compensation(c: Calibration, widthIn: number, heightIn: number) {
  const mm = (v: number) => v / MM_PER_IN;
  const visibleW = widthIn - mm(c.left) - mm(c.right);
  const visibleH = heightIn - mm(c.top) - mm(c.bottom);
  const scale = Math.min(visibleW / widthIn, visibleH / heightIn);
  return {
    scale,
    x: mm(c.left) + (visibleW - widthIn * scale) / 2,
    y: mm(c.top) + (visibleH - heightIn * scale) / 2,
  };
}

/**
 * A 4×6 ruler page. Along each edge, block N sits exactly N mm in from the
 * edge, so the first block that prints whole tells how many mm were cut.
 */
export function calibrationPageHtml() {
  const W = 101.6;
  const H = 152.4;
  const count = MAX_CUT_MM + 1;
  const pitch = 5.5; // mm between blocks along the edge
  const along = (length: number) => (length - (count - 1) * pitch) / 2;
  let marks = "";

  for (let i = 0; i < count; i++) {
    const x = along(W) + i * pitch;
    const y = along(H) + i * pitch;
    // Top and bottom: 1 mm tall blocks at depth i; labels further in, always visible.
    marks += `<rect x="${x - 2}" y="${i}" width="4" height="1"/><text x="${x}" y="${MAX_CUT_MM + 5}">${i}</text>`;
    marks += `<rect x="${x - 2}" y="${H - i - 1}" width="4" height="1"/><text x="${x}" y="${H - MAX_CUT_MM - 2.5}">${i}</text>`;
    // Left and right: 1 mm wide blocks at depth i.
    marks += `<rect x="${i}" y="${y - 2}" width="1" height="4"/><text x="${MAX_CUT_MM + 4}" y="${y + 1}">${i}</text>`;
    marks += `<rect x="${W - i - 1}" y="${y - 2}" width="1" height="4"/><text x="${W - MAX_CUT_MM - 4}" y="${y + 1}">${i}</text>`;
  }

  const side = (label: string, x: number, y: number, rotate = 0) =>
    `<text class="side" x="${x}" y="${y}" transform="rotate(${rotate} ${x} ${y})">${label}</text>`;

  return `<!doctype html><html><head><meta charset="utf-8"><style>
    @page { size: 4in 6in; margin: 0; }
    html, body { margin: 0; padding: 0; background: #fff; }
    svg { display: block; width: 4in; height: 6in; font-family: Arial, Helvetica, sans-serif; }
    rect { fill: #000; }
    text { font-size: 3px; text-anchor: middle; fill: #000; }
    text.side { font-size: 3.2px; font-weight: bold; fill: #c8102e; }
    .info { font-size: 3.4px; }
    .small { font-size: 2.6px; fill: #444; }
  </style></head><body>
  <svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
    ${marks}
    ${side("TOP", W / 2, MAX_CUT_MM + 10)}
    ${side("BOTTOM", W / 2, H - MAX_CUT_MM - 7.5)}
    ${side("LEFT", MAX_CUT_MM + 10, H / 2, -90)}
    ${side("RIGHT", W - MAX_CUT_MM - 10, H / 2, 90)}
    <text class="info" x="${W / 2}" y="${H / 2 - 12}">Photobooth printer calibration</text>
    <text class="small" x="${W / 2}" y="${H / 2 - 4}">On each edge, find the first black block</text>
    <text class="small" x="${W / 2}" y="${H / 2}">that printed completely. Its number is how</text>
    <text class="small" x="${W / 2}" y="${H / 2 + 4}">many mm the printer cut from that edge.</text>
    <text class="small" x="${W / 2}" y="${H / 2 + 10}">Enter the four numbers in Booth settings.</text>
  </svg></body></html>`;
}
