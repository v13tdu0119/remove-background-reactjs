/**
 * Apply refined alpha mask to the original image using Canvas 2D destination-in compositing.
 */
export function composeWithMask(
  originalImageData: ImageData,
  refinedMask: Float32Array,
): ImageData {
  const { width, height } = originalImageData;
  const result = new ImageData(width, height);

  for (let i = 0; i < width * height; i++) {
    const alpha = Math.round(Math.min(1, Math.max(0, refinedMask[i])) * 255);
    const srcIdx = i * 4;
    result.data[srcIdx] = originalImageData.data[srcIdx];
    result.data[srcIdx + 1] = originalImageData.data[srcIdx + 1];
    result.data[srcIdx + 2] = originalImageData.data[srcIdx + 2];
    result.data[srcIdx + 3] = alpha;
  }

  return result;
}

export function composeWithOffscreenCanvas(
  originalImageData: ImageData,
  maskImageData: ImageData,
): ImageData {
  const canvas = new OffscreenCanvas(originalImageData.width, originalImageData.height);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('OffscreenCanvas không khả dụng trong worker.');
  }

  ctx.putImageData(originalImageData, 0, 0);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.putImageData(maskImageData, 0, 0);

  return ctx.getImageData(0, 0, originalImageData.width, originalImageData.height);
}

export function imageDataToBlob(imageData: ImageData): Promise<Blob> {
  const canvas = new OffscreenCanvas(imageData.width, imageData.height);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Không thể xuất ảnh PNG.');
  }
  ctx.putImageData(imageData, 0, 0);
  return canvas.convertToBlob({ type: 'image/png' });
}
