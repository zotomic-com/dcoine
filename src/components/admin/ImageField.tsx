import React, { useRef, useState } from 'react';
import { Upload, Link2, X, ImageIcon } from 'lucide-react';

interface ImageFieldProps {
  label: string;
  value?: string;
  onChange: (value: string) => void;
  help?: string;
  accept?: string;
  previewClassName?: string;
  placeholder?: string;
}

/**
 * Image picker that accepts either a pasted URL or a local file upload
 * (encoded as a data URL so it survives a database round-trip).
 */
export const ImageField: React.FC<ImageFieldProps> = ({
  label,
  value = '',
  onChange,
  help,
  accept = 'image/*',
  previewClassName = 'h-16 w-16 rounded-xl object-contain bg-slate-950 border border-slate-800 p-1',
  placeholder = 'https://example.com/image.png',
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFile = (file?: File | null) => {
    setError(null);
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please choose an image file.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError('Image is too large. Please use a file under 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') onChange(reader.result);
    };
    reader.onerror = () => setError('Could not read that file.');
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-2">
      <label className="text-xs font-semibold text-slate-300 block">{label}</label>
      <div className="flex items-start gap-3">
        {value ? (
          <img src={value} alt={`${label} preview`} className={previewClassName} />
        ) : (
          <div className={`${previewClassName} flex items-center justify-center text-slate-600`}>
            <ImageIcon className="h-6 w-6" />
          </div>
        )}

        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <Link2 className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={value}
                onChange={(event) => {
                  setError(null);
                  onChange(event.target.value);
                }}
                placeholder={placeholder}
                className="w-full rounded-lg border border-slate-800 bg-slate-950 py-2 pl-8 pr-2.5 text-xs text-white focus:border-amber-500 focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex shrink-0 items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-2 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/20"
            >
              <Upload className="h-3.5 w-3.5" />
              Upload
            </button>
            {value && (
              <button
                type="button"
                onClick={() => onChange('')}
                title="Clear image"
                className="shrink-0 rounded-lg border border-slate-800 bg-slate-950 p-2 text-slate-400 hover:text-rose-300"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept={accept}
            className="hidden"
            onChange={(event) => {
              handleFile(event.target.files?.[0]);
              event.target.value = '';
            }}
          />
          {help && !error && <p className="text-[11px] text-slate-500">{help}</p>}
          {error && <p className="text-[11px] text-rose-400">{error}</p>}
        </div>
      </div>
    </div>
  );
};
