import { createClient } from '@supabase/supabase-js';
import { supabase } from './supabaseClient';

/**
 * Thin client for the server-authoritative money RPCs.
 *
 * Every function here returns `null` when Supabase is not configured (demo /
 * offline mode). Callers may fall back to a local simulation only in that case;
 * they must NOT write user_balances directly.
 */

const SUPABASE_URL = (import.meta as any).env?.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_KEY = (import.meta as any).env?.VITE_SUPABASE_ANON_KEY as string | undefined;

async function rpc<T>(name: string, args?: Record<string, unknown>): Promise<T | null> {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase.rpc(name, args);
    if (error) {
      throw new Error(error.message);
    }
    return (data ?? null) as T | null;
  } catch (err) {
    throw err instanceof Error ? err : new Error(String(err));
  }
}

export interface MiningRpcResult {
  success: boolean;
  already_active?: boolean;
  session_id?: string;
  start_time?: string;
  end_time?: string;
  error?: string;
  boost_clicks?: number;
  already_boosted?: boolean;
  claimed_amount?: number;
  balance?: number;
  transaction_id?: string;
}

export interface SwapRpcResult {
  success: boolean;
  swap_id?: string;
  tx_hash?: string;
  from_token?: string;
  to_token?: string;
  from_amount?: number;
  to_amount?: number;
  fee_amount?: number;
  fee_percent?: number;
  from_balance?: number;
  to_balance?: number;
}

export interface BalanceRpcResult {
  success: boolean;
  balance?: number;
  buyer_balance?: number;
  already_credited?: boolean;
  already_released?: boolean;
  already_refunded?: boolean;
  spot_balance?: number;
  escrow_balance?: number;
  fee_amount?: number;
  fee_usd?: number;
  fee_tier?: string;
}

export interface SendRpcResult {
  success: boolean;
  recipient_id?: string;
  recipient_username?: string;
  balance?: number;
  tx_hash?: string;
  fee_amount?: number;
  fee_usd?: number;
  fee_tier?: string;
}

export const BalanceService = {
  async startMining(): Promise<MiningRpcResult | null> {
    return rpc<MiningRpcResult>('start_mining_session');
  },

  async boostMining(): Promise<MiningRpcResult | null> {
    return rpc<MiningRpcResult>('boost_mining_session');
  },

  async claimMining(): Promise<MiningRpcResult | null> {
    return rpc<MiningRpcResult>('claim_mining_reward');
  },

  async executeSwap(
    fromToken: string,
    toToken: string,
    amount: number,
    idempotencyKey: string
  ): Promise<SwapRpcResult | null> {
    return rpc<SwapRpcResult>('execute_swap', {
      p_from_token: fromToken,
      p_to_token: toToken,
      p_from_amount: amount,
      p_idempotency_key: idempotencyKey,
    });
  },

  async creditDeposit(
    tokenId: string,
    amount: number,
    txHash: string,
    network: string
  ): Promise<BalanceRpcResult | null> {
    return rpc<BalanceRpcResult>('credit_deposit', {
      p_token_id: tokenId,
      p_amount: amount,
      p_tx_hash: txHash,
      p_network: network,
    });
  },

  async debitWithdrawal(
    tokenId: string,
    amount: number,
    network: string,
    address: string,
    txHash: string,
    feeTier: string = 'normal'
  ): Promise<BalanceRpcResult | null> {
    return rpc<BalanceRpcResult>('debit_withdrawal', {
      p_token_id: tokenId,
      p_amount: amount,
      p_network: network,
      p_address: address,
      p_tx_hash: txHash,
      p_fee_tier: feeTier,
    });
  },

  async p2pMoveToEscrow(tokenId: string, amount: number): Promise<BalanceRpcResult | null> {
    return rpc<BalanceRpcResult>('p2p_move_to_escrow', {
      p_token_id: tokenId,
      p_amount: amount,
    });
  },

  async p2pMoveFromEscrow(tokenId: string, amount: number): Promise<BalanceRpcResult | null> {
    return rpc<BalanceRpcResult>('p2p_move_from_escrow', {
      p_token_id: tokenId,
      p_amount: amount,
    });
  },

  async p2pLockEscrow(
    tradeId: string,
    sellerId: string,
    buyerId: string,
    tokenId: string,
    gross: number,
    fee: number,
    net: number
  ): Promise<BalanceRpcResult | null> {
    return rpc<BalanceRpcResult>('p2p_lock_escrow', {
      p_trade_id: tradeId,
      p_seller_id: sellerId,
      p_buyer_id: buyerId,
      p_token_id: tokenId,
      p_gross: gross,
      p_fee: fee,
      p_net: net,
    });
  },

  async p2pReleaseTrade(tradeId: string): Promise<BalanceRpcResult | null> {
    return rpc<BalanceRpcResult>('p2p_release_trade', { p_trade_id: tradeId });
  },

  async p2pRefundTrade(tradeId: string): Promise<BalanceRpcResult | null> {
    return rpc<BalanceRpcResult>('p2p_refund_trade', { p_trade_id: tradeId });
  },

  /**
   * Send balance to another Dcoine account. The recipient may be a username,
   * email, referral code or account id; the RPC resolves it and settles both
   * legs atomically.
   */
  async sendToUser(
    recipient: string,
    tokenId: string,
    amount: number,
    note: string,
    idempotencyKey: string,
    feeTier: string = 'normal'
  ): Promise<SendRpcResult | null> {
    return rpc<SendRpcResult>('send_to_user', {
      p_recipient: recipient,
      p_token_id: tokenId,
      p_amount: amount,
      p_note: note || null,
      p_idempotency_key: idempotencyKey,
      p_fee_tier: feeTier,
    });
  },

  async adminAdjustBalance(
    userId: string,
    tokenId: string,
    delta: number,
    lockedDelta: number,
    reason: string
  ): Promise<BalanceRpcResult | null> {
    return rpc<BalanceRpcResult>('admin_adjust_balance', {
      p_user_id: userId,
      p_token_id: tokenId,
      p_delta: delta,
      p_locked_delta: lockedDelta,
      p_reason: reason,
    });
  },

  /**
   * Re-authenticate the signed-in admin without disturbing their session.
   * A throwaway client is used so the current access token stays valid.
   */
  async verifyAdminPassword(password: string): Promise<{ ok: boolean; error?: string }> {
    if (!supabase || !SUPABASE_URL || !SUPABASE_KEY) {
      return { ok: false, error: 'Supabase is not configured.' };
    }
    if (!password) return { ok: false, error: 'Enter your administrator password.' };

    const { data: userData } = await supabase.auth.getUser();
    const email = userData?.user?.email;
    if (!email) return { ok: false, error: 'No signed-in administrator email found.' };

    const throwaway = createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        storageKey: 'dcoine_admin_reauth',
      },
    });
    try {
      const { error } = await throwaway.auth.signInWithPassword({ email, password });
      if (error) return { ok: false, error: 'Password verification failed.' };
      return { ok: true };
    } catch {
      return { ok: false, error: 'Password verification failed.' };
    } finally {
      try {
        await throwaway.auth.signOut();
      } catch {}
    }
  },
};
