import { useCallback, useEffect, useRef, useState } from 'react';
import type { AiEditSession } from '../components/AiMaskEditor';
import { cloneImageData } from '../pipeline/brushMask';
import { loadModel, runInference } from '../pipeline/inference';
import { normalizeCoarseMask, upsampleMaskToOriginal } from '../pipeline/postprocess';
import { preprocessImageWithConfig } from '../pipeline/preprocess';
import {
  DEFAULT_MODEL,
  INFERENCE_SIZE,
  type ModelConfig,
  type PipelineStage,
  type ProcessingProgress,
} from '../pipeline/types';
import type { RefinementError, RefinementResponse } from '../workers/refinement.worker';
import RefinementWorker from '../workers/refinement.worker?worker';

function stageProgress(stage: PipelineStage): number {
  switch (stage) {
    case 'preprocessing':
      return 0.15;
    case 'inference':
      return 0.4;
    case 'editing':
      return 0.55;
    case 'refinement':
      return 0.75;
    case 'composing':
      return 0.9;
    case 'done':
      return 1;
    default:
      return 0;
  }
}

export function useBackgroundRemoval(enabled = true, modelConfig: ModelConfig = DEFAULT_MODEL) {
  const [progress, setProgress] = useState<ProcessingProgress>({
    stage: 'idle',
    message: 'Chưa khởi tạo',
  });
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [originalUrl, setOriginalUrl] = useState<string | null>(null);
  const [editSession, setEditSession] = useState<AiEditSession | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const initStartedRef = useRef(false);
  const resultUrlRef = useRef<string | null>(null);
  const originalUrlRef = useRef<string | null>(null);
  const coarse512Ref = useRef<Float32Array | null>(null);

  const revokeUrls = useCallback(() => {
    if (resultUrlRef.current) {
      URL.revokeObjectURL(resultUrlRef.current);
      resultUrlRef.current = null;
    }
    if (originalUrlRef.current) {
      URL.revokeObjectURL(originalUrlRef.current);
      originalUrlRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!enabled) {
      setProgress({ stage: 'idle', message: 'Chế độ thủ công — không tải model' });
      return;
    }

    let cancelled = false;

    if (!workerRef.current) {
      workerRef.current = new RefinementWorker();
    }

    if (initStartedRef.current) {
      setProgress({ stage: 'ready', message: 'Sẵn sàng — hãy tải ảnh lên' });
      return () => {
        cancelled = true;
      };
    }

    initStartedRef.current = true;

    async function init() {
      setProgress({ stage: 'loading-model', message: 'Đang tải mô hình ONNX (WebGPU)...' });
      try {
        await loadModel(modelConfig);
        if (!cancelled) {
          setProgress({ stage: 'ready', message: 'Sẵn sàng — hãy tải ảnh lên' });
        }
      } catch (error) {
        initStartedRef.current = false;
        if (!cancelled) {
          const message =
            error instanceof Error
              ? `${error.message}\n\nGợi ý: chạy "npm run download-model" hoặc kiểm tra kết nối mạng.`
              : 'Không thể tải mô hình.';
          setProgress({ stage: 'error', message });
        }
      }
    }

    void init();

    return () => {
      cancelled = true;
      revokeUrls();
    };
  }, [enabled, modelConfig, revokeUrls]);

  const runMattingAndCompose = useCallback(
    async (editedMask: Float32Array | undefined) => {
      const session = editSession;
      const coarse512 = coarse512Ref.current;
      const worker = workerRef.current;

      if (!session || !coarse512 || !worker) {
        setProgress({ stage: 'error', message: 'Phiên chỉnh sửa không hợp lệ.' });
        return;
      }

      setEditSession(null);

      setProgress({
        stage: 'refinement',
        message: 'Alpha Matting (KNN + Closed-Form)...',
        progress: stageProgress('refinement'),
      });

      try {
        const imageCopy = cloneImageData(session.originalImageData);
        const resultImageData = await runRefinementWorker(
          worker,
          coarse512,
          imageCopy,
          session.letterbox,
          editedMask,
        );

        setProgress({
          stage: 'composing',
          message: 'Ghép alpha mask...',
          progress: stageProgress('composing'),
        });

        const blob = await imageDataToPngBlob(resultImageData);
        const url = URL.createObjectURL(blob);
        resultUrlRef.current = url;
        setResultUrl(url);
        coarse512Ref.current = null;

        setProgress({
          stage: 'done',
          message: 'Hoàn tất — tải PNG hoặc thử ảnh mới',
          progress: stageProgress('done'),
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Alpha Matting thất bại.';
        setProgress({ stage: 'error', message });
      }
    },
    [editSession],
  );

  const finalizeEditing = useCallback(
    (editedMask: Float32Array) => {
      void runMattingAndCompose(editedMask);
    },
    [runMattingAndCompose],
  );

  const skipEditing = useCallback(() => {
    void runMattingAndCompose(undefined);
  }, [runMattingAndCompose]);

  const processImage = useCallback(
    async (file: File) => {
      if (progress.stage === 'loading-model') {
        return;
      }

      revokeUrls();
      setResultUrl(null);
      setEditSession(null);
      coarse512Ref.current = null;

      const previewUrl = URL.createObjectURL(file);
      originalUrlRef.current = previewUrl;
      setOriginalUrl(previewUrl);

      const image = await loadImageFromFile(file);

      setProgress({
        stage: 'preprocessing',
        message: 'Bước 1 — AI phác thảo mask (512×512)...',
        progress: stageProgress('preprocessing'),
      });

      const preprocessed = preprocessImageWithConfig(image, modelConfig.normalizeSigned);

      setProgress({
        stage: 'inference',
        message: 'Bước 2 — MODNet inference...',
        progress: stageProgress('inference'),
      });

      let coarseMask: Float32Array;
      try {
        coarseMask = await runInference(preprocessed.tensorData, modelConfig);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Inference thất bại.';
        setProgress({ stage: 'error', message });
        return;
      }

      coarse512Ref.current = coarseMask;
      const normalized = normalizeCoarseMask(coarseMask);
      const upsampled = upsampleMaskToOriginal(normalized, INFERENCE_SIZE, preprocessed.letterbox);

      setEditSession({
        originalImageData: cloneImageData(preprocessed.originalImageData),
        mask: upsampled,
        letterbox: preprocessed.letterbox,
        coarseMask512: coarseMask,
      });

      setProgress({
        stage: 'editing',
        message: 'Bước 3 — Chỉnh mask bằng bút (tùy chọn), rồi bấm Tạo ảnh PNG',
        progress: stageProgress('editing'),
      });
    },
    [modelConfig, progress.stage, revokeUrls],
  );

  const reset = useCallback(() => {
    revokeUrls();
    setResultUrl(null);
    setOriginalUrl(null);
    setEditSession(null);
    coarse512Ref.current = null;
    setProgress({ stage: 'ready', message: 'Sẵn sàng — hãy tải ảnh lên' });
  }, [revokeUrls]);

  const cancelEditing = useCallback(() => {
    setEditSession(null);
    coarse512Ref.current = null;
    revokeUrls();
    setOriginalUrl(null);
    setProgress({ stage: 'ready', message: 'Sẵn sàng — hãy tải ảnh lên' });
  }, [revokeUrls]);

  return {
    progress,
    resultUrl,
    originalUrl,
    editSession,
    processImage,
    finalizeEditing,
    skipEditing,
    cancelEditing,
    reset,
    isProcessing: ['preprocessing', 'inference', 'refinement', 'composing'].includes(
      progress.stage,
    ),
    isEditing: progress.stage === 'editing',
  };
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Không thể đọc file ảnh.'));
    };
    img.src = url;
  });
}

function runRefinementWorker(
  worker: Worker,
  coarseMask: Float32Array,
  originalImageData: ImageData,
  letterbox: import('../pipeline/preprocess').LetterboxMeta,
  editedMask?: Float32Array,
): Promise<ImageData> {
  return new Promise((resolve, reject) => {
    const onMessage = (event: MessageEvent<RefinementResponse | RefinementError>) => {
      worker.removeEventListener('message', onMessage);
      worker.removeEventListener('error', onError);

      if (event.data.type === 'success') {
        resolve(event.data.resultImageData);
      } else {
        reject(new Error(event.data.message));
      }
    };

    const onError = () => {
      worker.removeEventListener('message', onMessage);
      worker.removeEventListener('error', onError);
      reject(new Error('Worker gặp lỗi runtime.'));
    };

    worker.addEventListener('message', onMessage);
    worker.addEventListener('error', onError);

    const transferables: Transferable[] = [originalImageData.data.buffer];
    if (editedMask) {
      transferables.push(editedMask.buffer);
    }

    worker.postMessage(
      {
        type: 'refine',
        coarseMask,
        originalImageData,
        letterbox,
        editedMask,
      },
      transferables,
    );
  });
}

async function imageDataToPngBlob(imageData: ImageData): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = imageData.width;
  canvas.height = imageData.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Không thể xuất PNG.');
  }
  ctx.putImageData(imageData, 0, 0);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('toBlob trả về null.'));
    }, 'image/png');
  });
}
