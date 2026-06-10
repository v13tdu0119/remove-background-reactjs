import { useRef } from 'react';

interface ImageUploaderProps {
  onSelect: (file: File) => void;
  disabled?: boolean;
}

export function ImageUploader({ onSelect, disabled }: ImageUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      onSelect(file);
    }
    event.target.value = '';
  };

  return (
    <div className="uploader">
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={handleChange}
        disabled={disabled}
        hidden
        id="image-input"
      />
      <label htmlFor="image-input" className={`upload-btn ${disabled ? 'disabled' : ''}`}>
        <span className="upload-icon">↑</span>
        Chọn ảnh để tách nền
      </label>
      <p className="upload-hint">
        PNG, JPG, WebP — hoặc nhấn <kbd>Ctrl</kbd>+<kbd>V</kbd> để dán ảnh từ clipboard
      </p>
    </div>
  );
}
