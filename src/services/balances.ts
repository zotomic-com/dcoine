import { TokenItem, UserProfile } from '../types';

export interface DcoinBalance {
  /** Spendable DC recorded on the platform ledger. */
  available: number;
  /** Mined DC that is held in the native vault (a subset of the ledger balance). */
  locked: number;
  /** Best available total: ledger balance, with a profile fallback for legacy rows. */
  total: number;
}

/**
 * DCOIN is a platform asset: its balance lives on the platform ledger, not on
 * an external chain. It must therefore stay visible no matter which wallet is
 * currently selected, and it must never be treated as a zero-balance token just
 * because the active wallet is an imported/connected wallet.
 */
export function getDcoinBalance(
  tokens: TokenItem[],
  user?: UserProfile | null
): DcoinBalance {
  const variants = tokens.filter((t) => t.symbol.toUpperCase() === 'DCOIN');
  const available = variants.reduce((sum, t) => sum + (Number(t.balance) || 0), 0);
  const locked = variants.reduce((sum, t) => sum + (Number(t.lockedBalance) || 0), 0);

  // Older accounts only recorded the mined amount on the profile. Never let a
  // stale local token row hide DC that the profile still holds.
  const profileLocked = Number(user?.lockedMinedBalance) || 0;
  const total = Math.max(available, profileLocked, 0);
  const safeLocked = Math.max(0, Math.min(locked > 0 ? locked : profileLocked, total));

  return { available: Math.max(available, 0), locked: safeLocked, total };
}

/** True for the platform's own DC asset (DCOIN on the `dcoine` network). */
export function isDcoinToken(token: Pick<TokenItem, 'symbol'>): boolean {
  return token.symbol.toUpperCase() === 'DCOIN';
}
