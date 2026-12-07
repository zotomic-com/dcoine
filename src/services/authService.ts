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
          data: {
            username: meta.username,
            referred_by: meta.referredBy || null,
            referral_code: meta.referralCode || null,
          },
        },
      });
      if (error) return { success: false, error: friendlyError(error, 'Signup failed. Please try again.') };
      if (!data.user) return { success: false, error: 'Signup failed. Please try again.' };

      // Email confirmation may be enabled on the project; surface that clearly.
      if (!data.session) {
        const signIn = await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password,
        });
        if (signIn.error || !signIn.data.session) {
          return {
            success: true,
            userId: data.user.id,
            needsEmailConfirmation: true,
            error: 'Check your email to confirm your account, then sign in.',
          };
        }
        return { success: true, userId: data.user.id };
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
};
