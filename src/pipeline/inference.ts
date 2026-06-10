import * as ort from 'onnxruntime-web/webgpu';
import {
  DEFAULT_MODEL,
  LOCAL_MODEL_URL,
  REMOTE_MODEL_URL,
  type ModelConfig,
} from './types';
import { INFERENCE_SIZE } from './types';

let session: ort.InferenceSession | null = null;
let activeConfig: ModelConfig | null = null;
let modelBuffer: ArrayBuffer | null = null;
/** Deduplicates concurrent loadModel calls — WebGPU EP allows only one session. */
let loadingPromise: Promise<ort.InferenceSession> | null = null;
let loadingKey: string | null = null;

function isHtmlPayload(buffer: ArrayBuffer): boolean {
  const head = new TextDecoder().decode(new Uint8Array(buffer, 0, Math.min(64, buffer.byteLength))).trimStart();
  return head.startsWith('<!DOCTYPE') || head.startsWith('<html') || head.startsWith('<');
}

async function fetchModelBuffer(url: string): Promise<ArrayBuffer> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} khi tải ${url}`);
  }

  const buffer = await response.arrayBuffer();

  if (isHtmlPayload(buffer)) {
    throw new Error(
      'Nhận trang HTML thay vì file .onnx — thường do file model chưa tồn tại hoặc URL sai.',
    );
  }

  if (buffer.byteLength < 1_000_000) {
    throw new Error(
      `File model quá nhỏ (${Math.round(buffer.byteLength / 1024)} KB) — có thể bị hỏng hoặc tải dở.`,
    );
  }

  return buffer;
}

async function resolveModelBuffer(config: ModelConfig): Promise<ArrayBuffer> {
  const sources =
    config.url === LOCAL_MODEL_URL
      ? [LOCAL_MODEL_URL, REMOTE_MODEL_URL]
      : [config.url];

  let lastError: Error | null = null;

  for (const url of sources) {
    try {
      const buffer = await fetchModelBuffer(url);
      return buffer;
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
    }
  }

  throw new Error(
    lastError?.message ??
      'Không tải được model. Chạy: npm run download-model',
  );
}

async function resolveExecutionProviders(): Promise<string[]> {
  const gpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<unknown> } }).gpu;

  if (!gpu) {
    return ['wasm'];
  }

  try {
    const adapter = await gpu.requestAdapter();
    if (adapter) {
      return ['webgpu', 'wasm'];
    }
  } catch {
    // Fall through to WASM.
  }

  return ['wasm'];
}

async function createSession(config: ModelConfig): Promise<ort.InferenceSession> {
  modelBuffer = await resolveModelBuffer(config);
  const executionProviders = await resolveExecutionProviders();

  const newSession = await ort.InferenceSession.create(modelBuffer, {
    executionProviders,
    graphOptimizationLevel: 'all',
  });

  session = newSession;
  activeConfig = config;
  return newSession;
}

export async function loadModel(config: ModelConfig = DEFAULT_MODEL): Promise<ort.InferenceSession> {
  const key = config.url;

  if (session && activeConfig?.url === config.url) {
    return session;
  }

  if (loadingPromise && loadingKey === key) {
    return loadingPromise;
  }

  if (session) {
    await session.release();
    session = null;
    activeConfig = null;
    modelBuffer = null;
  }

  loadingKey = key;
  loadingPromise = createSession(config).finally(() => {
    loadingPromise = null;
    loadingKey = null;
  });

  return loadingPromise;
}

export function getSession(): ort.InferenceSession | null {
  return session;
}

export async function runInference(
  tensorData: Float32Array,
  config: ModelConfig = DEFAULT_MODEL,
): Promise<Float32Array> {
  const activeSession = session ?? (await loadModel(config));

  const inputName = config.inputName ?? activeSession.inputNames[0];
  if (!inputName) {
    throw new Error('Không xác định được tên input của model.');
  }

  const inputTensor = new ort.Tensor('float32', tensorData, [
    1,
    3,
    INFERENCE_SIZE,
    INFERENCE_SIZE,
  ]);

  const feeds: Record<string, ort.Tensor> = {
    [inputName]: inputTensor,
  };

  const results = await activeSession.run(feeds);
  const outputName = activeSession.outputNames[0];
  const output = results[outputName];

  if (!output?.data) {
    throw new Error('Mô hình không trả về mask hợp lệ.');
  }

  const data = output.data as Float32Array;
  const spatialSize = INFERENCE_SIZE * INFERENCE_SIZE;

  if (data.length === spatialSize) {
    return data;
  }

  // Handle [1,1,H,W] vs unexpected flat layouts
  if (data.length > spatialSize) {
    return data.slice(0, spatialSize);
  }

  throw new Error(`Mask output size không hợp lệ: ${data.length} (expected ${spatialSize}).`);
}

export async function disposeModel(): Promise<void> {
  if (session) {
    await session.release();
    session = null;
    activeConfig = null;
    modelBuffer = null;
  }
}
