import type { StripTemplate } from "@/templates";

export type PaperMode = "single" | "double";

export const PAPER_MODES: { id: PaperMode; label: (t: StripTemplate) => string; hint: string }[] = [
  {
    id: "single",
    label: (t) => `${t.size.widthIn}×${t.size.heightIn} in strip`,
    hint: "One strip per page, for printers loaded with strip paper.",
  },
  {
    id: "double",
    label: (t) => `${t.size.widthIn * 2}×${t.size.heightIn} in sheet, 2 strips`,
    hint: "Two strips side by side, cut down the middle. Use this for 4×6 photo paper and DNP-style 2″ cut.",
  },
];

/** Builds the print document: one page per strip (single) or two strips per page (double). */
function buildPrintHtml(imageUrl: string, copies: number, paper: PaperMode, template: StripTemplate) {
  const { widthIn: w, heightIn: h } = template.size;
  const perPage = paper === "double" ? 2 : 1;
  const pages = Math.ceil(copies / perPage);
  const pageWidth = w * perPage;

  let body = "";
  let remaining = copies;
  for (let p = 0; p < pages; p++) {
    let strips = "";
    for (let s = 0; s < perPage; s++) {
      strips += remaining-- > 0 ? `<img src="${imageUrl}" alt="">` : `<div class="blank"></div>`;
    }
    body += `<div class="page">${strips}</div>`;
  }

  return `<!doctype html><html><head><meta charset="utf-8"><style>
    @page { size: ${pageWidth}in ${h}in; margin: 0; }
    html, body { margin: 0; padding: 0; background: #fff; }
    .page { width: ${pageWidth}in; height: ${h}in; display: flex; overflow: hidden; break-after: page; }
    .page:last-child { break-after: auto; }
    img, .blank { width: ${w}in; height: ${h}in; display: block; flex: none; }
  </style></head><body>${body}</body></html>`;
}

/**
 * Opens the system print dialog for `copies` strips. Copies are laid out as
 * separate pages rather than relying on the dialog's copies field, so the
 * count chosen in the booth is always what gets printed.
 * Resolves once the print dialog closes.
 */
export async function printStrip(image: Blob, copies: number, paper: PaperMode, template: StripTemplate) {
  const url = URL.createObjectURL(image);
  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  Object.assign(iframe.style, { position: "fixed", right: "0", bottom: "0", width: "0", height: "0", border: "0" });

  const loaded = new Promise<void>((resolve) => (iframe.onload = () => resolve()));
  iframe.srcdoc = buildPrintHtml(url, copies, paper, template);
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
        URL.revokeObjectURL(url);
        resolve();
      }, 500);
    };
    win.addEventListener("afterprint", done, { once: true });
    win.focus();
    win.print();
  });
}
