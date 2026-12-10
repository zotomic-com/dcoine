/**
 * Popularity order used by the coin pickers after a chain is selected.
 *
 * Stablecoins and the chain's native asset come first, followed by the major
 * listed assets. Unknown/custom tokens keep their relative order and sink to
 * the bottom so a long tail of imported contracts never buries USDT.
 */
const POPULARITY: Record<string, number> = {
  USDT: 0,
  USDC: 1,
  DCOIN: 2,
  ETH: 3,
  BNB: 4,
  SOL: 5,
  TRX: 6,
  POL: 7,
  ARB: 8,
  BTC: 9,
  SDA: 10,
};

/** Maximum number of popular coins offered per chain in a picker. */
export const MAX_POPULAR_TOKENS = 12;

export interface PopularityToken {
  symbol: string;
  balance?: number;
}

export function popularityRank(symbol: string): number {
  return POPULARITY[symbol.toUpperCase()] ?? 100;
}

/**
 * Sort tokens by recognised popularity, then by spendable balance, and return
 * at most `limit` entries. The caller decides whether the balance is spot,
 * escrow, or on-chain.
 */
export function popularTokens<T extends PopularityToken>(list: T[], limit = MAX_POPULAR_TOKENS): T[] {
  return [...list]
    .sort((a, b) => {
      const rank = popularityRank(a.symbol) - popularityRank(b.symbol);
      if (rank !== 0) return rank;
      const balance = (b.balance || 0) - (a.balance || 0);
      if (balance !== 0) return balance;
      return a.symbol.localeCompare(b.symbol);
    })
    .slice(0, limit);
}
