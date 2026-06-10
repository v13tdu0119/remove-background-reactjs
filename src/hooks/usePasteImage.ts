import { useEffect } from 'react';

function getImageFromClipboard(event: ClipboardEvent): File | null {
  const items = event.clipboardData?.items;
  if (!items) return null;

  for (const item of items) {
    if (item.type.startsWith('image/')) {
      const blob = item.getAsFile();
      if (blob) {
        const ext = item.type.split('/')[1]?.replace('jpeg', 'jpg') ?? 'png';
        return new File([blob], `pasted-image.${ext}`, { type: item.type });
      }
    }
  }

  return null;
}

export function usePasteImage(onPaste: (file: File) => void, enabled = true) {
  useEffect(() => {
    if (!enabled) return;

    const handlePaste = (event: ClipboardEvent) => {
      const target = event.target;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        (target instanceof HTMLElement && target.isContentEditable)
      ) {
        return;
      }

      const file = getImageFromClipboard(event);
      if (!file) return;

      event.preventDefault();
      onPaste(file);
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [onPaste, enabled]);
}
