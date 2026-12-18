import type { StripTemplate } from "@/templates";
import { calibrationPageHtml, compensation, getCalibration, type Calibration, type PageFormat } from "./calibration";

export type PaperMode = "single" | "sheet" | "double";

export const PAPER_MODES: { id: PaperMode; label: (t: StripTemplate) => string; hint: string }[] = [
  {
    id: "single",
    label: (t) => `${t.size.widthIn}×${t.size.heightIn} in strip`,
    hint: "One 2×6 page per strip: strip paper, or 4×6 paper where the printer puts it on the left.",
  },
  {
    id: "sheet",
    label: (t) => `${t.size.widthIn * 2}×${t.size.heightIn} in sheet, strip on the left`,
    hint: "Each copy on its own 4×6 sheet, strip on the left half. Cut it off along its edge.",
  },
  {
    id: "double",
    label: (t) => `${t.size.widthIn * 2}×${t.size.heightIn} in sheet, 2 strips`,
    hint: "Each copy is one 4×6 sheet with the strip twice, side by side; cut down the middle. Also for DNP-style 2″ cut.",
  },
];

const PAPER_KEY = "photobooth.paper";

/** The paper option last used on this laptop (a per-laptop convenience). */
export function rememberedPaper(): PaperMode {
  try {
    const value = localStorage.getItem(PAPER_KEY);
    if (PAPER_MODES.some((m) => m.id === value)) return value as PaperMode;
  } catch {
    // Storage blocked: fall back to the default.
  }
  return "single";
}

export function rememberPaper(paper: PaperMode) {
  try {
    localStorage.setItem(PAPER_KEY, paper);
  } catch {
    // Not remembered; nothing else depends on it.
  }
}

/** Average colour of the image's outer border, used to fill around a shrunk print. */
async function edgeColour(image: Blob) {
  const bitmap = await createImageBitmap(image);
  const w = 60;
  const h = Math.round((bitmap.height / bitmap.width) * w);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const data = ctx.getImageData(0, 0, w, h).data;
  let r = 0, g = 0, b = 0, n = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x > 1 && x < w - 2 && y > 1 && y < h - 2) continue;
      const i = (y * w + x) * 4;
      r += data[i];
      g += data[i + 1];
      b += data[i + 2];
      n++;
    }
  }
  return `rgb(${Math.round(r / n)}, ${Math.round(g / n)}, ${Math.round(b / n)})`;
}

/**
 * Builds the print document: one page per strip (2×6) or per sheet (4×6).
 *
 * Each page is drawn to fit whatever area the print dialog leaves (paper size
 * minus any margins), keeping its 2:6 or 4:6 shape, so custom margins shrink
 * the print instead of pushing part of it onto a second page. Inside that,
 * the layout is shrunk and moved by the printer calibration for this page
 * size, so a borderless crop doesn't cut into the strip; the edge that leaves
 * is filled with the strip's border colour (white under an empty half).
 */
function buildPrintHtml(
  imageUrl: string,
  copies: number,
  paper: PaperMode,
  template: StripTemplate,
  calibration: Calibration,
  fill: string,
) {
  const { widthIn: w, heightIn: h } = template.size;
  const perPage = paper === "double" ? 2 : 1;
  const slots = paper === "single" ? 1 : 2;
  const pageWidth = w * slots;
  // "2 strips": every copy is a whole sheet with the strip on both halves.
  const pages = paper === "double" ? copies : Math.ceil(copies / perPage);
  const fix = compensation(calibration, pageWidth, h);
  const pct = (v: number) => `${(v * 100).toFixed(4)}%`;
  // Behind a strip: its border colour; behind an empty half: white.
  const background = paper === "sheet" ? `linear-gradient(to right, ${fill} 50%, #fff 50%)` : fill;

  let body = "";
  let remaining = copies;
  for (let p = 0; p < pages; p++) {
    let cells = "";
    for (let s = 0; s < slots; s++) {
      const printHere = paper === "double" || (s < perPage && remaining-- > 0);
      cells += printHere ? `<img src="${imageUrl}" alt="">` : `<div class="blank"></div>`;
    }
    body += `<div class="page"><div class="sheet"><div class="content">${cells}</div></div></div>`;
  }

  return `<!doctype html><html><head><meta charset="utf-8"><style>
    @page { size: ${pageWidth}in ${h}in; margin: 0; }
    html, body { margin: 0; padding: 0; background: #fff; }
    .page { width: 100%; height: 100vh; container-type: size; display: flex; align-items: center;
            justify-content: center; overflow: hidden; break-after: page; }
    .page:last-child { break-after: auto; }
    .sheet { position: relative; aspect-ratio: ${pageWidth} / ${h}; width: min(100cqw, 100cqh * ${pageWidth / h});
             overflow: hidden; background: ${background}; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .content { position: absolute; left: ${pct(fix.x)}; top: ${pct(fix.y)}; width: ${pct(fix.scale)};
               height: ${pct(fix.scale)}; display: flex; }
    .content > * { width: ${pct(1 / slots)}; height: 100%; display: block; flex: none; }
    .blank { background: #fff; }
  </style></head><body>${body}</body></html>`;
}

/** Prints a document in a hidden frame. Resolves once the print dialog closes. */
async function printHtml(html: string, cleanup = () => {}) {
  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  Object.assign(iframe.style, { position: "fixed", right: "0", bottom: "0", width: "0", height: "0", border: "0" });

  const loaded = new Promise<void>((resolve) => (iframe.onload = () => resolve()));
  iframe.srcdoc = html;
  document.body.appendChild(iframe);
  await loaded;

  const doc = iframe.contentDocument!;
  await Promise.all(Array.from(doc.images).map((img) => img.decode().catch(() => undefined)));

  const win = iframe.contentWindow!;
  await new Promise<void>((resolve) => {
    const done = () => {
      // Give the browser a moment to spool before tearing down the document.
      setTimeout(() => {
        iframe.remove();
        cleanup();
        resolve();
      }, 500);
    };
    win.addEventListener("afterprint", done, { once: true });
    win.focus();
    win.print();
  });
}

/**
 * Opens the system print dialog for `copies` strips. Copies are laid out as
 * separate pages rather than relying on the dialog's copies field, so the
 * count chosen in the booth is always what gets printed.
 */
export async function printStrip(image: Blob, copies: number, paper: PaperMode, template: StripTemplate) {
  const url = URL.createObjectURL(image);
  const format: PageFormat = paper === "single" ? "strip" : "sheet";
  const [calibration, fill] = await Promise.all([getCalibration(format), edgeColour(image)]);
  await printHtml(buildPrintHtml(url, copies, paper, template, calibration, fill), () => URL.revokeObjectURL(url));
}

/** Prints the ruler page used to measure the borderless crop, at the given page size. */
export async function printCalibrationPage(format: PageFormat) {
  await printHtml(calibrationPageHtml(format));
}
