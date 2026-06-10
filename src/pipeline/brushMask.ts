/** Paint soft brush strokes on a Float32 alpha mask [0, 1]. */
export function paintMaskBrush(
  mask: Float32Array,
  width: number,
  height: number,
  x: number,
  y: number,
  brushSize: number,
  targetAlpha: number,
): void {
  const r = brushSize / 2;
  const r2 = r * r;

  const x0 = Math.max(0, Math.floor(x - r));
  const x1 = Math.min(width - 1, Math.ceil(x + r));
  const y0 = Math.max(0, Math.floor(y - r));
  const y1 = Math.min(height - 1, Math.ceil(y + r));

  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const dx = px - x;
      const dy = py - y;
      if (dx * dx + dy * dy > r2) continue;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const feather = 1 - dist / r;
      const i = py * width + px;
      mask[i] = Math.min(1, Math.max(0, mask[i] + (targetAlpha - mask[i]) * feather * 0.65));
    }
  }
}

export function cloneImageData(src: ImageData): ImageData {
  return new ImageData(new Uint8ClampedArray(src.data), src.width, src.height);
}

export function cloneMask(mask: Float32Array): Float32Array {
  return new Float32Array(mask);
}

/** Draw checkerboard + image with alpha mask onto canvas for preview. */
export function drawMaskPreview(
  ctx: CanvasRenderingContext2D,
  original: ImageData,
  mask: Float32Array,
  width: number,
  height: number,
): void {
  ctx.clearRect(0, 0, width, height);

  const tile = 12;
  for (let y = 0; y < height; y += tile) {
    for (let x = 0; x < width; x += tile) {
      const even = ((x / tile) | 0) + ((y / tile) | 0);
      ctx.fillStyle = even % 2 === 0 ? '#3a3a3a' : '#2a2a2a';
      ctx.fillRect(x, y, tile, tile);
    }
  }

  const composite = new ImageData(width, height);
  for (let i = 0; i < width * height; i++) {
    const a = Math.round(Math.min(1, Math.max(0, mask[i])) * 255);
    const idx = i * 4;
    composite.data[idx] = original.data[idx];
    composite.data[idx + 1] = original.data[idx + 1];
    composite.data[idx + 2] = original.data[idx + 2];
    composite.data[idx + 3] = a;
  }

  ctx.putImageData(composite, 0, 0);
}

/** Semi-transparent red/green overlay showing mask corrections (optional debug view). */
export function drawMaskOverlay(
  ctx: CanvasRenderingContext2D,
  mask: Float32Array,
  width: number,
  height: number,
  opacity = 0.35,
): void {
  const overlay = ctx.createImageData(width, height);
  for (let i = 0; i < width * height; i++) {
    const a = mask[i];
    const idx = i * 4;
    if (a > 0.85) {
      overlay.data[idx] = 74;
      overlay.data[idx + 1] = 222;
      overlay.data[idx + 2] = 128;
      overlay.data[idx + 3] = Math.round(opacity * 255 * (a - 0.85) * 6);
    } else if (a < 0.15) {
      overlay.data[idx] = 248;
      overlay.data[idx + 1] = 113;
      overlay.data[idx + 2] = 113;
      overlay.data[idx + 3] = Math.round(opacity * 255 * (0.15 - a) * 6);
    }
  }
  ctx.putImageData(overlay, 0, 0);
}
