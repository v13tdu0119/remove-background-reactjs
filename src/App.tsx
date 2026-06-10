import { useCallback, useState } from 'react';
import { AiMaskEditor } from './components/AiMaskEditor';
import { ImageUploader } from './components/ImageUploader';
import { ManualEditor } from './components/ManualEditor';
import { ProcessingStatus } from './components/ProcessingStatus';
import { ResultViewer } from './components/ResultViewer';
import { useBackgroundRemoval } from './hooks/useBackgroundRemoval';
import { usePasteImage } from './hooks/usePasteImage';
import './App.css';

type Mode = 'ai' | 'manual';

function App() {
  const [mode, setMode] = useState<Mode>('manual');
  const [manualFile, setManualFile] = useState<File | null>(null);

  const {
    progress,
    resultUrl,
    originalUrl,
    editSession,
    processImage,
    finalizeEditing,
    skipEditing,
    cancelEditing,
    reset,
    isProcessing,
    isEditing,
  } = useBackgroundRemoval(mode === 'ai');

  const canUpload =
    mode === 'manual' ||
    (!isProcessing && !isEditing && progress.stage !== 'loading-model' && progress.stage !== 'error');

  const handleImage = useCallback(
    (file: File) => {
      if (mode === 'ai') {
        void processImage(file);
      } else {
        setManualFile(new File([file], file.name, { type: file.type }));
      }
    },
    [mode, processImage],
  );

  usePasteImage(handleImage, canUpload);

  const handleDownload = () => {
    if (!resultUrl) return;
    const link = document.createElement('a');
    link.href = resultUrl;
    link.download = 'removed-background.png';
    link.click();
  };

  const handleModeChange = (next: Mode) => {
    setMode(next);
    setManualFile(null);
    if (next === 'ai') {
      reset();
    }
  };

  return (
    <div className="app">
      <header className="header">
        <div className="header-content">
          <h1>Remove Background</h1>
          <p className="subtitle">
            {mode === 'ai'
              ? 'AI + Alpha Matting — có bút chỉnh mask trước khi tạo ảnh cuối'
              : 'Thủ công: chọn màu nền + brush — không cần AI'}
          </p>
        </div>
      </header>

      <main className="main">
        <div className="mode-tabs">
          <button
            type="button"
            className={`mode-tab ${mode === 'manual' ? 'active' : ''}`}
            onClick={() => handleModeChange('manual')}
          >
            Thủ công
          </button>
          <button
            type="button"
            className={`mode-tab ${mode === 'ai' ? 'active' : ''}`}
            onClick={() => handleModeChange('ai')}
          >
            AI + Matting
          </button>
        </div>

        {mode === 'ai' && !isEditing && (
          <section className="pipeline-diagram">
            <div className="pipeline-step">AI mask</div>
            <span className="pipeline-arrow">→</span>
            <div className="pipeline-step highlight">Bút chỉnh</div>
            <span className="pipeline-arrow">→</span>
            <div className="pipeline-step">Alpha Matting</div>
            <span className="pipeline-arrow">→</span>
            <div className="pipeline-step">PNG</div>
          </section>
        )}

        {mode === 'ai' && <ProcessingStatus progress={progress} />}

        {!isEditing && (
          <ImageUploader onSelect={handleImage} disabled={!canUpload} />
        )}

        {mode === 'manual' ? (
          <ManualEditor file={manualFile} onReset={() => setManualFile(null)} />
        ) : isEditing && editSession ? (
          <AiMaskEditor
            session={editSession}
            onFinalize={finalizeEditing}
            onSkip={skipEditing}
            onCancel={cancelEditing}
          />
        ) : (
          <ResultViewer
            originalUrl={originalUrl}
            resultUrl={resultUrl}
            onDownload={handleDownload}
            onReset={reset}
          />
        )}
      </main>

      <footer className="footer">
        <p>
          {mode === 'manual'
            ? 'Chế độ thủ công — 100% Canvas, không tải model.'
            : 'AI phác thảo → bạn chỉnh bằng bút → Alpha Matting làm mịn viền.'}
        </p>
      </footer>
    </div>
  );
}

export default App;
