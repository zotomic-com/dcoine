import { createClient } from '@supabase/supabase-js';
import { UserProfile } from '../types';
import { supabase } from './supabaseClient';
import { BalanceService } from './balanceService';

const SUPABASE_URL = (import.meta as any).env?.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_KEY = (import.meta as any).env?.VITE_SUPABASE_ANON_KEY as string | undefined;

type ProfileRow = Record<string, any>;

export interface CreateUserInput {
  username: string;
  email: string;
  /** Optional. When omitted the user is invited by email and sets their own password. */
  password?: string;
  role: UserProfile['role'];
  country?: string;
  kycStatus: UserProfile['kycStatus'];
  status?: 'active' | 'suspended';
  walletBalance?: number;
}

/** Where invited users land to choose a password and finish signing up. */
function inviteRedirect(): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://dcoine.com';
  return `${origin}/auth/confirm?type=invite`;
}

/** Unwrap the JSON body returned by an edge function failure. */
async function functionErrorMessage(error: unknown): Promise<string> {
  const err = error as any;
  const context = err?.context;
  if (context && typeof context.json === 'function') {
    try {
      const body = await context.clone().json();
      if (body?.error) return String(body.error);
    } catch {}
  }
  const message = String(err?.message || '');
  if (/failed to send|not found|404|non-2xx/i.test(message)) {
    return 'The invitation service is unavailable right now. Please try again in a moment.';
  }
  return message || 'The invitation service is unavailable right now. Please try again in a moment.';
}

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const ms = (v: unknown): number => {
  const n = v ? Date.parse(String(v)) : NaN;
  return Number.isFinite(n) ? n : Date.now();
};

export function rowToAdminProfile(row: ProfileRow, dcoinBalance = 0): UserProfile {
  const merchant = Boolean(row.is_merchant);
  const membershipStartedAt = row.membership_started_at
    ? Date.parse(String(row.membership_started_at))
    : NaN;
  const membershipExpiresAt = row.membership_expires_at
    ? Date.parse(String(row.membership_expires_at))
    : NaN;
  const membershipActive = Number.isFinite(membershipExpiresAt) && membershipExpiresAt > Date.now();
  return {
    id: String(row.id),
    username: String(row.username || ''),
    email: String(row.email || ''),
    referralCode: String(row.referral_code || ''),
    referredBy: row.referred_by || undefined,
    role: (row.role === 'admin' || row.role === 'merchant' ? row.role : 'user') as UserProfile['role'],
    twoFactorEnabled: Boolean(row.two_factor_enabled),
    twoFactorSecret: row.two_factor_secret || undefined,
    isMerchant: merchant,
    merchantSecurityPledge: num(row.merchant_security_pledge),
    merchantStatus:
      row.merchant_status === 'pending' ||
      row.merchant_status === 'approved' ||
      row.merchant_status === 'rejected'
        ? row.merchant_status
        : merchant
        ? 'approved'
        : 'none',
    merchantApplicationId: row.merchant_application_id || undefined,
    kycStatus:
      row.kyc_status === 'pending' ||
      row.kyc_status === 'verified' ||
      row.kyc_status === 'rejected'
        ? row.kyc_status
        : 'unverified',
    avatarUrl: String(row.avatar_url || ''),
    country: row.country || undefined,
    preferredCurrency: row.preferred_currency || undefined,
    createdAt: ms(row.created_at),
    lockedMinedBalance: num(row.locked_mined_balance),
    status: row.account_status && row.account_status !== 'active' ? 'suspended' : 'active',
    walletBalance: num(dcoinBalance),
    membershipBadge:
      membershipActive && row.membership_badge ? String(row.membership_badge) : 'free',
    membershipStartedAt: Number.isFinite(membershipStartedAt) ? membershipStartedAt : null,
    membershipExpiresAt: Number.isFinite(membershipExpiresAt) ? membershipExpiresAt : null,
  };
}

/**
 * Admin user management backed by Supabase instead of the local registry.
 *
 * - Listing/updating goes through the admin's own session (RLS `is_admin()`).
 * - Creating an account uses a throwaway Supabase client so the admin is not
 *   signed out. The `handle_new_auth_user` trigger builds the profile, wallet,
 *   mining session and 10 DC bonus; we then apply the admin-chosen fields.
 */
export const AdminService = {
  async listProfiles(): Promise<UserProfile[] | null> {
    if (!supabase) return null;
    try {
      const [profileRes, balanceRes] = await Promise.all([
        supabase.from('profiles').select('*').order('created_at', { ascending: false }).limit(2000),
        supabase.from('user_balances').select('user_id,balance').eq('token_id', 'dcoin'),
      ]);
      if (profileRes.error || !profileRes.data) return null;

      const dcoinByUser = new Map<string, number>();
      for (const row of (balanceRes.data || []) as Array<{ user_id: string; balance: unknown }>) {
        dcoinByUser.set(String(row.user_id), num(row.balance));
      }

      return (profileRes.data as ProfileRow[]).map((row) =>
        rowToAdminProfile(row, dcoinByUser.get(String(row.id)) ?? 0)
      );
    } catch {
      return null;
    }
  },

  async createUser(input: CreateUserInput): Promise<{ ok: boolean; error?: string; id?: string }> {
    if (!supabase || !SUPABASE_URL || !SUPABASE_KEY) {
      return { ok: false, error: 'Supabase is not configured for this deployment.' };
    }

    const email = input.email.trim().toLowerCase();
    const username = input.username.trim();
    const password = (input.password || '').trim();
    let id: string | undefined;
    let inviteNote: string | undefined;

    try {
      const { data: existing } = await supabase
        .from('profiles')
        .select('id')
        .eq('email', email)
        .maybeSingle();
      if (existing) {
        return { ok: false, error: 'A user with this email already exists.' };
      }
    } catch {}

    if (password.length >= 6) {
      // An explicit password was supplied: create the auth account immediately.
      // Separate client so signUp never touches the admin's own session.
      const throwaway = createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false, storageKey: 'dcoine_admin_create' },
      });

      const { data, error } = await throwaway.auth.signUp({
        email,
        password,
        options: {
          data: {
            username,
          },
        },
      });

      if (error) return { ok: false, error: error.message };

      id = data.user?.id;
      if (!id) {
        return {
          ok: false,
          error:
            'Supabase accepted the request but returned no user id. Check the Auth settings (email confirmation / signup disabled).',
        };
      }
      if (!data.session) {
        inviteNote = `Account created. ${email} must confirm the confirmation email before the first login.`;
      }
    } else {
      // Default path: invite by email. The user sets their own password on the
      // secure /auth/confirm?type=invite page, so no password is created here.
      const { data, error } = await supabase.functions.invoke('admin-invite-user', {
        body: { email, username, redirectTo: inviteRedirect() },
      });

      if (error) return { ok: false, error: await functionErrorMessage(error) };

      const payload = (data || {}) as { id?: string; resent?: boolean; email?: string; error?: string };
      if (!payload.id) {
        return { ok: false, error: payload.error || 'The invitation service did not return a user id.' };
      }
      id = payload.id;
      inviteNote = payload.resent
        ? `A fresh set-password link was emailed to ${email}.`
        : `Invitation sent to ${email}. The user sets their own password to finish signing up.`;
    }

    if (!id) {
      return { ok: false, error: 'The invitation service did not return a user id.' };
    }

    // The trigger creates the profile asynchronously, so a short retry loop is enough.
    let created = false;
    for (let attempt = 0; attempt < 12; attempt++) {
      const { data: row } = await supabase
        .from('profiles')
        .select('id')
        .eq('id', id)
        .maybeSingle();
      if (row) {
        created = true;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 350));
    }
    if (!created) {
      return {
        ok: false,
        error:
          'The auth account was created, but its profile row is missing. Check the on_auth_user_created trigger.',
      };
    }

    const patch: Record<string, unknown> = {};
    if (input.role !== 'user') patch.role = input.role;
    if (input.kycStatus !== 'unverified') patch.kyc_status = input.kycStatus;
    if (input.country) patch.country = input.country;
    if (input.status === 'suspended') patch.account_status = 'suspended';
    if (input.role === 'merchant') {
      patch.is_merchant = true;
      patch.merchant_status = 'approved';
    }

    if (Object.keys(patch).length > 0) {
      const { error: patchError } = await supabase.from('profiles').update(patch).eq('id', id);
      if (patchError) {
        return { ok: true, id, error: `Account created, but extra fields failed: ${patchError.message}` };
      }
    }

    // The signup trigger credits the 10 DC welcome bonus. Apply the starting
    // balance chosen by the admin through the audited server RPC.
    if (input.walletBalance && input.walletBalance > 0) {
      try {
        const result = await BalanceService.adminAdjustBalance(
          id,
          'dcoin',
          input.walletBalance,
          0,
          'Admin set starting balance'
        );
        if (!result?.success) {
          return {
            ok: true,
            id,
            error: 'Account created, but the starting balance was rejected.',
          };
        }
      } catch (err) {
        return {
          ok: true,
          id,
          error: `Account created, but the starting balance failed: ${
            err instanceof Error ? err.message : 'unknown error'
          }`,
        };
      }
    }

    return {
      ok: true,
      id,
      error: inviteNote,
    };
  },

  async updateProfile(
    user: UserProfile,
    options?: { adminPassword?: string }
  ): Promise<{ ok: boolean; error?: string }> {
    if (!supabase) return { ok: false, error: 'Supabase is not configured.' };

    const wantsBalance =
      user.walletBalance !== undefined && Number.isFinite(Number(user.walletBalance));
    const wantsLocked =
      user.lockedMinedBalance !== undefined && Number.isFinite(Number(user.lockedMinedBalance));

    // Balance changes require the admin to re-prove authority with their own
    // password. The RPC re-checks is_admin() server-side as well.
    if (wantsBalance || wantsLocked) {
      if (!options?.adminPassword) {
        return { ok: false, error: 'Administrator password is required to change balances.' };
      }
      const verified = await BalanceService.verifyAdminPassword(options.adminPassword);
      if (!verified.ok) {
        return { ok: false, error: verified.error || 'Administrator verification failed.' };
      }
    }

    const patch: Record<string, unknown> = {
      username: user.username,
      role: user.role,
      kyc_status: user.kycStatus,
      country: user.country || null,
      preferred_currency: user.preferredCurrency || 'USD',
      account_status: user.status === 'suspended' ? 'suspended' : 'active',
      is_merchant: Boolean(user.isMerchant),
      merchant_status: user.isMerchant ? 'approved' : user.merchantStatus || 'none',
      updated_at: new Date().toISOString(),
    };
    try {
      const [{ data: profileRow }, { data: balanceRow }] = await Promise.all([
        supabase
          .from('profiles')
          .select('locked_mined_balance')
          .eq('id', user.id)
          .maybeSingle(),
        supabase
          .from('user_balances')
          .select('balance,locked_balance')
          .eq('user_id', user.id)
          .eq('token_id', 'dcoin')
          .maybeSingle(),
      ]);

      const { error } = await supabase.from('profiles').update(patch).eq('id', user.id);
      if (error) return { ok: false, error: error.message };

      const currentBalance = num(balanceRow?.balance);
      const currentLocked = num(balanceRow?.locked_balance ?? profileRow?.locked_mined_balance);
      const targetBalance = wantsBalance ? Number(user.walletBalance) : currentBalance;
      const targetLocked = wantsLocked ? Number(user.lockedMinedBalance) : currentLocked;
      const delta = Number((targetBalance - currentBalance).toFixed(8));
      const lockedDelta = Number((targetLocked - currentLocked).toFixed(8));

      if (Math.abs(delta) > 1e-9 || Math.abs(lockedDelta) > 1e-9) {
        const result = await BalanceService.adminAdjustBalance(
          user.id,
          'dcoin',
          delta,
          lockedDelta,
          'Admin profile edit'
        );
        if (!result?.success) {
          return { ok: false, error: 'Profile saved, but the balance update was rejected.' };
        }
      }

      return { ok: true };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : 'Unknown error' };
    }
  },
};
