/**
 * Fast Guided Filter (He et al.) — refines upsampled alpha matte using luminance guide.
 */
import { clampMask, resizeBilinear, upsampleMaskToOriginal } from './postprocess';
import type { LetterboxMeta } from './preprocess';

function boxFilter(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const dst = new Float32Array(w * h);
  const tmp = new Float32Array(w * h);

  for (let y = 0; y < h; y++) {
    let sum = 0;
    for (let x = 0; x <= r; x++) {
      sum += src[y * w + x];
    }
    for (let x = 0; x < w; x++) {
      if (x + r + 1 < w) sum += src[y * w + x + r + 1];
      if (x - r > 0) sum -= src[y * w + x - r - 1];
      tmp[y * w + x] = sum;
    }
  }

  const scale = 1 / ((2 * r + 1) * (2 * r + 1));
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let y = 0; y <= r; y++) {
      sum += tmp[y * w + x];
    }
    for (let y = 0; y < h; y++) {
      if (y + r + 1 < h) sum += tmp[(y + r + 1) * w + x];
      if (y - r > 0) sum -= tmp[(y - r - 1) * w + x];
      dst[y * w + x] = sum * scale;
    }
  }

  return dst;
}

function rgbToLuminance(r: number, g: number, b: number): number {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

function imageDataToLuminance(imageData: ImageData): Float32Array {
  const { width, height, data } = imageData;
  const lum = new Float32Array(width * height);
  for (let i = 0; i < width * height; i++) {
    lum[i] = rgbToLuminance(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]) / 255;
  }
  return lum;
}

export function fastGuidedFilter(
  guide: Float32Array,
  src: Float32Array,
  width: number,
  height: number,
  radius = 4,
  eps = 0.001,
  subsample = 8,
): Float32Array {
  const smallW = Math.max(1, Math.ceil(width / subsample));
  const smallH = Math.max(1, Math.ceil(height / subsample));
  const smallR = Math.max(1, Math.round(radius / subsample));

  const I = resizeBilinear(guide, width, height, smallW, smallH);
  const p = resizeBilinear(src, width, height, smallW, smallH);

  const meanI = boxFilter(I, smallW, smallH, smallR);
  const meanP = boxFilter(p, smallW, smallH, smallR);

  const Ip = new Float32Array(smallW * smallH);
  const II = new Float32Array(smallW * smallH);
  for (let i = 0; i < Ip.length; i++) {
    Ip[i] = I[i] * p[i];
    II[i] = I[i] * I[i];
  }

  const meanIp = boxFilter(Ip, smallW, smallH, smallR);
  const meanII = boxFilter(II, smallW, smallH, smallR);

  const a = new Float32Array(smallW * smallH);
  const b = new Float32Array(smallW * smallH);

  for (let i = 0; i < a.length; i++) {
    const covIp = meanIp[i] - meanI[i] * meanP[i];
    const varI = meanII[i] - meanI[i] * meanI[i];
    a[i] = covIp / (varI + eps);
    b[i] = meanP[i] - a[i] * meanI[i];
  }

  const meanA = boxFilter(a, smallW, smallH, smallR);
  const meanB = boxFilter(b, smallW, smallH, smallR);

  const fullA = resizeBilinear(meanA, smallW, smallH, width, height);
  const fullB = resizeBilinear(meanB, smallW, smallH, width, height);

  const result = new Float32Array(width * height);
  for (let i = 0; i < result.length; i++) {
    result[i] = fullA[i] * guide[i] + fullB[i];
  }

  return clampMask(result);
}

export function refineMask(
  coarseMask: Float32Array,
  coarseSize: number,
  originalImageData: ImageData,
  letterbox: LetterboxMeta,
): Float32Array {
  const upsampled = upsampleMaskToOriginal(coarseMask, coarseSize, letterbox);
  const guide = imageDataToLuminance(originalImageData);
  return fastGuidedFilter(
    guide,
    upsampled,
    originalImageData.width,
    originalImageData.height,
  );
}
