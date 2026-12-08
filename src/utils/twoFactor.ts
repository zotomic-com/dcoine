/**
 * TOTP (RFC 6238) helpers kept in a lightweight module so importing 2FA code
 * never pulls the heavier wallet/ethers bundle into the first paint.
 */
import * as OTPAuth from 'otpauth';

/** Generate a new random base32 secret for Google Authenticator / Authy. */
export function generateTwoFactorSecret(): string {
  return new OTPAuth.Secret({ size: 20 }).base32;
}

/** Build the otpauth:// URI consumed by authenticator apps and QR renderers. */
export function buildTwoFactorUri(secret: string, accountName = 'admin'): string {
  const totp = new OTPAuth.TOTP({
    issuer: 'Dcoine',
    label: accountName,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(secret),
  });
  return totp.toString();
}

/**
 * Verify a 6-digit TOTP token against the stored secret.
 * Accepts one adjacent 30-second window to tolerate clock drift.
 */
export function verifyTwoFactorCode(inputCode: string, secret?: string): boolean {
  const cleaned = inputCode.trim();
  if (!/^\d{6}$/.test(cleaned) || !secret) {
    return false;
  }
  try {
    const totp = new OTPAuth.TOTP({
      issuer: 'Dcoine',
      algorithm: 'SHA1',
      digits: 6,
      period: 30,
      secret: OTPAuth.Secret.fromBase32(secret),
    });
    return totp.validate({ token: cleaned, window: 1 }) !== null;
  } catch {
    return false;
  }
}
