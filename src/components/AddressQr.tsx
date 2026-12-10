import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface AddressQrProps {
  /** Value encoded into the QR (usually a wallet address). */
  value: string;
  /** Displayed size in pixels. The source image is rendered at 2× for sharpness. */
  size?: number;
  /** Optional coin artwork shown in the middle. */
  iconUrl?: string;
  alt?: string;
}

/**
 * Real, scannable QR code for a deposit address.
 *
 * Rendered with high error correction so the small coin badge in the centre
 * does not stop wallets from reading the code.
 */
export const AddressQr: React.FC<AddressQrProps> = ({ value, size = 176, iconUrl, alt = 'Wallet address' }) => {
  const [src, setSrc] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setFailed(false);
    if (!value) {
      setSrc('');
      return;
    }
    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 1,
      errorCorrectionLevel: 'H',
      color: { dark: '#020617', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setSrc(url);
      })
      .catch(() => {
        if (active) {
          setSrc('');
          setFailed(true);
        }
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  if (!value) return null;

  if (!src) {
    return (
      <div
        style={{ width: size, height: size }}
        className="flex items-center justify-center rounded-xl bg-white text-[11px] font-semibold text-slate-500"
      >
        {failed ? 'QR unavailable' : 'Generating QR…'}
      </div>
    );
  }

  return (
    <div className="relative inline-block" style={{ width: size, height: size }}>
      <img
        src={src}
        width={size}
        height={size}
        alt={`${alt} QR code`}
        className="block h-full w-full rounded-xl bg-white p-1"
      />
      {iconUrl && (
        <img
          src={iconUrl}
          alt=""
          aria-hidden="true"
          className="absolute left-1/2 top-1/2 h-8 w-8 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-white object-contain p-0.5 shadow"
        />
      )}
    </div>
  );
};
