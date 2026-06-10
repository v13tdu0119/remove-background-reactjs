/**
 * Flood-fill xóa nền theo màu — phương pháp thủ công, không cần AI.
 */
export function removeBackgroundByColor(
  imageData: ImageData,
  seedX: number,
  seedY: number,
  tolerance: number,
): ImageData {
  const { width, height, data } = imageData;
  const result = new ImageData(new Uint8ClampedArray(data), width, height);
  const out = result.data;

  const sx = Math.floor(seedX);
  const sy = Math.floor(seedY);
  if (sx < 0 || sy < 0 || sx >= width || sy >= height) {
    return result;
  }

  const seedIdx = (sy * width + sx) * 4;
  const targetR = out[seedIdx];
  const targetG = out[seedIdx + 1];
  const targetB = out[seedIdx + 2];
  const tol = tolerance * 2.55;

  const matches = (idx: number) =>
    Math.abs(out[idx] - targetR) <= tol &&
    Math.abs(out[idx + 1] - targetG) <= tol &&
    Math.abs(out[idx + 2] - targetB) <= tol;

  const visited = new Uint8Array(width * height);
  const stack: [number, number][] = [[sx, sy]];

  while (stack.length > 0) {
    const [x, y] = stack.pop()!;
    const pi = y * width + x;
    if (x < 0 || y < 0 || x >= width || y >= height || visited[pi]) continue;

    const idx = pi * 4;
    if (!matches(idx)) continue;

    visited[pi] = 1;
    out[idx + 3] = 0;

    stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }

  return result;
}

export function imageDataToBlob(imageData: ImageData): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = imageData.width;
  canvas.height = imageData.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Không thể xuất PNG.');
  ctx.putImageData(imageData, 0, 0);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('toBlob trả về null.'));
    }, 'image/png');
  });
}

export async function loadImageDataFromFile(file: File): Promise<ImageData> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Không thể đọc ảnh.');
    ctx.drawImage(img, 0, 0);
    return ctx.getImageData(0, 0, canvas.width, canvas.height);
  } finally {
    URL.revokeObjectURL(url);
  }
}
