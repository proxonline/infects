import React, { useState, useRef, useEffect } from 'react';
import { X, ZoomIn, ZoomOut, Check } from 'lucide-react';

interface AvatarCropModalProps {
  file: File | null;
  onClose: () => void;
  onConfirm: (croppedBlob: Blob) => Promise<void>;
}

export const AvatarCropModal: React.FC<AvatarCropModalProps> = ({ file, onClose, onConfirm }) => {
  const [imageSrc, setImageSrc] = useState<string>('');
  const [zoom, setZoom] = useState(1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [saving, setSaving] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!file) {
      setImageSrc('');
      return;
    }
    const url = URL.createObjectURL(file);
    setImageSrc(url);
    setZoom(1);
    setOffsetX(0);
    setOffsetY(0);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    if (!imageSrc || !canvasRef.current) return;
    const img = new Image();
    img.onload = () => {
      imgRef.current = img;
      drawPreview(img);
    };
    img.src = imageSrc;
  }, [imageSrc]);

  useEffect(() => {
    if (imgRef.current) drawPreview(imgRef.current);
  }, [zoom, offsetX, offsetY]);

  const drawPreview = (img: HTMLImageElement) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 256;
    canvas.width = size;
    canvas.height = size;
    ctx.clearRect(0, 0, size, size);

    const baseScale = Math.max(size / img.width, size / img.height);
    const scale = baseScale * zoom;
    const drawW = img.width * scale;
    const drawH = img.height * scale;
    const x = (size - drawW) / 2 + offsetX;
    const y = (size - drawH) / 2 + offsetY;

    ctx.drawImage(img, x, y, drawW, drawH);
  };

  if (!file) return null;

  const handleSave = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setSaving(true);
    try {
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Could not export cropped image.'))),
          'image/jpeg',
          0.88
        );
      });
      await onConfirm(blob);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-md bg-[var(--bg-secondary)] border border-[var(--border-subtle)] rounded-2xl p-6 space-y-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <h3 className="font-editorial text-xl font-semibold">Adjust Profile Photo</h3>
          <button onClick={onClose} className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex justify-center">
          <div className="w-56 h-56 rounded-full overflow-hidden border-2 border-[var(--accent)] bg-[var(--bg-primary)]">
            <canvas ref={canvasRef} className="w-full h-full object-cover" />
          </div>
        </div>

        <div className="space-y-3 text-xs text-[var(--text-secondary)]">
          <div className="flex items-center gap-3">
            <ZoomOut className="w-4 h-4 shrink-0" />
            <input
              type="range"
              min="1"
              max="2.5"
              step="0.05"
              value={zoom}
              onChange={(e) => setZoom(parseFloat(e.target.value))}
              className="flex-1 accent-[var(--accent)]"
            />
            <ZoomIn className="w-4 h-4 shrink-0" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span>Horizontal</span>
              <input
                type="range"
                min="-100"
                max="100"
                value={offsetX}
                onChange={(e) => setOffsetX(parseInt(e.target.value, 10))}
                className="w-full accent-[var(--accent)]"
              />
            </label>
            <label className="space-y-1">
              <span>Vertical</span>
              <input
                type="range"
                min="-100"
                max="100"
                value={offsetY}
                onChange={(e) => setOffsetY(parseInt(e.target.value, 10))}
                className="w-full accent-[var(--accent)]"
              />
            </label>
          </div>
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <button
            onClick={onClose}
            disabled={saving}
            className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] text-sm font-medium"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] text-sm font-medium disabled:opacity-50"
          >
            <Check className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Photo'}
          </button>
        </div>
      </div>
    </div>
  );
};
