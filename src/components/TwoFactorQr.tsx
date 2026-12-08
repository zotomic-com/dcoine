import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { buildTwoFactorUri } from '../utils/twoFactor';

interface TwoFactorQrProps {
  secret: string;
  accountName?: string;
  size?: number;
  className?: string;
}

/**
 * Renders a real, scannable otpauth:// QR code for Google Authenticator / Authy.
 */
export const TwoFactorQr: React.FC<TwoFactorQrProps> = ({
  secret,
  accountName = 'admin',
  size = 176,
  className = '',
}) => {
  const [dataUrl, setDataUrl] = useState('');

  useEffect(() => {
    let cancelled = false;
    if (!secret) {
      setDataUrl('');
      return;
    }
    QRCode.toDataURL(buildTwoFactorUri(secret, accountName), {
      width: size,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#0b0f19', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [secret, accountName, size]);

  if (!dataUrl) {
    return (
      <div
        className={`flex items-center justify-center bg-white rounded-xl text-[10px] text-slate-500 ${className}`}
        style={{ width: size, height: size }}
      >
        Generating QR…
      </div>
    );
  }

  return (
    <img
      src={dataUrl}
      width={size}
      height={size}
      className={`rounded-xl bg-white ${className}`}
      alt="Two-factor authentication QR code"
    />
  );
};
