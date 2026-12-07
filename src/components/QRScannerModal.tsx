import React, { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, Loader2, X } from 'lucide-react';
import { friendlyError } from '../utils/friendlyError';

interface QRScannerModalProps {
  open: boolean;
  onClose: () => void;
  onDetect: (value: string) => void;
}

/**
 * Real camera QR scanner. Decodes frames locally with jsQR (no upload, no
 * third-party service). Also accepts a screenshot/image as a fallback when the
 * device or browser cannot grant camera access.
 */
export const QRScannerModal: React.FC<QRScannerModalProps> = ({ open, onClose, onDetect }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const stoppedRef = useRef(false);

  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [scanning, setScanning] = useState(false);

  const stopCamera = () => {
    stoppedRef.current = true;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  };

  const handleDetected = (value: string) => {
    if (!value || stoppedRef.current) return;
    stopCamera();
    onDetect(value);
  };

  const decodeFrame = async () => {
    if (stoppedRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.readyState < 2) {
      rafRef.current = requestAnimationFrame(decodeFrame);
      return;
    }

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const width = video.videoWidth;
    const height = video.videoHeight;
    if (!width || !height) {
      rafRef.current = requestAnimationFrame(decodeFrame);
      return;
    }
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;

    ctx.drawImage(video, 0, 0, width, height);
    const image = ctx.getImageData(0, 0, width, height);

    const { default: jsQR } = await import('jsqr');
    const result = jsQR(image.data, width, height, { inversionAttempts: 'dontInvert' });
    if (result?.data) {
      handleDetected(result.data.trim());
      return;
    }
    rafRef.current = requestAnimationFrame(decodeFrame);
  };

  const startCamera = async () => {
    setError(null);
    setStarting(true);
    stoppedRef.current = false;
    stopCamera();
    stoppedRef.current = false;

    if (!navigator.mediaDevices?.getUserMedia) {
      setStarting(false);
      setError('This browser does not expose a camera API. Upload a QR image instead.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) return;
      video.srcObject = stream;
      await video.play();
      setScanning(true);
      setStarting(false);
      rafRef.current = requestAnimationFrame(decodeFrame);
    } catch (err: unknown) {
      setStarting(false);
      setScanning(false);
      setError(
        /permission|denied|notallowed/i.test(friendlyError(err, 'camera'))
          ? 'Camera permission was denied. Allow camera access, or upload a QR image.'
          : 'Could not start the camera. Allow camera access, or upload a QR image instead.'
      );
    }
  };

  useEffect(() => {
    if (!open) {
      stopCamera();
      setScanning(false);
      setError(null);
      return;
    }
    void startCamera();
    return () => stopCamera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const handleImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const image = new Image();
        image.onload = async () => {
          const canvas = canvasRef.current || document.createElement('canvas');
          canvas.width = image.width;
          canvas.height = image.height;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) return;
          ctx.drawImage(image, 0, 0);
          const data = ctx.getImageData(0, 0, image.width, image.height);
          const { default: jsQR } = await import('jsqr');
          const result = jsQR(data.data, image.width, image.height, {
            inversionAttempts: 'attemptBoth',
          });
          if (result?.data) handleDetected(result.data.trim());
          else setError('No QR code found in that image. Try a clearer screenshot.');
        };
        image.src = String(reader.result);
      } catch {
        setError('Could not read that image file.');
      }
    };
    reader.readAsDataURL(file);
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 backdrop-blur-sm p-4">
      <div className="w-full max-w-sm rounded-3xl bg-slate-900 border border-slate-800 p-5 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Camera className="w-5 h-5 text-amber-400" />
            <div>
              <h3 className="text-base font-bold text-white">Scan Wallet QR</h3>
              <p className="text-[11px] text-slate-400">Point the camera at a wallet QR code.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="p-1 rounded-lg text-slate-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="relative rounded-2xl overflow-hidden bg-black aspect-square border border-slate-800">
          <video
            ref={videoRef}
            playsInline
            muted
            className="w-full h-full object-cover"
          />
          <canvas ref={canvasRef} className="hidden" />

          <div className="pointer-events-none absolute inset-6 border-2 border-amber-400/80 rounded-2xl shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />

          {starting && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-slate-300 text-xs bg-black/50">
              <Loader2 className="w-6 h-6 animate-spin text-amber-400" />
              Starting camera…
            </div>
          )}
          {!scanning && !starting && !error && (
            <div className="absolute inset-0 flex items-center justify-center text-slate-400 text-xs">
              Camera preview
            </div>
          )}
        </div>

        {error && (
          <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-300">
            {error}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <label className="py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs font-semibold text-slate-300 hover:bg-slate-800 flex items-center justify-center gap-1.5 cursor-pointer">
            <ImagePlus className="w-3.5 h-3.5" />
            Upload QR image
            <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
          </label>
          <button
            type="button"
            onClick={() => void startCamera()}
            disabled={starting}
            className="py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold disabled:opacity-60"
          >
            {starting ? 'Starting…' : 'Restart camera'}
          </button>
        </div>

        <p className="text-[10px] text-slate-500 leading-relaxed">
          Camera frames are decoded on this device and never uploaded. Always verify the address shown
          before confirming a withdrawal.
        </p>
      </div>
    </div>
  );
};
