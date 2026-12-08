import { supabase, isSupabaseConfigured } from './supabaseClient';
import { friendlyError } from '../utils/friendlyError';

export interface SignUpMetadata {
  username: string;
  referredBy?: string;
  referralCode?: string;
}

export interface AuthResult {
  success: boolean;
  userId?: string;
  error?: string;
  needsEmailConfirmation?: boolean;
}

/** Production fallback used when the app runs outside a browser context. */
const FALLBACK_ORIGIN = 'https://dcoine.vercel.app';

function siteOrigin(): string {
  try {
    if (typeof window !== 'undefined' && window.location?.origin) {
      return window.location.origin;
    }
  } catch {}
  return FALLBACK_ORIGIN;
}

/** Where Supabase sends users after they click a confirmation or recovery link. */
function authRedirect(query = ''): string {
  return `${siteOrigin()}/auth/confirm${query}`;
}

/**
 * Thin wrapper around Supabase Auth (email + password).
 * All user credentials live in Supabase Auth; the app never stores passwords
 * in localStorage once Supabase is configured.
 */
export const AuthService = {
  enabled(): boolean {
    return Boolean(supabase && isSupabaseConfigured);
  },

  async signUp(email: string, password: string, meta: SignUpMetadata): Promise<AuthResult> {
    if (!supabase) return { success: false, error: 'Sign up is temporarily unavailable. Please try again shortly.' };
    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: {
          emailRedirectTo: authRedirect(),
          data: {
            username: meta.username,
            referred_by: meta.referredBy || null,
            referral_code: meta.referralCode || null,
          },
        },
      });
      if (error) return { success: false, error: friendlyError(error, 'Signup failed. Please try again.') };
      if (!data.user) return { success: false, error: 'Signup failed. Please try again.' };

      // With email confirmation enabled Supabase creates the user but returns no
      // session until the emailed activation link is opened.
      if (!data.session) {
        return {
          success: true,
          userId: data.user.id,
          needsEmailConfirmation: true,
          error:
            'We emailed a confirmation link from noreplay@dcoine.com. Open it to activate your account, then sign in.',
        };
      }

      return { success: true, userId: data.user.id };
    } catch (e: any) {
      return { success: false, error: friendlyError(e, 'Signup failed. Please try again.') };
    }
  },

  async signIn(email: string, password: string): Promise<AuthResult> {
    if (!supabase) return { success: false, error: 'Sign in is temporarily unavailable. Please try again shortly.' };
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (error) return { success: false, error: friendlyError(error, 'Sign in failed. Please check your details and try again.') };
      if (!data.user) return { success: false, error: 'Invalid credentials.' };
      return { success: true, userId: data.user.id };
    } catch (e: any) {
      return { success: false, error: friendlyError(e, 'Sign in failed. Please try again.') };
    }
  },

  async signOut(): Promise<void> {
    if (!supabase) return;
    try {
      await supabase.auth.signOut();
    } catch {}
  },

  async getCurrentUserId(): Promise<string | null> {
    if (!supabase) return null;
    try {
      const { data } = await supabase.auth.getUser();
      return data.user?.id || null;
    } catch {
      return null;
    }
  },

  async updatePassword(newPassword: string): Promise<boolean> {
    if (!supabase) return false;
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      return !error;
    } catch {
      return false;
    }
  },

  /**
   * Resolve an email OR username to the account email. Falls back to treating
   * the identifier as an email when the lookup RPC is unavailable.
   */
  async resolveEmail(identifier: string): Promise<string | null> {
    const clean = identifier.trim();
    if (!clean) return null;
    if (clean.includes('@')) return clean.toLowerCase();
    if (!supabase) return null;
    try {
      const { data, error } = await supabase.rpc('resolve_login_email', {
        p_identifier: clean,
      });
      if (error || typeof data !== 'string' || !data) return null;
      return data.toLowerCase();
    } catch {
      return null;
    }
  },

  async verifyPassword(email: string, password: string): Promise<boolean> {
    if (!supabase) return false;
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      return !error;
    } catch {
      return false;
    }
  },

  /** Resend the signup confirmation email for an unverified account. */
  async resendConfirmation(email: string): Promise<AuthResult> {
    if (!supabase) {
      return { success: false, error: 'Email is temporarily unavailable. Please try again shortly.' };
    }
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: email.trim().toLowerCase(),
        options: { emailRedirectTo: authRedirect() },
      });
      if (error) {
        return {
          success: false,
          error: friendlyError(error, 'Could not resend the email. Please wait a minute and try again.'),
        };
      }
      return { success: true };
    } catch (e: any) {
      return { success: false, error: friendlyError(e, 'Could not resend the email. Please try again.') };
    }
  },

  /**
   * Ask Supabase to email a recovery link. The result is intentionally generic
   * so the UI never reveals whether an address is registered.
   */
  async requestPasswordReset(email: string): Promise<AuthResult> {
    if (!supabase) {
      return { success: false, error: 'Email is temporarily unavailable. Please try again shortly.' };
    }
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
        redirectTo: authRedirect('?type=recovery'),
      });
      if (error) {
        if (/rate limit|too many|over_email_send_rate_limit/i.test(error.message || '')) {
          return {
            success: false,
            error: 'Too many attempts. Please wait a minute and try again.',
          };
        }
        return { success: true };
      }
      return { success: true };
    } catch (e: any) {
      const message = String(e?.message || '');
      if (/rate limit|too many/i.test(message)) {
        return { success: false, error: 'Too many attempts. Please wait a minute and try again.' };
      }
      return { success: true };
    }
  },

  /** Verify a token_hash from a confirmation or recovery email link. */
  async verifyEmailLink(
    tokenHash: string,
    type: string
  ): Promise<{ success: boolean; error?: string }> {
    if (!supabase) {
      return { success: false, error: 'Email links are unavailable right now. Please try again shortly.' };
    }
    try {
      const { error } = await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type: type as any,
      });
      if (error) {
        return {
          success: false,
          error: friendlyError(
            error,
            'This link is invalid or has expired. Request a new email and try again.'
          ),
        };
      }
      return { success: true };
    } catch (e: any) {
      return {
        success: false,
        error: friendlyError(e, 'This link is invalid or has expired. Request a new email and try again.'),
      };
    }
  },
};
