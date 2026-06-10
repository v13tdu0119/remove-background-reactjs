import { alphaMattingFromCoarseMask } from '../pipeline/alphaMatting';
import { composeWithMask } from '../pipeline/compose';
import { normalizeCoarseMask } from '../pipeline/postprocess';
import type { LetterboxMeta } from '../pipeline/preprocess';
import { INFERENCE_SIZE } from '../pipeline/types';

export interface RefinementRequest {
  type: 'refine';
  coarseMask: Float32Array;
  originalImageData: ImageData;
  letterbox: LetterboxMeta;
  /** User-edited full-resolution mask — overrides upsampled coarse mask */
  editedMask?: Float32Array;
}

export interface RefinementResponse {
  type: 'success';
  resultImageData: ImageData;
}

export interface RefinementError {
  type: 'error';
  message: string;
}

self.onmessage = (event: MessageEvent<RefinementRequest>) => {
  const { type, coarseMask, originalImageData, letterbox, editedMask } = event.data;

  if (type !== 'refine') {
    return;
  }

  try {
    const normalized = normalizeCoarseMask(coarseMask);
    const alphaMatte = alphaMattingFromCoarseMask(
      normalized,
      INFERENCE_SIZE,
      originalImageData,
      letterbox,
      {},
      editedMask,
    );
    const resultImageData = composeWithMask(originalImageData, alphaMatte);

    const response: RefinementResponse = { type: 'success', resultImageData };
    self.postMessage(response, [resultImageData.data.buffer]);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Lỗi không xác định trong worker.';
    const response: RefinementError = { type: 'error', message };
    self.postMessage(response);
  }
};
