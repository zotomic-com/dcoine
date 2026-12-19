import { isSupabaseConfigured, supabase } from './supabaseClient';
import type {
  AdminUserMembershipState,
  MembershipAdminOverview,
  MembershipBadgeDefinition,
  MembershipPaymentRequest,
  MembershipPlan,
  MembershipPurchaseStatus,
  MembershipState,
} from '../types';

/**
 * Membership badges, plans & purchases client.
 *
 * Pricing, activation and assistant-access grants are enforced by SECURITY
 * DEFINER RPCs; USDT BEP20 transfers are verified by the verify-mining-payment
 * edge function (same rail as Mining Assistant payments).
 */

const BADGE_CACHE_KEY = 'dcoine_membership_badges';

export const DEFAULT_MEMBERSHIP_BADGES: MembershipBadgeDefinition[] = [
  {
    slug: 'free',
    name: 'Free',
    description: 'Standard account with access to free 24-hour cloud mining and the P2P marketplace.',
    color: '#94a3b8',
    icon: 'user',
    sort_order: 0,
    is_active: true,
  },
  {
    slug: 'vip',
    name: 'VIP',
    description: 'VIP members enjoy priority perks and bonus rewards across the Dcoine ecosystem.',
    color: '#a855f7',
    icon: 'star',
    sort_order: 1,
    is_active: true,
  },
  {
    slug: 'platinum',
    name: 'Platinum',
    description: 'Platinum members unlock premium platform perks and larger Mining Assistant bundles.',
    color: '#38bdf8',
    icon: 'gem',
    sort_order: 2,
    is_active: true,
  },
  {
    slug: 'gold',
    name: 'Gold',
    description: 'Gold is the top Dcoine membership tier with elite perks and maximum rewards.',
    color: '#f59e0b',
    icon: 'crown',
    sort_order: 3,
    is_active: true,
  },
];

export function cacheMembershipBadges(badges: MembershipBadgeDefinition[]): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (!Array.isArray(badges) || badges.length === 0) return;
    localStorage.setItem(BADGE_CACHE_KEY, JSON.stringify(badges));
  } catch {}
}

export function getCachedMembershipBadges(): MembershipBadgeDefinition[] {
  try {
    if (typeof localStorage === 'undefined') return DEFAULT_MEMBERSHIP_BADGES;
    const raw = localStorage.getItem(BADGE_CACHE_KEY);
    if (!raw) return DEFAULT_MEMBERSHIP_BADGES;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.filter((b) => b && typeof b.slug === 'string');
    }
  } catch {}
  return DEFAULT_MEMBERSHIP_BADGES;
}

export function resolveMembershipBadge(slug?: string | null): MembershipBadgeDefinition {
  const key = String(slug || 'free').trim().toLowerCase() || 'free';
  const all = [...getCachedMembershipBadges(), ...DEFAULT_MEMBERSHIP_BADGES];
  const found = all.find((badge) => String(badge.slug).toLowerCase() === key);
  if (found) return found;
  return {
    slug: key,
    name: key.charAt(0).toUpperCase() + key.slice(1),
    description: '',
    color: '#f59e0b',
    icon: 'crown',
  };
}

type RpcResult<T> = T | null;

const call = async <T>(fn: string, args?: Record<string, unknown>): Promise<RpcResult<T>> => {
  if (!isSupabaseConfigured || !supabase) return null;
  try {
    const { data, error } = await supabase.rpc(fn, args || {});
    if (error) {
      console.warn(`[membership] ${fn} failed:`, error.message);
      return null;
    }
    return (data ?? null) as T;
  } catch (error) {
    console.warn(`[membership] ${fn} threw:`, error);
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

export interface MembershipPaymentVerification {
  status: 'active' | 'pending' | 'failed' | 'invalid' | 'underpaid' | 'error';
  message?: string;
  expiresAt?: string;
  startedAt?: string;
  assistantUntil?: string | null;
  badgeSlug?: string;
  amountUsdt?: number;
  alreadyActive?: boolean;
}

export const MembershipService = {
  async getState(): Promise<MembershipState | null> {
    const result = await call<MembershipState>('get_membership_state');
    if (result?.badges?.length) cacheMembershipBadges(result.badges);
    return result;
  },

  async requestPayment(planId: string): Promise<MembershipPaymentRequest | null> {
    return call<MembershipPaymentRequest>('request_membership_payment', {
      p_plan_id: planId,
    });
  },

  async resumePayment(purchaseId: string): Promise<MembershipPaymentRequest | null> {
    const result = await call<MembershipPaymentRequest>('resume_membership_payment', {
      p_purchase_id: purchaseId,
    });
    return (
      result ||
      ({
        success: false,
        error: 'Could not open that payment request. Please try again.',
      } as MembershipPaymentRequest)
    );
  },

  async submitPayment(
    purchaseId: string,
    txHash: string,
    payer?: string
  ): Promise<{ success: boolean; error?: string }> {
    const result = await call<{ success: boolean; error?: string }>(
      'submit_membership_payment',
      {
        p_purchase_id: purchaseId,
        p_tx_hash: txHash,
        p_payer: payer || null,
      }
    );
    return result || { success: false, error: 'Could not record that transaction. Please try again.' };
  },

  async clearPayment(
    purchaseId: string
  ): Promise<{ success: boolean; error?: string; status?: string }> {
    const result = await call<{ success: boolean; error?: string; status?: string }>(
      'clear_membership_payment',
      { p_purchase_id: purchaseId }
    );
    return result || { success: false, error: 'Could not cancel that request. Please try again.' };
  },

  async verifyPayment(purchaseId: string, txHash: string): Promise<MembershipPaymentVerification> {
    if (!isSupabaseConfigured || !supabase) {
      return { status: 'error', message: 'Payments need the cloud connection.' };
    }
    try {
      const { data, error } = await supabase.functions.invoke('verify-mining-payment', {
        body: { purchaseId, txHash },
      });
      if (error) {
        return { status: 'error', message: await functionErrorMessage(error) };
      }
      const payload = (data || {}) as MembershipPaymentVerification & { error?: string };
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

  async adminOverview(): Promise<MembershipAdminOverview | null> {
    const result = await call<MembershipAdminOverview>('admin_membership_overview');
    if (result?.badges?.length) cacheMembershipBadges(result.badges);
    return result;
  },

  async adminSaveBadge(
    badge: Partial<MembershipBadgeDefinition>
  ): Promise<{ success: boolean; error?: string; id?: string }> {
    const result = await call<{ success: boolean; error?: string; id?: string }>(
      'admin_save_membership_badge',
      { p_badge: badge }
    );
    return result || { success: false, error: 'Could not save the badge.' };
  },

  async adminDeleteBadge(id: string): Promise<{ success: boolean; error?: string }> {
    const result = await call<{ success: boolean; error?: string }>(
      'admin_delete_membership_badge',
      { p_id: id }
    );
    return result || { success: false, error: 'Could not delete the badge.' };
  },

  async adminSavePlan(
    plan: Partial<MembershipPlan>
  ): Promise<{ success: boolean; error?: string; id?: string }> {
    const result = await call<{ success: boolean; error?: string; id?: string }>(
      'admin_save_membership_plan',
      { p_plan: plan }
    );
    return result || { success: false, error: 'Could not save the plan.' };
  },

  async adminDeletePlan(id: string): Promise<{ success: boolean; error?: string }> {
    const result = await call<{ success: boolean; error?: string }>(
      'admin_delete_membership_plan',
      { p_id: id }
    );
    return result || { success: false, error: 'Could not delete the plan.' };
  },

  async adminReviewPurchase(
    id: string,
    status: Exclude<MembershipPurchaseStatus, 'awaiting_payment' | 'verifying'>,
    reason?: string
  ): Promise<{ success: boolean; error?: string; status?: string }> {
    const result = await call<{ success: boolean; error?: string; status?: string }>(
      'admin_review_membership_purchase',
      { p_id: id, p_status: status, p_reason: reason || null }
    );
    return result || { success: false, error: 'Could not update the membership purchase.' };
  },

  async adminGetUserMembership(userId: string): Promise<AdminUserMembershipState> {
    const result = await call<AdminUserMembershipState>('admin_get_user_membership', {
      p_user_id: userId,
    });
    if (result?.badges?.length) cacheMembershipBadges(result.badges);
    return (
      result || {
        success: false,
        error: 'Could not load this member\'s membership details.',
      }
    );
  },

  async adminAssignUserMembership(input: {
    userId: string;
    badgeSlug?: string | null;
    days?: number | null;
    assistantDays?: number;
    revokeAssistant?: boolean;
  }): Promise<AdminUserMembershipState> {
    const result = await call<AdminUserMembershipState>('admin_assign_user_membership', {
      p_user_id: input.userId,
      p_badge_slug: input.badgeSlug ?? null,
      p_days: input.days ?? null,
      p_assistant_days: input.assistantDays ?? 0,
      p_revoke_assistant: Boolean(input.revokeAssistant),
    });
    if (result?.badges?.length) cacheMembershipBadges(result.badges);
    return (
      result || {
        success: false,
        error: 'Could not update this member\'s membership.',
      }
    );
  },
};
