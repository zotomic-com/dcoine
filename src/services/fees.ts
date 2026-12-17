import { isSupabaseConfigured, supabase } from './supabaseClient';
import type {
  FeeQuote,
  FeeTierList,
  FeeTierOverview,
} from '../types';

/**
 * Fee types (Normal / Express / VIP).
 *
 * The selection always starts on `normal`; the user may open the dropdown and
 * pick another type. Eligibility (membership, chain) is resolved on the server
 * so the client cannot grant itself a cheaper tier.
 */

const call = async <T>(fn: string, args?: Record<string, unknown>): Promise<T | null> => {
  if (!isSupabaseConfigured || !supabase) return null;
  try {
    const { data, error } = await supabase.rpc(fn, args || {});
    if (error) {
      console.warn(`[fees] ${fn} failed:`, error.message);
      return null;
    }
    return (data ?? null) as T | null;
  } catch (error) {
    console.warn(`[fees] ${fn} threw:`, error);
    return null;
  }
};

export const FeeService = {
  async getTiers(): Promise<FeeTierList | null> {
    return call<FeeTierList>('get_fee_tiers');
  },

  /** Server quote: fee in USD and in the source token for the given tier. */
  async quote(
    kind: 'send' | 'transfer' | 'withdraw',
    tokenId: string,
    amount: number,
    feeTier: string = 'normal'
  ): Promise<FeeQuote | null> {
    if (!tokenId || !Number.isFinite(amount) || amount <= 0) return null;
    return call<FeeQuote>('quote_fee', {
      p_kind: kind,
      p_token_id: tokenId,
      p_amount: amount,
      p_fee_tier: feeTier,
    });
  },

  async adminOverview() {
    return call<FeeTierOverview>('admin_fee_tier_overview');
  },

  async adminSaveTier(tier: Record<string, unknown>) {
    return call<{ success: boolean; error?: string; tier?: any }>('admin_save_fee_tier', {
      p_tier: tier,
    });
  },

  async adminDeleteTier(id: string) {
    return call<{ success: boolean; error?: string }>('admin_delete_fee_tier', { p_id: id });
  },
};
