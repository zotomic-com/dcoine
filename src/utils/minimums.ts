import { TokenItem } from '../types';

/**
 * Platform-wide minimums, expressed in USDT value so every listed coin and
 * every chain behaves the same:
 *   deposit / withdrawal / swap  -> 5 USDT or equivalent
 *   account-to-account send      -> 0.01 USDT or equivalent
 *
 * The same rules are enforced in Postgres (`private.assert_min_usd`), these
 * helpers only keep the UI honest before a user signs anything.
 */
export const MIN_TRANSFER_USD = 5;
export const MIN_SEND_USD = 0.01;

const STABLE_SYMBOLS = ['USDT', 'USDC', 'DAI', 'BUSD', 'TUSD', 'FDUSD'];

type PricedToken = Pick<TokenItem, 'symbol'> & { priceUsd?: number };

/** Best USD price available on the client; stablecoins fall back to 1. */
export function tokenUsdPrice(token: PricedToken | null | undefined): number {
  if (!token) return 0;
  const price = Number(token.priceUsd) || 0;
  if (price > 0) return price;
  if (STABLE_SYMBOLS.includes((token.symbol || '').toUpperCase())) return 1;
  return 0;
}

/** True when the amount is worth less than `minUsd` (unknown prices pass). */
export function belowMinimumUsd(
  token: PricedToken | null | undefined,
  amount: number,
  minUsd: number
): boolean {
  const price = tokenUsdPrice(token);
  if (!Number.isFinite(amount) || amount <= 0) return false;
  if (price <= 0 || minUsd <= 0) return false;
  return amount * price + 1e-9 < minUsd;
}

function formatAmount(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0';
  if (value >= 1) return value.toLocaleString('en-US', { maximumFractionDigits: 4 });
  if (value >= 0.0001) return value.toLocaleString('en-US', { maximumFractionDigits: 6 });
  return value.toFixed(8).replace(/0+$/, '').replace(/\.$/, '');
}

/**
 * Polite, human-readable minimum message, e.g.
 * "The minimum send amount is 0.01 USDT (about 0.00017 BNB)."
 */
export function minimumMessage(
  action: 'deposit' | 'withdrawal' | 'swap' | 'send',
  token: PricedToken | null | undefined,
  minUsd: number
): string {
  const price = tokenUsdPrice(token);
  const equivalent =
    price > 0 && token
      ? ` (about ${formatAmount(minUsd / price)} ${token.symbol.toUpperCase()})`
      : '';
  const usd = minUsd.toLocaleString('en-US', { maximumFractionDigits: 2 });
  return `The minimum ${action} amount is ${usd} USDT${equivalent}.`;
}
