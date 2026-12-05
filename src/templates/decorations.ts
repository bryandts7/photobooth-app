// Reusable canvas drawing helpers for template artwork.

/** Deterministic PRNG so decorations render identically on screen and on paper. */
export function seededRandom(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r = 0,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function drawSnowflake(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  lineWidth = Math.max(1, r / 8),
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = "round";
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -r);
    for (const [at, len] of [
      [0.45, 0.3],
      [0.72, 0.22],
    ]) {
      ctx.moveTo(0, -r * at);
      ctx.lineTo(-r * len, -r * (at + len));
      ctx.moveTo(0, -r * at);
      ctx.lineTo(r * len, -r * (at + len));
    }
    ctx.stroke();
  }
  ctx.restore();
}

export function drawStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  outer: number,
  color: string,
  points = 5,
  innerRatio = 0.45,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : outer * innerRatio;
    const a = (Math.PI * i) / points - Math.PI / 2;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

/** A spiky holly leaf pointing along `angle` (radians) from its base at (x, y). */
export function drawHollyLeaf(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  length: number,
  angle: number,
) {
  const spikes = 4;
  const halfWidth = length * 0.3;
  const edge = (t: number) => halfWidth * Math.sin(Math.PI * t);

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  ctx.beginPath();
  ctx.moveTo(0, 0);
  // Upper edge: spike points joined by inward-curving scallops.
  for (let i = 1; i <= spikes; i++) {
    const t0 = (i - 1) / spikes;
    const t1 = i / spikes;
    const tm = (t0 + t1) / 2;
    ctx.quadraticCurveTo(length * tm, -edge(tm) * 0.55, length * t1, -edge(t1) - (i < spikes ? halfWidth * 0.18 : 0));
  }
  // Lower edge, back to the base.
  for (let i = spikes - 1; i >= 0; i--) {
    const t0 = (i + 1) / spikes;
    const t1 = i / spikes;
    const tm = (t0 + t1) / 2;
    ctx.quadraticCurveTo(length * tm, edge(tm) * 0.55, length * t1, edge(t1) + (i > 0 ? halfWidth * 0.18 : 0));
  }
  ctx.closePath();

  const grad = ctx.createLinearGradient(0, -halfWidth, 0, halfWidth);
  grad.addColorStop(0, "#2f8a47");
  grad.addColorStop(1, "#14502a");
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = "#0c3a1d";
  ctx.lineWidth = Math.max(1, length / 60);
  ctx.stroke();

  // Center vein.
  ctx.beginPath();
  ctx.moveTo(length * 0.04, 0);
  ctx.lineTo(length * 0.92, 0);
  ctx.strokeStyle = "rgba(190, 230, 170, 0.55)";
  ctx.lineWidth = Math.max(1, length / 45);
  ctx.stroke();
  ctx.restore();
}

export function drawBerry(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  const grad = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
  grad.addColorStop(0, "#ff6b6b");
  grad.addColorStop(0.45, "#d8202e");
  grad.addColorStop(1, "#7d0b14");
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();
}

/** Two leaves and three berries, centered at (x, y). */
export function drawHollySprig(ctx: CanvasRenderingContext2D, x: number, y: number, scale = 1) {
  const leaf = 90 * scale;
  drawHollyLeaf(ctx, x, y, leaf, Math.PI + 0.35);
  drawHollyLeaf(ctx, x, y, leaf, -0.35);
  drawHollyLeaf(ctx, x, y, leaf * 0.8, -Math.PI / 2 - 0.15);
  const r = 13 * scale;
  drawBerry(ctx, x - r * 1.05, y + r * 0.2, r);
  drawBerry(ctx, x + r * 1.05, y + r * 0.2, r);
  drawBerry(ctx, x, y - r * 0.9, r);
}

/** A stacked-tier pine tree standing on (x, baseY), with snow on each tier. */
export function drawPineTree(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  height: number,
  color: string,
  snow = "rgba(255,255,255,0.9)",
) {
  const trunkH = height * 0.1;
  const tiers = 3;
  const width = height * 0.62;

  ctx.fillStyle = "#3b2a20";
  ctx.fillRect(x - height * 0.035, baseY - trunkH, height * 0.07, trunkH);

  for (let i = 0; i < tiers; i++) {
    // Lower tiers are wider; tiers overlap by about a third.
    const tierBottom = baseY - trunkH - (i * (height - trunkH)) / (tiers + 0.6);
    const tierHeight = (height - trunkH) / (tiers - 0.6);
    const halfW = (width / 2) * (1 - i * 0.24);
    const top = tierBottom - tierHeight;

    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x + halfW, tierBottom);
    ctx.lineTo(x - halfW, tierBottom);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();

    // Snow along the tier's lower edge.
    ctx.beginPath();
    ctx.moveTo(x - halfW, tierBottom);
    const bumps = 4;
    for (let b = 0; b < bumps; b++) {
      const x0 = x - halfW + (b * 2 * halfW) / bumps;
      const x1 = x - halfW + ((b + 1) * 2 * halfW) / bumps;
      ctx.quadraticCurveTo((x0 + x1) / 2, tierBottom - tierHeight * 0.16, x1, tierBottom);
    }
    ctx.closePath();
    ctx.fillStyle = snow;
    ctx.fill();
  }
}

/** Draws text centered at `x`, shrinking the font until it fits `maxWidth`. */
export function drawFittedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  font: (size: number) => string,
  startSize: number,
) {
  let size = startSize;
  ctx.font = font(size);
  while (ctx.measureText(text).width > maxWidth && size > 8) {
    size -= 1;
    ctx.font = font(size);
  }
  ctx.fillText(text, x, y);
  return size;
}

/** Centered text with letter spacing. */
export function drawSpacedText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, spacing: number) {
  ctx.letterSpacing = `${spacing}px`;
  // Canvas adds spacing after the last glyph too; shift to keep it visually centered.
  ctx.fillText(text, x + spacing / 2, y);
  ctx.letterSpacing = "0px";
}
