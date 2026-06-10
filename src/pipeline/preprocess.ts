import { INFERENCE_SIZE } from './types';

export interface LetterboxMeta {
  padX: number;
  padY: number;
  contentWidth: number;
  contentHeight: number;
  originalWidth: number;
  originalHeight: number;
}

export interface PreprocessResult {
  tensorData: Float32Array;
  originalWidth: number;
  originalHeight: number;
  originalImageData: ImageData;
  letterbox: LetterboxMeta;
}

/**
 * MODNet expects aspect-ratio–preserving resize + letterbox pad to 512×512,
 * with pixels normalized to [-1, 1] (equivalent to (x - 127.5) / 127.5).
 */
export function preprocessImage(
  image: HTMLImageElement,
  normalizeSigned = true,
): PreprocessResult {
  const originalWidth = image.naturalWidth;
  const originalHeight = image.naturalHeight;

  const fullCanvas = document.createElement('canvas');
  fullCanvas.width = originalWidth;
  fullCanvas.height = originalHeight;
  const fullCtx = fullCanvas.getContext('2d', { willReadFrequently: true });
  if (!fullCtx) {
    throw new Error('Không thể tạo canvas để đọc ảnh gốc.');
  }
  fullCtx.drawImage(image, 0, 0);
  const originalImageData = fullCtx.getImageData(0, 0, originalWidth, originalHeight);

  const scale = Math.min(INFERENCE_SIZE / originalWidth, INFERENCE_SIZE / originalHeight);
  const contentWidth = Math.round(originalWidth * scale);
  const contentHeight = Math.round(originalHeight * scale);
  const padX = Math.floor((INFERENCE_SIZE - contentWidth) / 2);
  const padY = Math.floor((INFERENCE_SIZE - contentHeight) / 2);

  const inferCanvas = document.createElement('canvas');
  inferCanvas.width = INFERENCE_SIZE;
  inferCanvas.height = INFERENCE_SIZE;
  const inferCtx = inferCanvas.getContext('2d', { willReadFrequently: true });
  if (!inferCtx) {
    throw new Error('Không thể tạo canvas tiền xử lý.');
  }

  // Neutral gray padding — normalized value 0 for MODNet
  inferCtx.fillStyle = normalizeSigned ? 'rgb(127, 127, 127)' : 'rgb(0, 0, 0)';
  inferCtx.fillRect(0, 0, INFERENCE_SIZE, INFERENCE_SIZE);
  inferCtx.drawImage(image, padX, padY, contentWidth, contentHeight);

  const { data } = inferCtx.getImageData(0, 0, INFERENCE_SIZE, INFERENCE_SIZE);
  const tensorData = new Float32Array(3 * INFERENCE_SIZE * INFERENCE_SIZE);

  for (let i = 0; i < INFERENCE_SIZE * INFERENCE_SIZE; i++) {
    const r = data[i * 4] / 255;
    const g = data[i * 4 + 1] / 255;
    const b = data[i * 4 + 2] / 255;

    if (normalizeSigned) {
      tensorData[i] = r * 2 - 1;
      tensorData[INFERENCE_SIZE * INFERENCE_SIZE + i] = g * 2 - 1;
      tensorData[2 * INFERENCE_SIZE * INFERENCE_SIZE + i] = b * 2 - 1;
    } else {
      tensorData[i] = r;
      tensorData[INFERENCE_SIZE * INFERENCE_SIZE + i] = g;
      tensorData[2 * INFERENCE_SIZE * INFERENCE_SIZE + i] = b;
    }
  }

  return {
    tensorData,
    originalWidth,
    originalHeight,
    originalImageData,
    letterbox: {
      padX,
      padY,
      contentWidth,
      contentHeight,
      originalWidth,
      originalHeight,
    },
  };
}

export function preprocessImageWithConfig(
  image: HTMLImageElement,
  normalizeSigned: boolean,
): PreprocessResult {
  return preprocessImage(image, normalizeSigned);
}
