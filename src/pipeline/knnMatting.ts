import type { TrimapValue } from './trimap';

const CELL = 12;

interface KnownSample {
  x: number;
  y: number;
  r: number;
  g: number;
  b: number;
  alpha: number;
}

/**
 * KNN Matting (Chen et al.): unknown pixels inherit α from k nearest
 * known fg/bg samples in combined color + spatial feature space.
 *
 * C = α·F + (1−α)·B  →  α interpolated from neighbors with similar color.
 */
export function knnMatting(
  rgb: Float32Array,
  trimap: Uint8Array,
  width: number,
  height: number,
  k = 12,
): Float32Array {
  const n = width * height;
  const alpha = new Float32Array(n);
  const grid = buildKnownGrid(rgb, trimap, width, height);

  for (let i = 0; i < n; i++) {
    if (trimap[i] === 2) alpha[i] = 1;
    else if (trimap[i] === 0) alpha[i] = 0;
  }

  const sigmaColor = 0.015;
  const sigmaSpace = Math.max(width, height) * 0.04;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (trimap[i] !== 1) continue;

      const r = rgb[i * 3];
      const g = rgb[i * 3 + 1];
      const b = rgb[i * 3 + 2];

      const neighbors = collectCandidates(grid, x, y, width, height, 2);
      if (neighbors.length === 0) {
        alpha[i] = 0.5;
        continue;
      }

      const scored: { dist: number; a: number }[] = [];
      for (const s of neighbors) {
        const dc =
          ((r - s.r) ** 2 + (g - s.g) ** 2 + (b - s.b) ** 2) / (sigmaColor * sigmaColor);
        const ds = ((x - s.x) ** 2 + (y - s.y) ** 2) / (sigmaSpace * sigmaSpace);
        scored.push({ dist: dc + ds, a: s.alpha });
      }

      scored.sort((a, b) => a.dist - b.dist);
      const top = scored.slice(0, Math.min(k, scored.length));

      let weightSum = 0;
      let alphaSum = 0;
      for (const { dist, a } of top) {
        const w = 1 / (1 + dist);
        weightSum += w;
        alphaSum += w * a;
      }

      alpha[i] = weightSum > 0 ? alphaSum / weightSum : 0.5;
    }
  }

  return alpha;
}

function buildKnownGrid(
  rgb: Float32Array,
  trimap: Uint8Array,
  width: number,
  height: number,
): Map<number, KnownSample[]> {
  const grid = new Map<number, KnownSample[]>();
  const cols = Math.ceil(width / CELL);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const t = trimap[i] as TrimapValue;
      if (t !== 0 && t !== 2) continue;

      // Subsample known pixels for speed (every 2px)
      if ((x + y) % 2 !== 0) continue;

      const key = Math.floor(y / CELL) * cols + Math.floor(x / CELL);
      const list = grid.get(key) ?? [];
      list.push({
        x,
        y,
        r: rgb[i * 3],
        g: rgb[i * 3 + 1],
        b: rgb[i * 3 + 2],
        alpha: t === 2 ? 1 : 0,
      });
      grid.set(key, list);
    }
  }

  return grid;
}

function collectCandidates(
  grid: Map<number, KnownSample[]>,
  x: number,
  y: number,
  width: number,
  _height: number,
  ringRadius: number,
): KnownSample[] {
  const cols = Math.ceil(width / CELL);
  const cx = Math.floor(x / CELL);
  const cy = Math.floor(y / CELL);
  const out: KnownSample[] = [];

  for (let dy = -ringRadius; dy <= ringRadius; dy++) {
    for (let dx = -ringRadius; dx <= ringRadius; dx++) {
      const key = (cy + dy) * cols + (cx + dx);
      const cell = grid.get(key);
      if (cell) out.push(...cell);
    }
  }

  return out;
}

/**
 * Closed-Form Matting refinement (Levin et al.) — local linear propagation.
 * Smooths α in unknown region using color-line assumption: α ≈ a·I + b locally.
 */
export function closedFormRefine(
  rgb: Float32Array,
  alpha: Float32Array,
  trimap: Uint8Array,
  width: number,
  height: number,
  iterations = 4,
): Float32Array {
  const n = width * height;
  const out = new Float32Array(alpha);
  const window = 1;

  for (let iter = 0; iter < iterations; iter++) {
    const next = new Float32Array(out);

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        if (trimap[i] !== 1) continue;

        let sumW = 0;
        let sumA = 0;
        const ri = rgb[i * 3];
        const gi = rgb[i * 3 + 1];
        const bi = rgb[i * 3 + 2];

        for (let dy = -window; dy <= window; dy++) {
          for (let dx = -window; dx <= window; dx++) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
            const j = ny * width + nx;

            const dr = ri - rgb[j * 3];
            const dg = gi - rgb[j * 3 + 1];
            const db = bi - rgb[j * 3 + 2];
            const colorDist = dr * dr + dg * dg + db * db;
            const w = Math.exp(-colorDist / 0.002);

            sumW += w;
            sumA += w * out[j];
          }
        }

        next[i] = sumW > 0 ? sumA / sumW : out[i];
      }
    }

    for (let i = 0; i < n; i++) {
      if (trimap[i] === 1) out[i] = next[i];
    }
  }

  for (let i = 0; i < n; i++) {
    out[i] = Math.min(1, Math.max(0, out[i]));
  }

  return out;
}
