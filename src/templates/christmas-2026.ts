import type { PhotoSlot, StripTemplate } from "./types";
import {
  drawFittedText,
  drawHollySprig,
  drawSnowflake,
  drawSpacedText,
  drawStar,
  roundRectPath,
  seededRandom,
} from "./decorations";

// 2 x 6 in @ 300 dpi = 600 x 1800 px.
const W = 600;
const H = 1800;

const SLOT_W = 512;
const SLOT_H = 384; // 4:3
const SLOT_X = (W - SLOT_W) / 2;
const SLOT_TOP = 64;
const SLOT_GAP = 28;
const MAT = 10;

const slots: PhotoSlot[] = [0, 1, 2].map((i) => ({
  x: SLOT_X,
  y: SLOT_TOP + i * (SLOT_H + SLOT_GAP),
  width: SLOT_W,
  height: SLOT_H,
  radius: 6,
}));

const GOLD = "#e3c16f";
const GOLD_DARK = "#a9812f";
const CREAM = "#fbf5e6";

const TITLE_FONT = (size: number) => `700 ${size}px "Cinzel", serif`;
const SCRIPT_FONT = (size: number) => `700 ${size}px "Mountains of Christmas", cursive`;
const YEAR_FONT = (size: number) => `600 ${size}px "Cinzel", serif`;

function goldGradient(ctx: CanvasRenderingContext2D, top: number, bottom: number) {
  const g = ctx.createLinearGradient(0, top, 0, bottom);
  g.addColorStop(0, "#f7e3a1");
  g.addColorStop(0.5, GOLD);
  g.addColorStop(1, GOLD_DARK);
  return g;
}

function drawBackground(ctx: CanvasRenderingContext2D) {
  // Deep velvet red.
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#a3121f");
  bg.addColorStop(0.55, "#860d19");
  bg.addColorStop(1, "#5a0811");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Soft vignette.
  const vignette = ctx.createRadialGradient(W / 2, H / 2, W * 0.4, W / 2, H / 2, H * 0.65);
  vignette.addColorStop(0, "rgba(0,0,0,0)");
  vignette.addColorStop(1, "rgba(0,0,0,0.35)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, W, H);

  // Falling snow: faint flakes and dots.
  const rand = seededRandom(2026);
  for (let i = 0; i < 70; i++) {
    ctx.beginPath();
    ctx.arc(rand() * W, rand() * H, 1.5 + rand() * 3, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255,255,255,${0.15 + rand() * 0.35})`;
    ctx.fill();
  }
  for (let i = 0; i < 16; i++) {
    drawSnowflake(ctx, rand() * W, rand() * H, 14 + rand() * 22, `rgba(255,255,255,${0.12 + rand() * 0.18})`);
  }

  // Double gold border.
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 4;
  ctx.strokeRect(16, 16, W - 32, H - 32);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(26, 26, W - 52, H - 52);

  // Cream mats behind each photo.
  for (const s of slots) {
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.35)";
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 4;
    roundRectPath(ctx, s.x - MAT, s.y - MAT, s.width + MAT * 2, s.height + MAT * 2, 10);
    ctx.fillStyle = CREAM;
    ctx.fill();
    ctx.restore();
  }

  drawFooter(ctx);
}

function drawFooter(ctx: CanvasRenderingContext2D) {
  const top = slots[slots.length - 1].y + SLOT_H + MAT;
  const cx = W / 2;

  drawHollySprig(ctx, cx, top + 62, 0.8);

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  // UNSHAKABLE
  ctx.fillStyle = goldGradient(ctx, top + 120, top + 180);
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.4)";
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 2;
  drawFittedText(ctx, "UNSHAKABLE", cx, top + 180, 470, TITLE_FONT, 76);
  ctx.restore();

  // ARMY, flanked by ornament lines.
  const armyY = top + 250;
  ctx.font = TITLE_FONT(56);
  ctx.fillStyle = goldGradient(ctx, armyY - 50, armyY);
  drawSpacedText(ctx, "ARMY", cx, armyY, 18);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + dir * 130, armyY - 20);
    ctx.lineTo(cx + dir * 236, armyY - 20);
    ctx.stroke();
    drawStar(ctx, cx + dir * 244, armyY - 20, 8, GOLD, 4, 0.35);
  }

  // Christmas
  ctx.save();
  ctx.fillStyle = "#ffffff";
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  drawFittedText(ctx, "Christmas", cx, top + 385, 520, SCRIPT_FONT, 132);
  ctx.restore();

  // 2026 with stars.
  const yearY = top + 462;
  ctx.font = YEAR_FONT(46);
  ctx.fillStyle = GOLD;
  drawSpacedText(ctx, "2026", cx, yearY, 14);
  drawStar(ctx, cx - 110, yearY - 16, 12, GOLD);
  drawStar(ctx, cx + 110, yearY - 16, 12, GOLD);
}

function drawOverlay(ctx: CanvasRenderingContext2D) {
  // Gold hairline around each photo.
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  for (const s of slots) {
    roundRectPath(ctx, s.x, s.y, s.width, s.height, s.radius);
    ctx.stroke();
  }

  // Small corner accents that overlap the photos, like a printed sticker.
  const first = slots[0];
  drawHollySprig(ctx, first.x + first.width - 18, first.y + 14, 0.45);
  const last = slots[slots.length - 1];
  drawSnowflake(ctx, last.x + 26, last.y + last.height - 26, 22, "rgba(255,255,255,0.9)", 3);
}

export const christmas2026: StripTemplate = {
  id: "unshakable-army-christmas-2026",
  name: "Christmas Red",
  size: { widthIn: 2, heightIn: 6, dpi: 300 },
  slots,
  fonts: [TITLE_FONT(76), YEAR_FONT(46), SCRIPT_FONT(132)],
  drawBackground,
  drawOverlay,
};
