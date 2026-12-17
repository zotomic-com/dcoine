import { isSupabaseConfigured, supabase } from './supabaseClient';
import type {
  PoolAdminOverview,
  PoolBonusWinner,
  PoolPublicState,
  PoolSettings,
  PoolUserState,
} from '../types';

/**
 * Liquidity pool client.
 *
 * Reads are guest-safe RPCs; every balance movement happens in the
 * SECURITY DEFINER functions `pool_join` / `pool_exit_position`, so the browser
 * never touches `user_balances`.
 */

type RpcResult<T> = { success: boolean; error?: string } & T;

const call = async <T>(fn: string, args?: Record<string, unknown>): Promise<T | null> => {
  if (!isSupabaseConfigured || !supabase) return null;
  try {
    const { data, error } = await supabase.rpc(fn, args || {});
    if (error) {
      console.warn(`[pools] ${fn} failed:`, error.message);
      throw new Error(error.message);
    }
    return (data ?? null) as T | null;
  } catch (error) {
    throw error instanceof Error ? error : new Error(String(error));
  }
};

const safeCall = async <T>(fn: string, args?: Record<string, unknown>): Promise<T | null> => {
  try {
    return await call<T>(fn, args);
  } catch {
    return null;
  }
};

export const PoolService = {
  /** Guest-safe pools, totals, published winners and page settings. */
  async getPublicState(): Promise<PoolPublicState | null> {
    return safeCall<PoolPublicState>('get_pool_public_state');
  },

  /** Caller's positions, earnings and totals. */
  async getUserState(): Promise<PoolUserState | null> {
    return safeCall<PoolUserState>('get_pool_user_state');
  },

  async join(
    poolId: string,
    baseAmount: number,
    quoteAmount: number,
    idempotencyKey: string
  ): Promise<RpcResult<{ position_id?: string; usd_value?: number; already_joined?: boolean }>> {
    const result = await call<any>('pool_join', {
      p_pool_id: poolId,
      p_base_amount: baseAmount,
      p_quote_amount: quoteAmount,
      p_idempotency_key: idempotencyKey,
    });
    return result || { success: false, error: 'Could not join that pool right now.' };
  },

  async exit(positionId: string): Promise<
    RpcResult<{ status?: string; cancelled?: boolean; earnings_total?: number }>
  > {
    const result = await call<any>('pool_exit_position', { p_position_id: positionId });
    return result || { success: false, error: 'Could not close that position right now.' };
  },

  /* ----------------------------- admin ----------------------------- */

  async adminOverview(): Promise<PoolAdminOverview | null> {
    return safeCall<PoolAdminOverview>('admin_pool_overview');
  },

  async adminSavePool(pool: Record<string, unknown>): Promise<RpcResult<{ pool?: any }>> {
    const result = await call<any>('admin_save_pool_config', { p_pool: pool });
    return result || { success: false, error: 'Could not save that pool.' };
  },

  async adminDeletePool(id: string): Promise<RpcResult<{}>> {
    const result = await call<any>('admin_delete_pool_config', { p_id: id });
    return result || { success: false, error: 'Could not delete that pool.' };
  },

  async adminReorderPools(ids: string[]): Promise<RpcResult<{}>> {
    const result = await call<any>('admin_reorder_pools', { p_ids: ids });
    return result || { success: false, error: 'Could not reorder the pools.' };
  },

  async adminDistributeProfit(
    poolId: string,
    percent: number,
    note: string
  ): Promise<RpcResult<{ positions_paid?: number; total_usd?: number }>> {
    const result = await call<any>('admin_distribute_pool_profit', {
      p_pool_id: poolId,
      p_percent: percent,
      p_note: note || null,
    });
    return result || { success: false, error: 'Could not distribute profit.' };
  },

  async adminSaveWinner(winner: Partial<PoolBonusWinner>): Promise<RpcResult<{ winner?: any }>> {
    const result = await call<any>('admin_save_pool_bonus_winner', { p_winner: winner });
    return result || { success: false, error: 'Could not save that winner.' };
  },

  async adminDeleteWinner(id: string): Promise<RpcResult<{}>> {
    const result = await call<any>('admin_delete_pool_bonus_winner', { p_id: id });
    return result || { success: false, error: 'Could not delete that winner.' };
  },

  async adminSaveSettings(settings: Partial<PoolSettings>): Promise<RpcResult<{ settings?: any }>> {
    const result = await call<any>('admin_save_pool_settings', { p_settings: settings });
    return result || { success: false, error: 'Could not save the pool page settings.' };
  },
};
