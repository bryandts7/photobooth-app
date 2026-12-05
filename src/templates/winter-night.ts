import type { PhotoSlot, StripTemplate } from "./types";
import {
  drawFittedText,
  drawPineTree,
  drawSnowflake,
  drawSpacedText,
  drawStar,
  roundRectPath,
  seededRandom,
} from "./decorations";

// 2 x 6 in @ 300 dpi = 600 x 1800 px.
const W = 600;
const H = 1800;

const SLOT_W = 520;
const SLOT_H = 390; // 4:3, same aspect as the other templates so the capture guide fits all
const SLOT_X = (W - SLOT_W) / 2;
const SLOT_TOP = 200;
const SLOT_GAP = 22;
const MAT = 8;

const slots: PhotoSlot[] = [0, 1, 2].map((i) => ({
  x: SLOT_X,
  y: SLOT_TOP + i * (SLOT_H + SLOT_GAP),
  width: SLOT_W,
  height: SLOT_H,
  radius: 4,
}));

const ICE = "#cfe3f5";
const SNOW = "#f6faff";

const TITLE_FONT = (size: number) => `700 ${size}px "Cinzel", serif`;
const SCRIPT_FONT = (size: number) => `700 ${size}px "Mountains of Christmas", cursive`;
const YEAR_FONT = (size: number) => `600 ${size}px "Cinzel", serif`;

function drawSky(ctx: CanvasRenderingContext2D) {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#07162c");
  sky.addColorStop(0.6, "#0f2e56");
  sky.addColorStop(1, "#24588c");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  const rand = seededRandom(1225);
  // Keep dots out of the title line, where they read as punctuation.
  const inTitle = (y: number) => y > 95 && y < 165;
  const dot = (x: number, y: number, r: number, alpha: number) => {
    if (inTitle(y)) return;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255,255,255,${alpha})`;
    ctx.fill();
  };

  // Stars.
  for (let i = 0; i < 90; i++) dot(rand() * W, rand() * H * 0.9, 0.8 + rand() * 1.6, 0.35 + rand() * 0.5);
  for (let i = 0; i < 10; i++) {
    const x = rand() * W;
    const y = rand() * H * 0.85;
    const r = 5 + rand() * 5;
    if (!inTitle(y)) drawStar(ctx, x, y, r, "rgba(255,255,255,0.85)", 4, 0.3);
  }
  // Falling snow.
  for (let i = 0; i < 60; i++) dot(rand() * W, rand() * H, 2 + rand() * 3.5, 0.2 + rand() * 0.4);
}

function drawHeader(ctx: CanvasRenderingContext2D) {
  const cx = W / 2;
  drawSnowflake(ctx, cx, 64, 24, SNOW, 3);
  ctx.strokeStyle = ICE;
  ctx.lineWidth = 2;
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + dir * 42, 64);
    ctx.lineTo(cx + dir * 200, 64);
    ctx.stroke();
    drawStar(ctx, cx + dir * 210, 64, 9, ICE, 4, 0.3);
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.save();
  ctx.fillStyle = SNOW;
  ctx.shadowColor = "rgba(140,190,255,0.6)";
  ctx.shadowBlur = 12;
  ctx.letterSpacing = "4px";
  drawFittedText(ctx, "UNSHAKABLE ARMY", cx + 2, 150, 510, TITLE_FONT, 52);
  ctx.restore();
}

function drawFooter(ctx: CanvasRenderingContext2D) {
  const cx = W / 2;
  ctx.textAlign = "center";

  ctx.save();
  ctx.fillStyle = "#ffffff";
  ctx.shadowColor = "rgba(140,190,255,0.75)";
  ctx.shadowBlur = 16;
  drawFittedText(ctx, "Christmas", cx, 1522, 500, SCRIPT_FONT, 112);
  ctx.restore();

  ctx.font = YEAR_FONT(40);
  ctx.fillStyle = ICE;
  drawSpacedText(ctx, "2026", cx, 1590, 16);
  drawStar(ctx, cx - 102, 1576, 10, ICE, 4, 0.3);
  drawStar(ctx, cx + 102, 1576, 10, ICE, 4, 0.3);

  // Back hill with pines, then the front snowbank.
  ctx.beginPath();
  ctx.moveTo(0, 1690);
  ctx.quadraticCurveTo(170, 1640, 330, 1686);
  ctx.quadraticCurveTo(470, 1720, W, 1660);
  ctx.lineTo(W, H);
  ctx.lineTo(0, H);
  ctx.closePath();
  ctx.fillStyle = "#bcd4ec";
  ctx.fill();

  const pine = "#0d2b49";
  drawPineTree(ctx, 64, 1690, 150, pine);
  drawPineTree(ctx, 134, 1690, 104, pine);
  drawPineTree(ctx, 474, 1706, 112, pine);
  drawPineTree(ctx, 540, 1686, 150, pine);

  ctx.beginPath();
  ctx.moveTo(0, 1742);
  ctx.quadraticCurveTo(300, 1672, W, 1736);
  ctx.lineTo(W, H);
  ctx.lineTo(0, H);
  ctx.closePath();
  ctx.fillStyle = SNOW;
  ctx.fill();
}

function drawBackground(ctx: CanvasRenderingContext2D) {
  drawSky(ctx);

  ctx.strokeStyle = ICE;
  ctx.lineWidth = 2;
  ctx.strokeRect(16, 16, W - 32, H - 32);

  drawHeader(ctx);

  // White mats behind each photo.
  for (const s of slots) {
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.45)";
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 5;
    roundRectPath(ctx, s.x - MAT, s.y - MAT, s.width + MAT * 2, s.height + MAT * 2, 6);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.restore();
  }

  drawFooter(ctx);
}

/** A lumpy drift of snow resting on the top edge of a photo. */
function drawSnowCap(ctx: CanvasRenderingContext2D, s: PhotoSlot, seed: number) {
  const rand = seededRandom(seed);
  const left = s.x - MAT - 4;
  const right = s.x + s.width + MAT + 4;
  const edge = s.y - MAT;
  const bumps = 9;
  const step = (right - left) / bumps;

  ctx.beginPath();
  ctx.moveTo(left, edge + 6);
  for (let i = 0; i < bumps; i++) {
    const x0 = left + i * step;
    ctx.quadraticCurveTo(x0 + step / 2, edge - 14 - rand() * 12, x0 + step, edge - 2);
  }
  ctx.quadraticCurveTo(right + 4, edge + 4, right - 4, edge + 10);
  // Underside, with a few drips hanging over the photo.
  for (let i = bumps; i > 0; i--) {
    const x0 = left + i * step;
    const drip = rand() < 0.4 ? 14 + rand() * 12 : 6 + rand() * 6;
    ctx.quadraticCurveTo(x0 - step / 2, edge + MAT + drip, x0 - step, edge + 8 + rand() * 4);
  }
  ctx.closePath();

  ctx.save();
  ctx.shadowColor = "rgba(60,110,170,0.55)";
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = SNOW;
  ctx.fill();
  ctx.restore();
}

function drawOverlay(ctx: CanvasRenderingContext2D) {
  slots.forEach((s, i) => drawSnowCap(ctx, s, 40 + i));
}

export const winterNight: StripTemplate = {
  id: "unshakable-army-winter-night-2026",
  name: "Winter Night",
  size: { widthIn: 2, heightIn: 6, dpi: 300 },
  slots,
  fonts: [TITLE_FONT(52), YEAR_FONT(40), SCRIPT_FONT(112)],
  drawBackground,
  drawOverlay,
};
