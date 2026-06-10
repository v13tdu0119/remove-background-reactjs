import { useCallback, useEffect, useRef, useState } from 'react';
import {
  imageDataToBlob,
  loadImageDataFromFile,
  removeBackgroundByColor,
} from '../pipeline/manualColorRemove';

export type ManualTool = 'eraser' | 'restore' | 'color';

interface ManualEditorProps {
  file: File | null;
  onReset?: () => void;
}

export function ManualEditor({ file, onReset }: ManualEditorProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imageDataRef = useRef<ImageData | null>(null);
  const drawingRef = useRef(false);
  const resultUrlRef = useRef<string | null>(null);
  const [tool, setTool] = useState<ManualTool>('color');
  const [brushSize, setBrushSize] = useState(24);
  const [tolerance, setTolerance] = useState(28);
  const [hasImage, setHasImage] = useState(false);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    const data = imageDataRef.current;
    if (!canvas || !data) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.putImageData(data, 0, 0);
  }, []);

  const syncResultUrl = useCallback(async () => {
    const data = imageDataRef.current;
    if (!data) return;
    const blob = await imageDataToBlob(data);
    if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
    resultUrlRef.current = URL.createObjectURL(blob);
  }, []);

  const loadFile = useCallback(
    async (incoming: File) => {
      const data = await loadImageDataFromFile(incoming);
      imageDataRef.current = data;

      const canvas = canvasRef.current;
      if (canvas) {
        canvas.width = data.width;
        canvas.height = data.height;
        redraw();
      }

      setHasImage(true);
      await syncResultUrl();
    },
    [redraw, syncResultUrl],
  );

  useEffect(() => {
    if (file) {
      void loadFile(file);
    }
  }, [file, loadFile]);

  useEffect(() => {
    return () => {
      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
    };
  }, []);

  const getCanvasPoint = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
  };

  const paintBrush = (x: number, y: number, alpha: number) => {
    const data = imageDataRef.current;
    if (!data) return;
    const { width, height } = data;
    const r = brushSize / 2;
    const r2 = r * r;

    const x0 = Math.max(0, Math.floor(x - r));
    const x1 = Math.min(width - 1, Math.ceil(x + r));
    const y0 = Math.max(0, Math.floor(y - r));
    const y1 = Math.min(height - 1, Math.ceil(y + r));

    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const dx = px - x;
        const dy = py - y;
        if (dx * dx + dy * dy > r2) continue;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const feather = 1 - dist / r;
        const idx = (py * width + px) * 4 + 3;
        const current = data.data[idx];
        data.data[idx] = Math.round(current + (alpha - current) * feather * 0.6);
      }
    }
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!imageDataRef.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drawingRef.current = true;

    const { x, y } = getCanvasPoint(event);

    if (tool === 'color') {
      imageDataRef.current = removeBackgroundByColor(
        imageDataRef.current,
        x,
        y,
        tolerance,
      );
      redraw();
      void syncResultUrl();
    } else {
      paintBrush(x, y, tool === 'eraser' ? 0 : 255);
      redraw();
    }
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !imageDataRef.current || tool === 'color') return;
    const { x, y } = getCanvasPoint(event);
    paintBrush(x, y, tool === 'eraser' ? 0 : 255);
    redraw();
  };

  const handlePointerUp = async (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    event.currentTarget.releasePointerCapture(event.pointerId);
    if (tool !== 'color') {
      await syncResultUrl();
    }
  };

  const handleDownload = () => {
    if (!resultUrlRef.current) return;
    const link = document.createElement('a');
    link.href = resultUrlRef.current;
    link.download = 'manual-cutout.png';
    link.click();
  };

  const handleReset = () => {
    if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
    resultUrlRef.current = null;
    imageDataRef.current = null;
    setHasImage(false);
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    onReset?.();
  };

  return (
    <div className="manual-editor">
      <div className="manual-toolbar">
        <div className="tool-group">
          <span className="tool-label">Công cụ</span>
          <button
            type="button"
            className={`tool-btn ${tool === 'color' ? 'active' : ''}`}
            onClick={() => setTool('color')}
            disabled={!hasImage}
          >
            Chọn màu nền
          </button>
          <button
            type="button"
            className={`tool-btn ${tool === 'eraser' ? 'active' : ''}`}
            onClick={() => setTool('eraser')}
            disabled={!hasImage}
          >
            Tẩy
          </button>
          <button
            type="button"
            className={`tool-btn ${tool === 'restore' ? 'active' : ''}`}
            onClick={() => setTool('restore')}
            disabled={!hasImage}
          >
            Khôi phục
          </button>
        </div>

        {tool === 'color' ? (
          <label className="slider-control">
            <span>Độ nhạy màu: {tolerance}</span>
            <input
              type="range"
              min={4}
              max={80}
              value={tolerance}
              onChange={(e) => setTolerance(Number(e.target.value))}
            />
          </label>
        ) : (
          <label className="slider-control">
            <span>Cỡ brush: {brushSize}px</span>
            <input
              type="range"
              min={6}
              max={120}
              value={brushSize}
              onChange={(e) => setBrushSize(Number(e.target.value))}
            />
          </label>
        )}
      </div>

      <p className="manual-hint">
        {tool === 'color'
          ? 'Click vào vùng nền để xóa màu tương tự. Tăng độ nhạy nếu còn sót.'
          : tool === 'eraser'
            ? 'Vẽ lên vùng cần xóa trong suốt.'
            : 'Vẽ lại vùng bị xóa nhầm.'}
      </p>

      <div className="manual-canvas-wrap checkerboard">
        {!hasImage && (
          <div className="manual-empty">
            <p>Tải ảnh lên hoặc Ctrl+V để bắt đầu</p>
          </div>
        )}
        <canvas
          ref={canvasRef}
          className={`manual-canvas ${hasImage ? 'visible' : ''}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
        />
      </div>

      {hasImage && (
        <div className="viewer-actions">
          <button type="button" className="btn-primary" onClick={handleDownload}>
            Tải PNG
          </button>
          <button type="button" className="btn-secondary" onClick={handleReset}>
            Xóa & làm lại
          </button>
        </div>
      )}
    </div>
  );
}
