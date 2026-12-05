import QRCode from "qrcode";
import { roundRectPath } from "@/templates/decorations";
import type { QrSpot } from "@/templates";

/** Quiet zone (white border) in modules. 2 is enough for phone cameras. */
const QUIET = 2;

/**
 * Draws a QR code for `text` on a white rounded square filling `spot`.
 * Modules are whole pixels so the code prints sharp.
 */
export function drawQr(ctx: CanvasRenderingContext2D, text: string, spot: QrSpot) {
  const qr = QRCode.create(text, { errorCorrectionLevel: "L" });
  const count = qr.modules.size;
  const cell = Math.floor(spot.size / (count + QUIET * 2));
  if (cell < 3) console.warn(`QR modules are ${cell}px; below 3px they may not scan when printed.`);
  const codeSize = cell * count;
  const ox = Math.round(spot.x + (spot.size - codeSize) / 2);
  const oy = Math.round(spot.y + (spot.size - codeSize) / 2);

  ctx.save();
  roundRectPath(ctx, spot.x, spot.y, spot.size, spot.size, spot.size * 0.06);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.fillStyle = "#000000";
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (qr.modules.get(r, c)) ctx.fillRect(ox + c * cell, oy + r * cell, cell, cell);
    }
  }
  ctx.restore();
}

/** Draws a standalone QR code onto a canvas, e.g. to show on screen. */
export function drawQrCanvas(canvas: HTMLCanvasElement, text: string) {
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawQr(ctx, text, { x: 0, y: 0, size: Math.min(canvas.width, canvas.height) });
}
