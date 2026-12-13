import { AuthService } from './authService';
import { ServerSync, ServerState } from './serverSync';
import { StorageService } from './storage';
import { supabase } from './supabaseClient';
import { AppNotification, MiningSession, TokenItem, UserProfile, UserWallet } from '../types';

/**
 * UserSession is the single entry point for authentication and server-side
 * hydration. Supabase Auth is the source of truth; localStorage is only a
 * synchronous cache that the UI reads from.
 */

const AUTH_STORAGE_KEY = 'dcoine_supabase_auth';

function broadcastSession(type: 'USER_LOGGED_IN' | 'USER_LOGGED_OUT', user?: UserProfile) {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel('dcoine_session_bus');
      bc.postMessage({ type, user });
      setTimeout(() => bc.close(), 100);
    }
  } catch {}
}

function mergeNotifications(
  server: AppNotification[],
  local: AppNotification[],
  userId: string,
  isAdmin: boolean
): AppNotification[] {
  const cleared = new Set(StorageService.getClearedNotificationIds(userId));
  const seen = new Set(server.map((n) => n.id));
  const localOnly = local.filter((n) => {
    if (seen.has(n.id) || cleared.has(n.id)) return false;
    if (n.userId) return n.userId === userId;
    return isAdmin ? n.recipientRole === 'admin' : n.recipientRole !== 'admin';
  });
  const serverVisible = server.filter((n) => !cleared.has(n.id));
  return [...serverVisible, ...localOnly].sort((a, b) => b.createdAt - a.createdAt);
}

function mergeTokens(catalog: TokenItem[], serverTokens: TokenItem[]): TokenItem[] {
  const byId = new Map(serverTokens.map((t) => [t.id, t]));
  const merged = catalog.map((t) => {
    const remote = byId.get(t.id);
    if (!remote) return t;
    return {
      ...t,
      balance: remote.balance ?? t.balance,
      lockedBalance: remote.lockedBalance ?? t.lockedBalance,
    };
  });
  // Include any server-only balances so nothing is silently dropped
  for (const remote of serverTokens) {
    if (!merged.some((t) => t.id === remote.id)) merged.push(remote);
  }
  return merged.map((t) => (t.id === 'dcoin' ? { ...t, priceUsd: 0, change24h: 0 } : t));
}

function applyServerState(state: ServerState, isAdmin: boolean) {
  const localNotifications = StorageService.getNotifications();
  const tokens = mergeTokens(StorageService.getTokens(), state.tokens);
  const localWallets = StorageService.getWallets();
  // Non-custodial: server rows never carry seed phrases/private keys. Merge
  // local secrets back into the server wallet list by id (or address+network).
  const wallets: UserWallet[] =
    state.wallets.length > 0
      ? state.wallets.map((wallet) => {
          const local =
            localWallets.find((w) => w.id === wallet.id) ||
            localWallets.find(
              (w) => w.address === wallet.address && w.network === wallet.network
            );
          if (!local) return wallet;
          // Only carry a local seed over when it provably controls the same
          // address. This prevents a freshly generated vault (empty cache) or a
          // different account on a shared browser from overwriting the real key.
          const addrMatches =
            !wallet.address ||
            !local.address ||
            wallet.address.toLowerCase() === local.address.toLowerCase();
          return {
            ...wallet,
            mnemonicPhrase:
              wallet.mnemonicPhrase || (addrMatches ? local.mnemonicPhrase : undefined),
            privateKey: wallet.privateKey || (addrMatches ? local.privateKey : undefined),
            // The PIN hash/salt are part of the wallet row, but a hydration race
            // (or an older row written before password_kind existed) must never
            // erase a PIN that is already stored on this device. Without this
            // merge the app asked users to create a PIN they already had.
            passwordHash:
              wallet.passwordHash || (addrMatches ? local.passwordHash : undefined),
            passwordSalt:
              wallet.passwordSalt || (addrMatches ? local.passwordSalt : undefined),
            passwordSetAt:
              wallet.passwordSetAt || (addrMatches ? local.passwordSetAt : undefined),
            passwordKind:
              wallet.passwordKind || (addrMatches ? local.passwordKind : undefined),
          };
        })
      : localWallets;

  const app = state.merchantApplication;
  if (app) {
    const profile = state.profile;
    if (app.status === 'approved') {
      profile.isMerchant = true;
      profile.merchantStatus = 'approved';
      profile.merchantSecurityPledge = app.securityPledgeUsdt;
      profile.merchantApplicationId = app.id;
      profile.merchantBusinessName = app.businessName;
    } else {
      profile.isMerchant = false;
      profile.merchantStatus = app.status;
      profile.merchantApplicationId = app.id;
      profile.merchantBusinessName = app.businessName;
    }
  }

  ServerSync.setHydrating(true);
  try {
    StorageService.saveUser(state.profile);
    if (app) {
      const existing = StorageService.getMerchantApplications();
      const remaining = existing.filter((a) => a.id !== app.id);
      StorageService.saveMerchantApplications([app, ...remaining]);
    }
    StorageService.saveWallets(wallets);
    StorageService.saveTokens(tokens);
    StorageService.saveMiningSession(state.miningSession);
    if (state.p2pBalances) {
      StorageService.setP2PBalances(state.p2pBalances, state.profile.id);
    }
    if (state.transactions.length > 0) {
      StorageService.saveTransactions(state.transactions);
    }
    StorageService.saveNotifications(
      mergeNotifications(state.notifications, localNotifications, state.profile.id, isAdmin)
    );
  } finally {
    ServerSync.setHydrating(false);
  }
  ServerSync.markHydrated(state.profile.id);
}

async function loadServerState(
  userId: string,
  isAdmin: boolean,
  attempts = 4
): Promise<ServerState | null> {
  for (let i = 0; i < attempts; i += 1) {
    const state = await ServerSync.fetchServerState(userId, isAdmin);
    if (state) return state;
    // The auth trigger may need a moment on brand new accounts.
    await new Promise((resolve) => setTimeout(resolve, 350 * (i + 1)));
  }
  return null;
}

export interface SessionResult {
  success: boolean;
  user?: UserProfile;
  isAdmin?: boolean;
  error?: string;
  needsEmailConfirmation?: boolean;
}

export const UserSession = {
  /**
   * Restore an existing Supabase session on app boot. Falls back to the cached
   * local session when Supabase is not configured or unreachable.
   */
  async restore(): Promise<UserProfile | null> {
    const cached = StorageService.getUser();

    if (!supabase) {
      if (cached) ServerSync.setAuthUserId(cached.id);
      return cached;
    }

    try {
      const { data } = await supabase.auth.getSession();
      const authUser = data.session?.user;
      if (!authUser) {
        // No server session: drop any stale cached user.
        if (cached) StorageService.saveUser(null);
        ServerSync.setAuthUserId(null);
        return null;
      }

      ServerSync.setAuthUserId(authUser.id);
      const state = await loadServerState(authUser.id, false);
      if (!state) return cached;

      const isAdmin = state.profile.role === 'admin';
      applyServerState(state, isAdmin);
      return state.profile;
    } catch {
      if (cached) ServerSync.setAuthUserId(cached.id);
      return cached;
    }
  },

  /**
   * Create a new account in Supabase Auth. The database trigger provisions the
   * profile, native wallet, mining session, fixed 10 DC bonus and notifications.
   */
  async signUp(payload: {
    username: string;
    email: string;
    password: string;
    referralCode: string;
  }): Promise<SessionResult> {
    if (!AuthService.enabled()) {
      const result = StorageService.registerUser(payload);
      return { success: result.success, user: result.user, isAdmin: false, error: result.error };
    }

    // Validate the referral code against the server before creating the account.
    if (StorageService.isReservedReferralCode(payload.referralCode)) {
      return {
        success: false,
        error: 'That sample referral code cannot be used. Ask your inviter for their real code.',
      };
    }
    const remote = await ServerSync.validateReferralRemote(payload.referralCode);
    const local = StorageService.validateReferralCode(payload.referralCode);
    if (!remote.valid && !local.valid) {
      return {
        success: false,
        error: `Referral code "${payload.referralCode}" is invalid. Please ask your inviter for their exact code.`,
      };
    }

    const auth = await AuthService.signUp(payload.email, payload.password, {
      username: payload.username,
      referredBy: StorageService.normalizeReferralCode(payload.referralCode),
    });

    if (!auth.success || !auth.userId) {
      return { success: false, error: auth.error || 'Registration failed.' };
    }

    if (auth.needsEmailConfirmation) {
      return {
        success: false,
        needsEmailConfirmation: true,
        error: auth.error || 'Please confirm your email, then sign in.',
      };
    }

    ServerSync.setAuthUserId(auth.userId);
    const state = await loadServerState(auth.userId, false);
    if (!state) {
      return {
        success: false,
        error: 'Account created but profile is still provisioning. Please sign in again in a moment.',
      };
    }

    applyServerState(state, false);
    void ServerSync.pushActivity(state.profile.id, {
      actionType: 'signup',
      title: `Account created · ${state.profile.username}`,
      metadata: {
        email: state.profile.email,
        referralCode: state.profile.referralCode,
        referredBy: state.profile.referredBy || null,
        signupBonusDc: 10,
        source: 'supabase_auth',
      },
    });
    if (state.profile.referredBy) {
      void ServerSync.pushActivity(state.profile.id, {
        actionType: 'referral',
        title: `Referred by ${state.profile.referredBy}`,
        metadata: { referredBy: state.profile.referredBy },
      });
    }
    broadcastSession('USER_LOGGED_IN', state.profile);
    return { success: true, user: state.profile, isAdmin: state.profile.role === 'admin' };
  },

  /** Sign in with email or username. */
  async signIn(identifier: string, password: string): Promise<SessionResult> {
    if (!AuthService.enabled()) {
      const result = StorageService.loginUser(identifier, password);
      return { success: result.success, user: result.user, isAdmin: false, error: result.error };
    }

    const email = await AuthService.resolveEmail(identifier);
    if (!email) {
      return { success: false, error: 'No account found with this username or email.' };
    }

    const auth = await AuthService.signIn(email, password);
    if (!auth.success || !auth.userId) {
      return { success: false, error: auth.error || 'Incorrect password. Please try again.' };
    }

    ServerSync.setAuthUserId(auth.userId);
    const state = await loadServerState(auth.userId, false);
    if (!state) {
      await AuthService.signOut();
      ServerSync.setAuthUserId(null);
      return { success: false, error: 'Unable to load your account. Please try again.' };
    }

    const isAdmin = state.profile.role === 'admin';
    applyServerState(state, isAdmin);
    void ServerSync.pushActivity(state.profile.id, {
      actionType: 'login',
      title: `User login · ${state.profile.username}`,
      metadata: { email: state.profile.email, role: state.profile.role },
    });
    broadcastSession('USER_LOGGED_IN', state.profile);
    return { success: true, user: state.profile, isAdmin };
  },

  /** Admin portal login: requires the account role to be admin. */
  async signInAdmin(identifier: string, password: string): Promise<SessionResult> {
    if (!AuthService.enabled()) {
      const result = StorageService.loginUser(identifier, password);
      if (!result.success || !result.user) {
        return { success: false, error: 'Admin account not found or invalid master password.' };
      }
      if (result.user.role !== 'admin') {
        return {
          success: false,
          error: 'Access denied. This account does not possess administrator credentials.',
        };
      }
      return { success: true, user: result.user, isAdmin: true };
    }

    const email = await AuthService.resolveEmail(identifier);
    if (!email) {
      return { success: false, error: 'Admin account not found or invalid master password.' };
    }

    const auth = await AuthService.signIn(email, password);
    if (!auth.success || !auth.userId) {
      return { success: false, error: 'Admin account not found or invalid master password.' };
    }

    ServerSync.setAuthUserId(auth.userId);
    const state = await loadServerState(auth.userId, true);
    if (!state || state.profile.role !== 'admin') {
      await AuthService.signOut();
      ServerSync.setAuthUserId(null);
      return {
        success: false,
        error: 'Access denied. This account does not possess administrator credentials.',
      };
    }

    applyServerState(state, true);
    void ServerSync.pushActivity(state.profile.id, {
      actionType: 'login',
      title: `Admin login · ${state.profile.username}`,
      metadata: { email: state.profile.email, role: state.profile.role, adminPortal: true },
    });
    broadcastSession('USER_LOGGED_IN', state.profile);
    return { success: true, user: state.profile, isAdmin: true };
  },

  /** Re-pull balances, transactions, mining and notifications from the server. */
  async hydrateFromServer(userId?: string): Promise<UserProfile | null> {
    const id = userId || ServerSync.getAuthUserId();
    if (!id || !supabase) return StorageService.getUser();

    const isAdmin = StorageService.getUser()?.role === 'admin';
    const state = await loadServerState(id, isAdmin, 2);
    if (!state) return StorageService.getUser();

    applyServerState(state, isAdmin);
    return state.profile;
  },

  /** Refresh just the notification center (used for polling / bell badge). */
  async refreshNotifications(): Promise<AppNotification[] | null> {
    const id = ServerSync.getAuthUserId();
    if (!id || !supabase) return null;

    const isAdmin = StorageService.getUser()?.role === 'admin';
    const remote = await ServerSync.fetchNotifications(id, isAdmin);
    if (!remote) return null;

    const merged = mergeNotifications(
      remote,
      StorageService.getNotifications(),
      id,
      isAdmin
    );

    ServerSync.setHydrating(true);
    try {
      StorageService.saveNotifications(merged);
    } finally {
      ServerSync.setHydrating(false);
    }
    return merged;
  },

  /** Verify the current password and update it in Supabase Auth. */
  async changePassword(
    currentPassword: string,
    newPassword: string
  ): Promise<{ success: boolean; error?: string }> {
    const user = StorageService.getUser();
    if (!user) return { success: false, error: 'You are not signed in.' };

    if (!AuthService.enabled()) {
      if (user.password && user.password !== currentPassword) {
        return { success: false, error: 'Current password is incorrect.' };
      }
      const updated = { ...user, password: newPassword };
      StorageService.saveUser(updated);
      return { success: true };
    }

    const verified = await AuthService.verifyPassword(user.email, currentPassword);
    if (!verified) {
      return { success: false, error: 'Current password is incorrect.' };
    }

    const updated = await AuthService.updatePassword(newPassword);
    if (!updated) {
      return { success: false, error: 'Could not update your password. Please try again.' };
    }
    return { success: true };
  },

  /** Permanently delete the signed-in account (server + local cascade). */
  async deleteAccount(): Promise<{ success: boolean; error?: string }> {
    const user = StorageService.getUser();
    if (!user) return { success: false, error: 'You are not signed in.' };
    if (user.role === 'admin') {
      return { success: false, error: 'The root administrator account cannot be deleted.' };
    }

    if (supabase) {
      const deleted = await ServerSync.deleteServerAccount();
      if (!deleted) {
        return { success: false, error: 'Account deletion failed. Please try again.' };
      }
    }

    StorageService.purgeUserData(user.id);
    await AuthService.signOut();
    ServerSync.setAuthUserId(null);
    broadcastSession('USER_LOGGED_OUT');
    return { success: true };
  },

  async logout(): Promise<void> {
    const user = StorageService.getUser();
    if (user) {
      void ServerSync.pushActivity(user.id, {
        actionType: 'logout',
        title: `User logout · ${user.username}`,
        metadata: { email: user.email },
      });
    }
    await AuthService.signOut();
    ServerSync.setAuthUserId(null);
    StorageService.logoutUser();
  },

  /** Resend the account activation email for an unverified address. */
  async resendConfirmation(email: string): Promise<{ success: boolean; error?: string }> {
    return AuthService.resendConfirmation(email);
  },

  /** Send a password reset email through Supabase Auth. */
  async requestPasswordReset(email: string): Promise<{ success: boolean; error?: string }> {
    return AuthService.requestPasswordReset(email);
  },

  /** Used by the admin console to delete another user. */
  async deleteUserAsAdmin(userId: string): Promise<boolean> {
    if (supabase) {
      const ok = await ServerSync.deleteServerUser(userId);
      if (!ok) return false;
    }
    return StorageService.purgeUserData(userId);
  },

  clearAuthStorage() {
    try {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    } catch {}
  },
};
