import { isSupabaseConfigured, supabase } from './supabaseClient';
import type { WalletLedgerEntry } from '../types';

/**
 * Database-authoritative wallet ledger.
 *
 * `public.get_wallet_ledger()` merges every `transactions` row for the caller
 * with the P2P-wallet moves that only existed in the balance ledger, so send /
 * receive / transfer / withdrawal receipts survive a device change.
 */

const num = (value: unknown): number => {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const optionalNum = (value: unknown): number | null => {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const mapEntry = (raw: any): WalletLedgerEntry => ({
  id: String(raw?.id ?? ''),
  source: raw?.source === 'p2p_wallet' ? 'p2p_wallet' : 'transaction',
  type: (raw?.type || 'transfer') as WalletLedgerEntry['type'],
  symbol: String(raw?.symbol ?? ''),
  amount: num(raw?.amount),
  fiatValue: optionalNum(raw?.fiat_value),
  direction: raw?.direction === 'out' ? 'out' : 'in',
  status: (raw?.status || 'completed') as WalletLedgerEntry['status'],
  hash: raw?.hash ?? null,
  network: raw?.network ?? null,
  chain: raw?.chain ?? null,
  fee: optionalNum(raw?.fee),
  gasFee: optionalNum(raw?.gas_fee),
  feeTier: raw?.fee_tier ?? null,
  fromAddress: raw?.from_address ?? null,
  toAddress: raw?.to_address ?? null,
  counterpartyId: raw?.counterparty_id ?? null,
  counterpartyName: raw?.counterparty_name ?? null,
  blockNumber: optionalNum(raw?.block_number),
  note: raw?.note ?? null,
  memo: raw?.memo ?? null,
  poolId: raw?.pool_id ?? null,
  createdAt: String(raw?.created_at ?? new Date().toISOString()),
});

export const WalletLedgerService = {
  /** Returns null when Supabase is unavailable so callers can fall back. */
  async fetch(limit = 300): Promise<WalletLedgerEntry[] | null> {
    if (!isSupabaseConfigured || !supabase) return null;
    try {
      const { data, error } = await supabase.rpc('get_wallet_ledger', { p_limit: limit });
      if (error) {
        console.warn('[ledger] get_wallet_ledger failed:', error.message);
        return null;
      }
      const rows = Array.isArray(data) ? data : [];
      return rows.map(mapEntry);
    } catch (error) {
      console.warn('[ledger] get_wallet_ledger threw:', error);
      return null;
    }
  },
};
