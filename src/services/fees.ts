import { isSupabaseConfigured, supabase } from './supabaseClient';
import type {
  FeeQuote,
  FeeRecipientResolution,
  FeeScope,
  FeeTierList,
  FeeTierOverview,
} from '../types';

/**
 * Two database-backed fee structures:
 *   - internal: Dcoine account -> Dcoine account (current micro-percentage)
 *   - external: third-party wallet / DEX / CEX withdrawal (previous commission)
 *
 * The selection always starts on `normal`; the user may open the dropdown and
 * pick another type. Eligibility (membership, chain) is resolved on the server
 * so the client cannot grant itself a cheaper tier.
 */

const normalizeScope = (scope?: FeeScope | string | null): FeeScope =>
  String(scope || '').toLowerCase() === 'external' ? 'external' : 'internal';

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
  async getTiers(scope: FeeScope = 'internal'): Promise<FeeTierList | null> {
    return call<FeeTierList>('get_fee_tiers', { p_scope: normalizeScope(scope) });
  },

  /** Server quote: fee in USD and in the source token for the given tier. */
  async quote(
    kind: 'send' | 'transfer' | 'withdraw',
    tokenId: string,
    amount: number,
    feeTier: string = 'normal',
    scope?: FeeScope
  ): Promise<FeeQuote | null> {
    if (!tokenId || !Number.isFinite(amount) || amount <= 0) return null;
    const resolvedScope = normalizeScope(scope ?? (kind === 'send' ? 'internal' : 'external'));
    return call<FeeQuote>('quote_fee', {
      p_kind: kind,
      p_token_id: tokenId,
      p_amount: amount,
      p_fee_tier: feeTier,
      p_scope: resolvedScope,
    });
  },

  /**
   * Resolve whether a recipient is a Dcoine account / platform wallet (internal
   * fee structure) or an external wallet address (external commission). The
   * optional network validates the address against the selected chain using
   * the same DB-backed detection rules as send and withdrawal.
   */
  async resolveRecipient(
    recipient: string,
    network?: string | null
  ): Promise<FeeRecipientResolution | null> {
    const value = recipient.trim();
    if (!value) return null;
    return call<FeeRecipientResolution>('resolve_fee_recipient', {
      p_recipient: value,
      p_network: network || null,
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

  async adminDeleteTier(id: string, scope: FeeScope = 'internal') {
    return call<{ success: boolean; error?: string }>('admin_delete_fee_tier', {
      p_id: id,
      p_scope: normalizeScope(scope),
    });
  },
};
