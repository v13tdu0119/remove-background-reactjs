import type { LetterboxMeta } from './preprocess';

function resizeBilinear(
  src: Float32Array,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
): Float32Array {
  const dst = new Float32Array(dstW * dstH);
  const xRatio = srcW / dstW;
  const yRatio = srcH / dstH;

  for (let y = 0; y < dstH; y++) {
    const srcY = y * yRatio;
    const y0 = Math.floor(srcY);
    const y1 = Math.min(y0 + 1, srcH - 1);
    const yLerp = srcY - y0;

    for (let x = 0; x < dstW; x++) {
      const srcX = x * xRatio;
      const x0 = Math.floor(srcX);
      const x1 = Math.min(x0 + 1, srcW - 1);
      const xLerp = srcX - x0;

      const v00 = src[y0 * srcW + x0];
      const v10 = src[y0 * srcW + x1];
      const v01 = src[y1 * srcW + x0];
      const v11 = src[y1 * srcW + x1];

      const top = v00 + (v10 - v00) * xLerp;
      const bottom = v01 + (v11 - v01) * xLerp;
      dst[y * dstW + x] = top + (bottom - top) * yLerp;
    }
  }

  return dst;
}

export function clampMask(values: Float32Array): Float32Array {
  const out = new Float32Array(values.length);
  for (let i = 0; i < values.length; i++) {
    out[i] = Math.min(1, Math.max(0, values[i]));
  }
  return out;
}

/** Normalize raw model output to [0, 1] alpha matte. */
export function normalizeCoarseMask(raw: Float32Array): Float32Array {
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < raw.length; i++) {
    min = Math.min(min, raw[i]);
    max = Math.max(max, raw[i]);
  }

  const out = new Float32Array(raw.length);

  if (min >= 0 && max <= 1) {
    return clampMask(raw);
  }

  if (min >= -1 && max <= 1) {
    for (let i = 0; i < raw.length; i++) {
      out[i] = Math.min(1, Math.max(0, raw[i] * 0.5 + 0.5));
    }
    return out;
  }

  const range = max - min || 1;
  for (let i = 0; i < raw.length; i++) {
    out[i] = (raw[i] - min) / range;
  }
  return clampMask(out);
}

/** Crop letterbox padding from 512×512 mask and resize to original resolution. */
export function upsampleMaskToOriginal(
  coarseMask: Float32Array,
  coarseSize: number,
  letterbox: LetterboxMeta,
): Float32Array {
  const { padX, padY, contentWidth, contentHeight, originalWidth, originalHeight } = letterbox;

  const cropped = new Float32Array(contentWidth * contentHeight);
  for (let y = 0; y < contentHeight; y++) {
    for (let x = 0; x < contentWidth; x++) {
      cropped[y * contentWidth + x] = coarseMask[(padY + y) * coarseSize + (padX + x)];
    }
  }

  return resizeBilinear(cropped, contentWidth, contentHeight, originalWidth, originalHeight);
}

export { resizeBilinear };
