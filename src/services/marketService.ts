import { NetworkId, TokenItem, TokenListingStatus } from '../types';
import { supabaseSelect, supabaseUpsert } from './supabaseClient';
import { withTokenIcon } from './tokenIcons';

/** Row shape of the `tokens` table in Supabase (supabase/schema.sql). */
interface RemoteTokenRow {
  id: string;
  symbol: string;
  name: string;
  network: string;
  contract_address: string | null;
  decimals: number;
  icon_url: string | null;
  is_custom: boolean | null;
  enabled_in_swap: boolean | null;
  listing_status?: string | null;
  platform_sell_price_usd?: number | null;
  platform_buy_price_usd?: number | null;
  purchase_limit_usd?: number | null;
}

const LISTING_STATUSES: TokenListingStatus[] = ['active', 'coming_soon', 'delisted'];

const VALID_NETWORKS: NetworkId[] = [
  'dcoine',
  'ethereum',
  'bsc',
  'solana',
  'polygon',
  'arbitrum',
  'base',
  'sidra',
  'tron',
];

const COINGECKO_IDS: Record<string, string> = {
  btc: 'bitcoin',
  wbtc: 'bitcoin',
  eth: 'ethereum',
  usdt: 'tether',
  usdc: 'usd-coin',
  bnb: 'binancecoin',
  sol: 'solana',
  pol: 'polygon-ecosystem-token',
  arb: 'arbitrum',
  matic: 'matic-network',
  trx: 'tron',
};

const LAST_SYNC_KEY = 'dcoine_market_last_sync';
const CACHE_TTL_MS = 60 * 1000;

export interface LivePriceEntry {
  usd: number;
  usd_24h_change?: number;
}

export const MarketService = {
  /**
   * Normalize stored tokens: DCOIN is intentionally unpriced until minting/listing,
   * and stale hardcoded demo prices are cleared when no live sync has ever run.
   */
  normalizeTokens(tokens: TokenItem[]): TokenItem[] {
    let hasLiveSync = false;
    try {
      hasLiveSync = Boolean(localStorage.getItem(LAST_SYNC_KEY));
    } catch {}

    return tokens.map((token) => {
      const withIcon = withTokenIcon(token);
      if (withIcon.id === 'dcoin' || withIcon.symbol.toUpperCase() === 'DCOIN') {
        return { ...withIcon, priceUsd: 0, change24h: 0 };
      }
      if (!hasLiveSync) {
        return { ...withIcon, priceUsd: 0, change24h: 0 };
      }
      return withIcon;
    });
  },

  /**
   * Load the supported asset catalog from Supabase (public, read-only).
   * Returns null when the database is not configured/unreachable.
   */
  async fetchRemoteTokens(): Promise<TokenItem[] | null> {
    const rows = await supabaseSelect<RemoteTokenRow>(
      'tokens',
      'id,symbol,name,network,contract_address,decimals,icon_url,is_custom,enabled_in_swap,listing_status,platform_sell_price_usd,platform_buy_price_usd,purchase_limit_usd'
    );
    if (!rows || rows.length === 0) return null;

    return rows.map((row) => {
      const network = (VALID_NETWORKS.includes(row.network as NetworkId)
        ? row.network
        : 'dcoine') as NetworkId;
      const listingStatus = LISTING_STATUSES.includes(row.listing_status as TokenListingStatus)
        ? (row.listing_status as TokenListingStatus)
        : 'active';
      return withTokenIcon({
        id: row.id,
        symbol: row.symbol,
        name: row.name,
        network,
        contractAddress: row.contract_address || undefined,
        decimals: row.decimals ?? 18,
        iconUrl: row.icon_url || undefined,
        // Per-user balances and prices always come from the local ledger / live market feed
        balance: 0,
        priceUsd: 0,
        change24h: 0,
        isCustom: row.is_custom ?? false,
        enabledInSwap: row.enabled_in_swap ?? true,
        lockedBalance: 0,
        listingStatus,
        platformSellPriceUsd: Number(row.platform_sell_price_usd || 0),
        platformBuyPriceUsd: Number(row.platform_buy_price_usd || 0),
        purchaseLimitUsd: Number(row.purchase_limit_usd || 0),
      });
    });
  },

  /**
   * Merge the Supabase catalog with the local ledger so user balances,
   * locked mined DC and custom tokens are never lost.
   */
  mergeRemoteTokens(local: TokenItem[], remote: TokenItem[]): TokenItem[] {
    const localById = new Map(local.map((t) => [t.id, t]));
    const remoteIds = new Set(remote.map((t) => t.id));

    const merged = remote.map((token) => {
      const existing = localById.get(token.id);
      if (!existing) return withTokenIcon(token);
      return withTokenIcon({
        ...token,
        // Keep the local official artwork if the catalog row has no icon.
        iconUrl: token.iconUrl || existing.iconUrl,
        balance: existing.balance,
        lockedBalance: existing.lockedBalance,
        priceUsd: token.id === 'dcoin' ? 0 : existing.priceUsd,
        change24h: token.id === 'dcoin' ? 0 : existing.change24h,
      });
    });

    // Keep local-only / imported custom tokens that the catalog does not list
    const localOnly = local.filter((t) => !remoteIds.has(t.id)).map(withTokenIcon);
    return [...merged, ...localOnly];
  },

  /**
   * Persist the admin-managed token catalog (listing status, platform prices
   * and purchase limits) to Supabase so every client sees the same settings.
   * Local state remains the instant UI source; the write is best-effort.
   */
  async saveTokenCatalog(tokens: TokenItem[]): Promise<boolean> {
    if (tokens.length === 0) return false;
    const rows = tokens.map((token) => ({
      id: token.id,
      symbol: token.symbol,
      name: token.name,
      network: token.network,
      contract_address: token.contractAddress || null,
      decimals: token.decimals,
      icon_url: token.iconUrl || null,
      is_custom: token.isCustom ?? false,
      enabled_in_swap: token.enabledInSwap !== false,
      listing_status: token.listingStatus || 'active',
      platform_sell_price_usd: token.platformSellPriceUsd || 0,
      platform_buy_price_usd: token.platformBuyPriceUsd || 0,
      purchase_limit_usd: token.purchaseLimitUsd || 0,
    }));
    return supabaseUpsert('tokens', rows, 'id');
  },

  /** Fetch real spot prices + 24h change from CoinGecko (no API key required). */
  async fetchLivePrices(force = false): Promise<Record<string, LivePriceEntry> | null> {
    if (!force) {
      try {
        const last = Number(localStorage.getItem(LAST_SYNC_KEY) || 0);
        if (last && Date.now() - last < CACHE_TTL_MS) return null; // served from cache/storage
      } catch {}
    }

    const ids = Array.from(new Set(Object.values(COINGECKO_IDS)));
    const url =
      'https://api.coingecko.com/api/v3/simple/price' +
      `?ids=${encodeURIComponent(ids.join(','))}` +
      '&vs_currencies=usd&include_24hr_change=true';

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const res = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
      clearTimeout(timer);
      if (!res.ok) return null;
      const data = (await res.json()) as Record<string, LivePriceEntry>;
      if (!data || typeof data !== 'object') return null;
      try {
        localStorage.setItem(LAST_SYNC_KEY, String(Date.now()));
      } catch {}
      return data;
    } catch {
      return null;
    }
  },

  /** Merge live prices into the token list. DCOIN is never overwritten. */
  applyLivePrices(tokens: TokenItem[], prices: Record<string, LivePriceEntry>): TokenItem[] {
    return tokens.map((token) => {
      if (token.id === 'dcoin' || token.symbol.toUpperCase() === 'DCOIN') {
        return { ...token, priceUsd: 0, change24h: 0 };
      }
      const geckoId = COINGECKO_IDS[token.id] || COINGECKO_IDS[token.symbol.toLowerCase()];
      const entry = geckoId ? prices[geckoId] : undefined;
      if (!entry || typeof entry.usd !== 'number') return token;
      return {
        ...token,
        priceUsd: entry.usd,
        change24h: Number((entry.usd_24h_change ?? 0).toFixed(2)),
      };
    });
  },

  getLastSyncTime(): number | null {
    try {
      const v = localStorage.getItem(LAST_SYNC_KEY);
      return v ? Number(v) : null;
    } catch {
      return null;
    }
  },
};
