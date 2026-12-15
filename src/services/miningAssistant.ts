import { isSupabaseConfigured, supabase } from './supabaseClient';
import type {
  MiningAssistantAdminOverview,
  MiningAssistantPaymentRequest,
  MiningAssistantPrizeTier,
  MiningAssistantPrizeWinner,
  MiningAssistantPublicState,
  MiningAssistantSection,
  MiningAssistantSettings,
  MiningAssistantState,
} from '../types';

/**
 * Mining Assistant client.
 *
 * Everything money-related lives in SECURITY DEFINER RPCs / an edge function:
 * the browser only asks for a plan, submits a tx hash, and reads its own state.
 */

type RpcResult<T> = T | null;

const call = async <T>(fn: string, args?: Record<string, unknown>): Promise<RpcResult<T>> => {
  if (!isSupabaseConfigured || !supabase) return null;
  try {
    const { data, error } = await supabase.rpc(fn, args || {});
    if (error) {
      console.warn(`[assistant] ${fn} failed:`, error.message);
      return null;
    }
    return (data ?? null) as T;
  } catch (error) {
    console.warn(`[assistant] ${fn} threw:`, error);
    return null;
  }
};

const functionErrorMessage = async (error: unknown): Promise<string> => {
  const anyError = error as { message?: string; context?: Response };
  if (anyError?.context) {
    try {
      const payload = await anyError.context.clone().json();
      if (payload?.message) return String(payload.message);
      if (payload?.error) return String(payload.error);
    } catch {}
  }
  return anyError?.message || 'Verification failed. Please try again.';
};

export interface AssistantPaymentVerification {
  status: 'active' | 'pending' | 'failed' | 'invalid' | 'underpaid' | 'error';
  message?: string;
  expiresAt?: string;
  startedAt?: string;
  amountUsdt?: number;
  alreadyActive?: boolean;
}

export const MiningAssistantService = {
  async getState(): Promise<MiningAssistantState | null> {
    return call<MiningAssistantState>('get_mining_assistant_state');
  },

  /** Guest-safe page content, plans, prize pools/winners and real usage stats. */
  async getPublicState(): Promise<MiningAssistantPublicState | null> {
    return call<MiningAssistantPublicState>('get_mining_assistant_public_state');
  },

  async startTrial(): Promise<{ success: boolean; error?: string; expires_at?: string }> {
    const result = await call<{ success: boolean; error?: string; expires_at?: string }>(
      'start_mining_assistant_trial'
    );
    return result || { success: false, error: 'Could not start the free trial right now.' };
  },

  async requestPayment(planId: string): Promise<MiningAssistantPaymentRequest | null> {
    return call<MiningAssistantPaymentRequest>('request_mining_assistant_payment', {
      p_plan_id: planId,
    });
  },

  /** Re-opens an existing pending / rejected payment request. */
  async resumePayment(subscriptionId: string): Promise<MiningAssistantPaymentRequest | null> {
    const result = await call<MiningAssistantPaymentRequest>('resume_mining_assistant_payment', {
      p_subscription_id: subscriptionId,
    });
    return (
      result ||
      ({
        success: false,
        error: 'Could not open that payment request. Please try again.',
      } as MiningAssistantPaymentRequest)
    );
  },

  /** Cancels a pending request and clears it from the user's activations. */
  async clearSubscription(
    subscriptionId: string
  ): Promise<{ success: boolean; error?: string; status?: string }> {
    const result = await call<{ success: boolean; error?: string; status?: string }>(
      'clear_mining_assistant_subscription',
      { p_subscription_id: subscriptionId }
    );
    return result || { success: false, error: 'Could not clear that item. Please try again.' };
  },

  async submitPayment(
    subscriptionId: string,
    txHash: string,
    payer?: string
  ): Promise<{ success: boolean; error?: string }> {
    const result = await call<{ success: boolean; error?: string }>(
      'submit_mining_assistant_payment',
      {
        p_subscription_id: subscriptionId,
        p_tx_hash: txHash,
        p_payer: payer || null,
      }
    );
    return result || { success: false, error: 'Could not record that transaction. Please try again.' };
  },

  async verifyPayment(
    subscriptionId: string,
    txHash: string
  ): Promise<AssistantPaymentVerification> {
    if (!isSupabaseConfigured || !supabase) {
      return { status: 'error', message: 'Payments need the cloud connection.' };
    }
    try {
      const { data, error } = await supabase.functions.invoke('verify-mining-payment', {
        body: { subscriptionId, txHash },
      });
      if (error) {
        return { status: 'error', message: await functionErrorMessage(error) };
      }
      const payload = (data || {}) as AssistantPaymentVerification & { error?: string };
      if (payload.error) {
        return { status: 'error', message: payload.message || String(payload.error) };
      }
      return payload;
    } catch (error) {
      return {
        status: 'error',
        message: error instanceof Error ? error.message : 'Verification failed.',
      };
    }
  },

  /** Claims a matured session and restarts mining when an assistant is active. */
  async tick(): Promise<{
    active: boolean;
    claimed_now?: number;
    mining_end_time?: string | null;
    auto_claim_count?: number;
  } | null> {
    return call('mining_assistant_tick');
  },

  async adminOverview(): Promise<MiningAssistantAdminOverview | null> {
    return call<MiningAssistantAdminOverview>('admin_mining_assistant_overview');
  },

  async adminSavePlan(
    plan: Record<string, unknown>
  ): Promise<{ success: boolean; error?: string; id?: string }> {
    const result = await call<{ success: boolean; error?: string; id?: string }>(
      'admin_save_mining_assistant_plan',
      { p_plan: plan }
    );
    return result || { success: false, error: 'Could not save the plan.' };
  },

  async adminDeletePlan(id: string): Promise<{ success: boolean; error?: string }> {
    const result = await call<{ success: boolean; error?: string }>(
      'admin_delete_mining_assistant_plan',
      { p_id: id }
    );
    return result || { success: false, error: 'Could not delete the plan.' };
  },

  async adminReviewPayment(
    id: string,
    status: 'active' | 'rejected' | 'cancelled' | 'expired',
    reason?: string
  ): Promise<{ success: boolean; error?: string }> {
    const result = await call<{ success: boolean; error?: string }>(
      'admin_review_mining_assistant_payment',
      { p_id: id, p_status: status, p_reason: reason || null }
    );
    return result || { success: false, error: 'Could not update the activation.' };
  },

  async adminSaveSettings(
    settings: Partial<MiningAssistantSettings>
  ): Promise<{ success: boolean; error?: string; settings?: MiningAssistantSettings }> {
    const result = await call<{
      success: boolean;
      error?: string;
      settings?: MiningAssistantSettings;
    }>('admin_save_mining_assistant_settings', { p_settings: settings });
    return result || { success: false, error: 'Could not save the assistant settings.' };
  },

  async adminSaveSection(
    section: Partial<MiningAssistantSection>
  ): Promise<{ success: boolean; error?: string; section?: MiningAssistantSection }> {
    const result = await call<{
      success: boolean;
      error?: string;
      section?: MiningAssistantSection;
    }>('admin_save_mining_assistant_section', { p_section: section });
    return result || { success: false, error: 'Could not save the section.' };
  },

  async adminDeleteSection(id: string): Promise<{ success: boolean; error?: string }> {
    const result = await call<{ success: boolean; error?: string }>(
      'admin_delete_mining_assistant_section',
      { p_id: id }
    );
    return result || { success: false, error: 'Could not delete the section.' };
  },

  async adminSavePrizeTier(
    tier: Partial<MiningAssistantPrizeTier> & { tier: string }
  ): Promise<{ success: boolean; error?: string; tier?: MiningAssistantPrizeTier }> {
    const result = await call<{
      success: boolean;
      error?: string;
      tier?: MiningAssistantPrizeTier;
    }>('admin_save_mining_assistant_prize_tier', { p_tier: tier });
    return result || { success: false, error: 'Could not save the prize pool settings.' };
  },

  async adminSavePrizeWinner(
    winner: Partial<MiningAssistantPrizeWinner>
  ): Promise<{ success: boolean; error?: string; winner?: MiningAssistantPrizeWinner }> {
    const result = await call<{
      success: boolean;
      error?: string;
      winner?: MiningAssistantPrizeWinner;
    }>('admin_save_mining_assistant_prize_winner', { p_winner: winner });
    return result || { success: false, error: 'Could not save the prize winner.' };
  },

  async adminDeletePrizeWinner(id: string): Promise<{ success: boolean; error?: string }> {
    const result = await call<{ success: boolean; error?: string }>(
      'admin_delete_mining_assistant_prize_winner',
      { p_id: id }
    );
    return result || { success: false, error: 'Could not delete the prize winner.' };
  },

  async adminDrawLottery(
    tier: string,
    winnersCount: number,
    prizeAmount?: number | null,
    note?: string
  ): Promise<{
    success: boolean;
    error?: string;
    message?: string;
    drawn_count?: number;
    winners?: MiningAssistantPrizeWinner[];
  }> {
    const result = await call<{
      success: boolean;
      error?: string;
      message?: string;
      drawn_count?: number;
      winners?: MiningAssistantPrizeWinner[];
    }>('admin_draw_mining_assistant_lottery', {
      p_tier: tier,
      p_winners_count: winnersCount,
      p_prize_amount: prizeAmount ?? null,
      p_note: note || null,
    });
    return result || { success: false, error: 'Could not run the lottery draw.' };
  },
};
