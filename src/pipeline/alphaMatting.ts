import { closedFormRefine, knnMatting } from './knnMatting';
import { clampMask, resizeBilinear, upsampleMaskToOriginal } from './postprocess';
import type { LetterboxMeta } from './preprocess';
import { generateTrimap } from './trimap';

export interface AlphaMattingOptions {
  maxSide?: number;
  trimapBand?: number;
  knnK?: number;
  closedFormIterations?: number;
}

const DEFAULT_OPTIONS: Required<AlphaMattingOptions> = {
  maxSide: 720,
  trimapBand: 4,
  knnK: 14,
  closedFormIterations: 5,
};

function imageDataToRgb(imageData: ImageData): Float32Array {
  const { width, height, data } = imageData;
  const rgb = new Float32Array(width * height * 3);
  for (let i = 0; i < width * height; i++) {
    rgb[i * 3] = data[i * 4] / 255;
    rgb[i * 3 + 1] = data[i * 4 + 1] / 255;
    rgb[i * 3 + 2] = data[i * 4 + 2] / 255;
  }
  return rgb;
}

function downscaleImageData(imageData: ImageData, maxSide: number): ImageData {
  const { width, height } = imageData;
  const scale = Math.min(1, maxSide / Math.max(width, height));
  if (scale >= 1) return imageData;

  const dw = Math.round(width * scale);
  const dh = Math.round(height * scale);

  const r = resizeBilinear(
    extractChannel(imageData, 0),
    width,
    height,
    dw,
    dh,
  );
  const g = resizeBilinear(extractChannel(imageData, 1), width, height, dw, dh);
  const b = resizeBilinear(extractChannel(imageData, 2), width, height, dw, dh);

  const data = new Uint8ClampedArray(dw * dh * 4);
  for (let i = 0; i < dw * dh; i++) {
    data[i * 4] = Math.round(r[i] * 255);
    data[i * 4 + 1] = Math.round(g[i] * 255);
    data[i * 4 + 2] = Math.round(b[i] * 255);
    data[i * 4 + 3] = 255;
  }

  return new ImageData(data, dw, dh);
}

function extractChannel(imageData: ImageData, channel: number): Float32Array {
  const { width, height, data } = imageData;
  const out = new Float32Array(width * height);
  for (let i = 0; i < width * height; i++) {
    out[i] = data[i * 4 + channel] / 255;
  }
  return out;
}

function downscaleMask(mask: Float32Array, srcW: number, srcH: number, dstW: number, dstH: number): Float32Array {
  return resizeBilinear(mask, srcW, srcH, dstW, dstH);
}

/**
 * Full alpha matting pipeline:
 * coarse mask → trimap → KNN Matting → Closed-Form refine → high-res α
 */
export function alphaMattingFromCoarseMask(
  coarseMask: Float32Array,
  coarseSize: number,
  originalImageData: ImageData,
  letterbox: LetterboxMeta,
  options: AlphaMattingOptions = {},
  editedFullMask?: Float32Array,
): Float32Array {
  const opts = { ...DEFAULT_OPTIONS, ...options };

  const { width, height } = originalImageData;
  const upsampledCoarse = editedFullMask ?? upsampleMaskToOriginal(coarseMask, coarseSize, letterbox);

  const workImage = downscaleImageData(originalImageData, opts.maxSide);
  const workW = workImage.width;
  const workH = workImage.height;

  const workCoarse = downscaleMask(upsampledCoarse, width, height, workW, workH);
  const workCoarseClamped = clampMask(workCoarse);

  const trimap = generateTrimap(workCoarseClamped, workW, workH, opts.trimapBand);
  const rgb = imageDataToRgb(workImage);

  let alpha = knnMatting(rgb, trimap, workW, workH, opts.knnK);
  alpha = closedFormRefine(rgb, alpha, trimap, workW, workH, opts.closedFormIterations);

  if (workW === width && workH === height) {
    return alpha;
  }

  return resizeBilinear(alpha, workW, workH, width, height);
}
