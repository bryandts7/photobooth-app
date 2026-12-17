import type { StripTemplate } from "@/templates";
import { calibrationPageHtml, compensation, getCalibration, type Calibration } from "./calibration";

export type PaperMode = "single" | "sheet" | "double";

export const PAPER_MODES: { id: PaperMode; label: (t: StripTemplate) => string; hint: string }[] = [
  {
    id: "single",
    label: (t) => `${t.size.widthIn}×${t.size.heightIn} in strip`,
    hint: "One strip per page, for printers loaded with strip paper.",
  },
  {
    id: "sheet",
    label: (t) => `${t.size.widthIn * 2}×${t.size.heightIn} in sheet, strip on the left`,
    hint: "Each copy on its own 4×6 sheet, strip on the left half. Cut it off along its edge.",
  },
  {
    id: "double",
    label: (t) => `${t.size.widthIn * 2}×${t.size.heightIn} in sheet, 2 strips`,
    hint: "Two copies side by side, cut down the middle. Also for DNP-style 2″ cut.",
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
 * Builds the print document. Strip paper: one strip per page, as is. 4×6
 * sheets: the layout is shrunk and moved by the printer calibration, so the
 * borderless crop doesn't cut into the strip; the edge it leaves is filled
 * with the strip's own border colour (white under empty halves).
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
  const pages = Math.ceil(copies / perPage);
  const fix = paper === "single" ? { scale: 1, x: 0, y: 0 } : compensation(calibration, pageWidth, h);
  // Behind a strip: its border colour; behind an empty half: white.
  const background = paper === "sheet" ? `linear-gradient(to right, ${fill} 50%, #fff 50%)` : paper === "double" ? fill : "#fff";

  let body = "";
  let remaining = copies;
  for (let p = 0; p < pages; p++) {
    let cells = "";
    for (let s = 0; s < slots; s++) {
      const printHere = s < perPage && remaining-- > 0;
      cells += printHere ? `<img src="${imageUrl}" alt="">` : `<div class="blank"></div>`;
    }
    body += `<div class="page"><div class="content">${cells}</div></div>`;
  }

  return `<!doctype html><html><head><meta charset="utf-8"><style>
    @page { size: ${pageWidth}in ${h}in; margin: 0; }
    html, body { margin: 0; padding: 0; background: #fff; }
    .page { position: relative; width: ${pageWidth}in; height: ${h}in; overflow: hidden; break-after: page;
            background: ${background}; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .page:last-child { break-after: auto; }
    .content { position: absolute; left: 0; top: 0; width: ${pageWidth}in; height: ${h}in; display: flex;
               transform-origin: 0 0; transform: translate(${fix.x}in, ${fix.y}in) scale(${fix.scale}); }
    img, .blank { width: ${w}in; height: ${h}in; display: block; flex: none; }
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
  const [calibration, fill] = await Promise.all([getCalibration(), edgeColour(image)]);
  await printHtml(buildPrintHtml(url, copies, paper, template, calibration, fill), () => URL.revokeObjectURL(url));
}

/** Prints the 4×6 ruler page used to measure the borderless crop. */
export async function printCalibrationPage() {
  await printHtml(calibrationPageHtml());
}
