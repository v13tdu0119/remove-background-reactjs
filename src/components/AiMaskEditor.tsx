import { useCallback, useEffect, useRef, useState } from 'react';
import {
  cloneMask,
  drawMaskOverlay,
  drawMaskPreview,
  paintMaskBrush,
} from '../pipeline/brushMask';
import type { LetterboxMeta } from '../pipeline/preprocess';

export type AiBrushTool = 'restore' | 'erase';

export interface AiEditSession {
  originalImageData: ImageData;
  mask: Float32Array;
  letterbox: LetterboxMeta;
  coarseMask512: Float32Array;
}

interface AiMaskEditorProps {
  session: AiEditSession;
  onFinalize: (editedMask: Float32Array) => void;
  onSkip: () => void;
  onCancel: () => void;
}

export function AiMaskEditor({ session, onFinalize, onSkip, onCancel }: AiMaskEditorProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const maskRef = useRef<Float32Array>(cloneMask(session.mask));
  const drawingRef = useRef(false);
  const [tool, setTool] = useState<AiBrushTool>('restore');
  const [brushSize, setBrushSize] = useState(28);
  const [showOverlay, setShowOverlay] = useState(true);

  const { originalImageData } = session;
  const { width, height } = originalImageData;

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawMaskPreview(ctx, originalImageData, maskRef.current, width, height);
    if (showOverlay) {
      drawMaskOverlay(ctx, maskRef.current, width, height);
    }
  }, [originalImageData, width, height, showOverlay]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas) {
      canvas.width = width;
      canvas.height = height;
      redraw();
    }
  }, [width, height, redraw]);

  useEffect(() => {
    maskRef.current = cloneMask(session.mask);
    redraw();
  }, [session, redraw]);

  const getCanvasPoint = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const stroke = (x: number, y: number) => {
    paintMaskBrush(maskRef.current, width, height, x, y, brushSize, tool === 'restore' ? 1 : 0);
    redraw();
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    drawingRef.current = true;
    const { x, y } = getCanvasPoint(event);
    stroke(x, y);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const { x, y } = getCanvasPoint(event);
    stroke(x, y);
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    event.currentTarget.releasePointerCapture(event.pointerId);
  };

  return (
    <div className="manual-editor ai-mask-editor">
      <div className="ai-edit-banner">
        <strong>Bước chỉnh mask</strong> — AI đã phác thảo vùng chủ thể. Dùng bút sửa trước khi
        Alpha Matting tạo ảnh cuối.
      </div>

      <div className="manual-toolbar">
        <div className="tool-group">
          <span className="tool-label">Bút</span>
          <button
            type="button"
            className={`tool-btn ${tool === 'restore' ? 'active' : ''}`}
            onClick={() => setTool('restore')}
          >
            Khôi phục
          </button>
          <button
            type="button"
            className={`tool-btn ${tool === 'erase' ? 'active' : ''}`}
            onClick={() => setTool('erase')}
          >
            Tẩy nền
          </button>
        </div>

        <label className="slider-control">
          <span>Cỡ bút: {brushSize}px</span>
          <input
            type="range"
            min={6}
            max={120}
            value={brushSize}
            onChange={(e) => setBrushSize(Number(e.target.value))}
          />
        </label>

        <label className="overlay-toggle">
          <input
            type="checkbox"
            checked={showOverlay}
            onChange={(e) => setShowOverlay(e.target.checked)}
          />
          Hiện vùng sửa
        </label>
      </div>

      <p className="manual-hint">
        <span className="legend legend-keep">Xanh</span> = giữ &nbsp;
        <span className="legend legend-remove">Đỏ</span> = xóa &nbsp;— vẽ lên vùng AI bỏ sót
        hoặc cắt nhầm.
      </p>

      <div className="manual-canvas-wrap checkerboard">
        <canvas
          ref={canvasRef}
          className="manual-canvas visible"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
        />
      </div>

      <div className="viewer-actions">
        <button
          type="button"
          className="btn-primary"
          onClick={() => onFinalize(cloneMask(maskRef.current))}
        >
          Tạo ảnh PNG (Alpha Matting)
        </button>
        <button type="button" className="btn-secondary" onClick={onSkip}>
          Bỏ qua — dùng mask AI
        </button>
        <button type="button" className="btn-secondary" onClick={onCancel}>
          Hủy
        </button>
      </div>
    </div>
  );
}
