import type { ProcessingProgress } from '../pipeline/types';

interface ProcessingStatusProps {
  progress: ProcessingProgress;
}

const STAGE_LABELS: Record<string, string> = {
  idle: 'Chờ',
  'loading-model': 'Tải model',
  ready: 'Sẵn sàng',
  preprocessing: 'Tiền xử lý',
  inference: 'AI Inference',
  editing: 'Chỉnh bút',
  refinement: 'Alpha Matting',
  composing: 'Ghép ảnh',
  done: 'Xong',
  error: 'Lỗi',
};

export function ProcessingStatus({ progress }: ProcessingStatusProps) {
  const isError = progress.stage === 'error';
  const pct = Math.round((progress.progress ?? 0) * 100);

  return (
    <div className={`status ${isError ? 'status-error' : ''}`}>
      <div className="status-header">
        <span className="status-badge">{STAGE_LABELS[progress.stage] ?? progress.stage}</span>
        {!isError && progress.progress !== undefined && (
          <span className="status-pct">{pct}%</span>
        )}
      </div>
      <p className="status-message">{progress.message}</p>
      {!isError && progress.progress !== undefined && (
        <div className="progress-bar">
          <div className="progress-fill" style={{ width: `${pct}%` }} />
        </div>
      )}
    </div>
  );
}
