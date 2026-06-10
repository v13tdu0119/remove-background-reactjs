/** 0 = background, 1 = unknown, 2 = foreground */
export type TrimapValue = 0 | 1 | 2;

export function erodeBinary(mask: Uint8Array, w: number, h: number, radius: number): Uint8Array {
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let keep = 1;
      for (let dy = -radius; dy <= radius && keep; dy++) {
        for (let dx = -radius; dx <= radius && keep; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h || mask[ny * w + nx] === 0) {
            keep = 0;
          }
        }
      }
      out[y * w + x] = keep;
    }
  }
  return out;
}

/**
 * Build trimap from coarse alpha matte.
 * Definite fg/bg via morphological erosion → unknown band at boundaries (hair edges).
 */
export function generateTrimap(
  alpha: Float32Array,
  width: number,
  height: number,
  bandRadius = 5,
): Uint8Array {
  const n = width * height;
  const trimap = new Uint8Array(n);
  const fgBinary = new Uint8Array(n);
  const bgBinary = new Uint8Array(n);

  for (let i = 0; i < n; i++) {
    fgBinary[i] = alpha[i] >= 0.5 ? 1 : 0;
    bgBinary[i] = alpha[i] < 0.5 ? 1 : 0;
  }

  const definiteFg = erodeBinary(fgBinary, width, height, bandRadius);
  const definiteBg = erodeBinary(bgBinary, width, height, bandRadius);

  for (let i = 0; i < n; i++) {
    if (definiteFg[i]) trimap[i] = 2;
    else if (definiteBg[i]) trimap[i] = 0;
    else trimap[i] = 1;
  }

  return trimap;
}

export function trimapStats(trimap: Uint8Array): { fg: number; bg: number; unknown: number } {
  let fg = 0;
  let bg = 0;
  let unknown = 0;
  for (let i = 0; i < trimap.length; i++) {
    if (trimap[i] === 2) fg++;
    else if (trimap[i] === 0) bg++;
    else unknown++;
  }
  return { fg, bg, unknown };
}
