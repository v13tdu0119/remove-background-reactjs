export type PipelineStage =
  | 'idle'
  | 'loading-model'
  | 'ready'
  | 'preprocessing'
  | 'inference'
  | 'editing'
  | 'refinement'
  | 'composing'
  | 'done'
  | 'error';

export interface ProcessingProgress {
  stage: PipelineStage;
  message: string;
  progress?: number;
}

export interface ModelConfig {
  /** Local path or remote URL */
  url: string;
  inputName?: string;
  inputSize: number;
  /** Normalize pixels to [-1, 1] when true, [0, 1] when false */
  normalizeSigned: boolean;
}

/** Xenova MODNet fp16 — better quality than quantized */
export const REMOTE_MODEL_URL =
  'https://huggingface.co/Xenova/modnet/resolve/main/onnx/model_fp16.onnx';

export const LOCAL_MODEL_URL = '/models/modnet.onnx';

export const DEFAULT_MODEL: ModelConfig = {
  url: LOCAL_MODEL_URL,
  inputSize: 512,
  normalizeSigned: true,
};

export const INFERENCE_SIZE = 512;
