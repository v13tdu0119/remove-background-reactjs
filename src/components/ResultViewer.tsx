interface ResultViewerProps {
  originalUrl: string | null;
  resultUrl: string | null;
  onDownload: () => void;
  onReset: () => void;
}

export function ResultViewer({ originalUrl, resultUrl, onDownload, onReset }: ResultViewerProps) {
  if (!originalUrl && !resultUrl) {
    return (
      <div className="viewer-empty">
        <div className="checkerboard preview-placeholder">
          <p>Kết quả sẽ hiển thị tại đây</p>
        </div>
      </div>
    );
  }

  return (
    <div className="viewer">
      <div className="viewer-panel">
        <h3>Ảnh gốc</h3>
        <div className="checkerboard image-frame">
          {originalUrl && <img src={originalUrl} alt="Ảnh gốc" />}
        </div>
      </div>
      <div className="viewer-panel">
        <h3>Đã tách nền</h3>
        <div className="checkerboard image-frame">
          {resultUrl ? (
            <img src={resultUrl} alt="Kết quả tách nền" />
          ) : (
            <div className="processing-placeholder">Đang xử lý...</div>
          )}
        </div>
      </div>
      {resultUrl && (
        <div className="viewer-actions">
          <button type="button" className="btn-primary" onClick={onDownload}>
            Tải PNG
          </button>
          <button type="button" className="btn-secondary" onClick={onReset}>
            Ảnh mới
          </button>
        </div>
      )}
    </div>
  );
}
