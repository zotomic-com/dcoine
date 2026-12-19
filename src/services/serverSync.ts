import { supabase } from './supabaseClient';
import {
  AppNotification,
  MerchantApplication,
  MerchantApplicationStatus,
  MiningSession,
  P2POrder,
  P2PTrade,
  Referee,
  ReferralTeamMember,
  ReferralUplineMember,
  TokenItem,
  TransactionRecord,
  UserActivityLog,
  UserProfile,
  UserWallet,
  KycApplication,
  PlatformTokenStat,
} from '../types';

/**
 * ServerSync keeps the local ledger (used by the UI for instant updates) in
 * sync with Supabase. Supabase is the source of truth once a user is signed
 * in with Supabase Auth; localStorage is only a cache.
 */

let authUserId: string | null = null;
let hydratedUserId: string | null = null;
let hydrating = false;
// Notification ids that exist in the database for the current session. Only
// these can have per-user state rows written (FK-safe); offline local-only
// notifications stay local until the next server fetch.
const knownNotificationIds = new Set<string>();
const persistedDeletedIds = new Set<string>();
let notificationPushQueue: Promise<void> = Promise.resolve();
// Server state last observed for each notification, so hydration/polling saves
// only write rows whose read/marked/deleted state actually changed.
const syncedNotificationStates = new Map<
  string,
  { isRead: boolean; isMarked: boolean; isDeleted: boolean }
>();
// Latest local state for notifications until its server write is confirmed by
// a later fetch. Polls apply this on top of server rows so a refresh racing an
// action never snaps a read/cleared notification back to its stale server state.
const pendingNotificationStates = new Map<
  string,
  { isRead: boolean; isMarked: boolean; isDeleted: boolean }
>();

const toIso = (ms: number | null | undefined): string | null =>
  ms ? new Date(ms).toISOString() : null;

const fromIso = (iso: string | null | undefined): number | null =>
  iso ? new Date(iso).getTime() : null;

const num = (v: unknown, fallback = 0): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

interface ProfileRow {
  id: string;
  username: string;
  email: string;
  referral_code: string;
  referred_by: string | null;
  role: string;
  two_factor_enabled: boolean;
  two_factor_secret: string | null;
  is_merchant: boolean;
  merchant_security_pledge: number;
  kyc_status: string;
  account_status: string;
  avatar_url: string | null;
  country: string | null;
  preferred_currency: string | null;
  locked_mined_balance: number;
  created_at: string;
  membership_badge?: string | null;
  membership_started_at?: string | null;
  membership_expires_at?: string | null;
}

interface WalletRow {
  id: string;
  user_id: string;
  name: string;
  address: string;
  mnemonic_phrase: string | null;
  private_key: string | null;
  network: string;
  is_external: boolean;
  is_native: boolean;
  locked_balance: number;
  provider: string;
  created_at: string;
  chain_addresses?: Record<string, string> | null;
  is_authorized?: boolean | null;
  password_hash?: string | null;
  password_salt?: string | null;
  password_set_at?: string | null;
  password_kind?: string | null;
}

interface MiningRow {
  user_id: string;
  is_active: boolean;
  start_time: string | null;
  end_time: string | null;
  base_rate_per_hour: number;
  referral_rate_per_active_ref: number;
  boost_multiplier: number;
  boost_clicks: number;
  last_boost_click_at?: string | null;
  current_session_mined: number;
  total_mined_lifetime: number;
  locked_mined_balance: number;
  last_claim_time: string | null;
  consecutive_days: number;
}

interface BalanceRow {
  token_id: string;
  balance: number;
  locked_balance: number;
}

interface TransactionRow {
  id: string;
  user_id: string;
  type: string;
  symbol: string;
  amount: number;
  fiat_value: number | null;
  network: string;
  hash: string;
  from_address: string | null;
  to_address: string | null;
  status: string;
  fee: number;
  metadata: Record<string, any> | null;
  created_at: string;
  direction?: string | null;
  counterparty_id?: string | null;
  counterparty_name?: string | null;
  counterparty_address?: string | null;
  block_number?: number | null;
  gas_fee?: number | null;
  fee_tier?: string | null;
  chain?: string | null;
  note?: string | null;
  pool_id?: string | null;
}

interface NotificationRow {
  id: string;
  user_id: string | null;
  recipient_role: 'all' | 'user' | 'admin';
  title: string;
  message: string;
  type: AppNotification['type'];
  link_tab: string | null;
  is_read: boolean;
  is_marked: boolean;
  created_at: string;
}

interface NotificationStateRow {
  user_id: string;
  notification_id: string;
  is_read: boolean;
  is_marked: boolean;
  is_deleted: boolean;
}

interface ReferralRow {
  id: string;
  referrer_id: string;
  referee_user_id: string | null;
  name: string;
  email: string;
  status: 'active' | 'idle';
  dcoin_earned_bonus: number;
  joined_at: string;
}

interface MerchantApplicationRow {
  id: string;
  user_id: string;
  username: string;
  email: string;
  business_name: string;
  country: string;
  contact_phone: string;
  telegram: string | null;
  payment_methods: string[] | null;
  monthly_volume_usd: number;
  security_pledge_usdt: number;
  experience: string;
  status: string;
  admin_notes: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  submitted_at: string;
}

interface P2POrderRow {
  id: string;
  user_id: string;
  type: 'buy' | 'sell';
  merchant_name: string | null;
  merchant_rating: number | null;
  completed_orders_count: number | null;
  crypto_symbol: string;
  fiat_currency: string;
  price: number;
  min_limit: number;
  max_limit: number;
  available_amount: number;
  payment_methods: string[] | null;
  terms: string | null;
  status: string;
  avg_release_time_minutes: number | null;
  network: string | null;
  created_at: string;
}

interface P2PTradeRow {
  id: string;
  order_id: string;
  type: 'buy' | 'sell';
  buyer_id: string;
  buyer_name: string;
  seller_id: string;
  seller_name: string;
  crypto_symbol: string;
  crypto_amount: number;
  fiat_currency: string;
  fiat_amount: number;
  payment_method: string;
  status: string;
  escrow_locked_at: string | null;
  expires_at: string | null;
  escrow_tx_hash: string | null;
  network: string | null;
}

interface P2PTradeMessageRow {
  id: string;
  trade_id: string;
  sender: string;
  text: string;
  is_system: boolean;
  created_at: string;
}

export interface ServerState {
  profile: UserProfile;
  wallets: UserWallet[];
  tokens: TokenItem[];
  transactions: TransactionRecord[];
  miningSession: MiningSession;
  notifications: AppNotification[];
  merchantApplication?: MerchantApplication | null;
  p2pBalances?: Record<string, number>;
}

export const ServerSync = {
  setAuthUserId(id: string | null) {
    if (authUserId !== id) {
      knownNotificationIds.clear();
      persistedDeletedIds.clear();
      syncedNotificationStates.clear();
      pendingNotificationStates.clear();
    }
    authUserId = id;
  },

  getAuthUserId() {
    return authUserId;
  },

  setHydrating(value: boolean) {
    hydrating = value;
  },

  markHydrated(userId: string) {
    hydratedUserId = userId;
  },

  canSync(userId?: string) {
    if (!supabase || !authUserId) return false;
    if (hydrating) return false;
    return !userId || userId === authUserId;
  },

  async pushProfile(user: UserProfile): Promise<void> {
    if (!this.canSync(user.id)) return;
    try {
      await supabase!.from('profiles').upsert(
        {
          id: user.id,
          username: user.username,
          email: user.email,
          referral_code: user.referralCode,
          referred_by: user.referredBy || null,
          role: user.role === 'merchant' ? 'merchant' : user.role,
          two_factor_enabled: user.twoFactorEnabled,
          two_factor_secret: user.twoFactorSecret || null,
          is_merchant: user.isMerchant,
          merchant_security_pledge: user.merchantSecurityPledge || 0,
          kyc_status:
            user.kycStatus === 'pending' || user.kycStatus === 'verified'
              ? user.kycStatus
              : 'unverified',
          account_status: user.status === 'suspended' ? 'suspended' : 'active',
          avatar_url: user.avatarUrl || '',
          country: user.country || 'United States',
          preferred_currency: user.preferredCurrency || 'USD',
          locked_mined_balance: user.lockedMinedBalance ?? 0,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      );
    } catch {}
  },

  async pushWallets(userId: string, wallets: UserWallet[]): Promise<void> {
    if (!this.canSync(userId) || wallets.length === 0) return;
    try {
      await supabase!.from('wallets').upsert(
        wallets.map((w) => ({
          id: w.id,
          user_id: userId,
          name: w.name,
          address: w.address,
          // Non-custodial: seed phrases and private keys never leave this device.
          mnemonic_phrase: null,
          private_key: null,
          network: w.network,
          is_external: Boolean(w.isExternal),
          is_native: Boolean(w.isNative),
          locked_balance: w.lockedBalance ?? 0,
          provider: w.provider || 'internal',
          chain_addresses: w.chainAddresses || {},
          is_authorized: Boolean(w.isAuthorized),
          // Irreversible hash + salt, never the plaintext password.
          password_hash: w.passwordHash || null,
          password_salt: w.passwordSalt || null,
          password_set_at: w.passwordSetAt ? new Date(w.passwordSetAt).toISOString() : null,
          password_kind: w.passwordKind || null,
          created_at: toIso(w.createdAt) || new Date().toISOString(),
        })),
        { onConflict: 'id' }
      );

      // Reconcile deletions so removed wallets cannot be re-hydrated on refresh.
      // Only do this after server state has loaded for this user, so a cold
      // local cache can never wipe real server wallets.
      if (hydratedUserId === userId) {
        const keepIds = wallets.map((w) => w.id);
        await supabase!
          .from('wallets')
          .delete()
          .eq('user_id', userId)
          .not('id', 'in', `(${keepIds.join(',')})`);
      }
    } catch {}
  },

  /** Permanently remove a wallet row so it does not return after refresh. */
  async deleteWallet(userId: string, walletId: string): Promise<void> {
    if (!this.canSync(userId)) return;
    try {
      await supabase!.from('wallets').delete().eq('user_id', userId).eq('id', walletId);
    } catch {}
  },

  /**
   * Persist the salted 6-digit wallet PIN. A dedicated single-row RPC is used
   * because the bulk wallet upsert can be skipped while hydration is running,
   * which used to make the UI ask users to create a PIN they already had.
   */
  async saveWalletPin(
    walletId: string,
    passwordHash: string,
    passwordSalt: string
  ): Promise<boolean> {
    if (!supabase || !authUserId) return false;
    try {
      const { data, error } = await supabase.rpc('wallet_set_pin', {
        p_wallet_id: walletId,
        p_password_hash: passwordHash,
        p_password_salt: passwordSalt,
      });
      if (error) return false;
      return Boolean((data as { success?: boolean } | null)?.success);
    } catch {
      return false;
    }
  },

  /** The chain of users who invited the signed-in account (nearest first). */
  async fetchReferralUpline(): Promise<ReferralUplineMember[]> {
    if (!supabase) return [];
    try {
      const { data, error } = await supabase.rpc('get_referral_upline');
      if (error || !Array.isArray(data)) return [];
      return (data as ReferralUplineMember[]).filter(
        (member) => member && typeof member.username === 'string'
      );
    } catch {
      return [];
    }
  },

  /** My downline (referral team) with each member's live mining status. */
  async fetchReferralTeam(): Promise<ReferralTeamMember[]> {
    if (!supabase) return [];
    try {
      const { data, error } = await supabase.rpc('get_referral_team');
      if (error || !Array.isArray(data)) return [];
      return (data as ReferralTeamMember[]).filter(
        (member) => member && typeof member.email === 'string'
      );
    } catch {
      return [];
    }
  },

  /**
   * Ping every inactive miner in the caller's upline and downline. The SQL
   * function rate-limits each recipient to one network reminder per 24 hours.
   */
  async notifyNetworkInactiveMiners(
    message?: string
  ): Promise<{ success: boolean; count?: number; recipients?: string[]; reason?: string }> {
    if (!supabase) return { success: false, reason: 'offline' };
    try {
      const { data, error } = await supabase.rpc('notify_network_inactive_miners', {
        p_message: message || null,
      });
      if (error) return { success: false, reason: error.message };
      return (
        (data as { success: boolean; count?: number; recipients?: string[]; reason?: string }) || {
          success: false,
        }
      );
    } catch {
      return { success: false, reason: 'network' };
    }
  },

  /** Persist a change to the shared P2P settlement vault. */
  async adjustP2PVault(tokenId: string, delta: number): Promise<void> {
    if (!supabase || !authUserId || !tokenId || !delta) return;
    try {
      await supabase.rpc('p2p_vault_adjust', {
        p_token_id: tokenId,
        p_delta: delta,
      });
    } catch {}
  },

  /** Server-side deposit checkpoints, keyed as walletId:network:tokenKey. */
  async fetchChainCheckpoints(userId: string): Promise<Record<string, string> | null> {
    if (!this.canSync(userId)) return null;
    try {
      const { data, error } = await supabase!
        .from('chain_deposit_checkpoints')
        .select('wallet_id,network,token_key,raw_balance')
        .eq('user_id', userId);
      if (error || !data) return null;
      const out: Record<string, string> = {};
      for (const row of data as Array<{
        wallet_id: string;
        network: string;
        token_key: string;
        raw_balance: string;
      }>) {
        out[`${row.wallet_id}:${row.network}:${row.token_key}`] = String(row.raw_balance);
      }
      return out;
    } catch {
      return null;
    }
  },

  async pushChainCheckpoint(
    userId: string,
    walletId: string,
    network: string,
    tokenKey: string,
    raw: string
  ): Promise<void> {
    if (!this.canSync(userId)) return;
    try {
      await supabase!.from('chain_deposit_checkpoints').upsert(
        {
          user_id: userId,
          wallet_id: walletId,
          network,
          token_key: tokenKey,
          raw_balance: raw,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'wallet_id,network,token_key' }
      );
    } catch {}
  },

  async pushTransactions(userId: string, txs: TransactionRecord[]): Promise<void> {
    if (!this.canSync(userId) || txs.length === 0) return;
    try {
      const rows = txs.slice(0, 500).map((tx) => ({
        id: tx.id,
        user_id: userId,
        type: tx.type,
        symbol: tx.symbol,
        amount: tx.amount,
        fiat_value: tx.fiatValue ?? null,
        network: tx.network || 'dcoine',
        hash: tx.hash,
        from_address: tx.from || null,
        to_address: tx.to || null,
        status: tx.status,
        fee: tx.fee ?? 0,
        metadata: {
          fromUserName: tx.fromUserName,
          fromUserEmail: tx.fromUserEmail,
          toUserName: tx.toUserName,
          toUserEmail: tx.toUserEmail,
          blockNumber: tx.blockNumber,
          gasUsed: tx.gasUsed,
          chain: tx.chain || tx.network,
          memo: tx.memo || null,
          note: tx.note || null,
        },
        created_at: toIso(tx.timestamp) || new Date().toISOString(),
      }));
      await supabase!.from('transactions').upsert(rows, {
        onConflict: 'id',
        // The browser ledger is append-only: existing rows are never rewritten.
        ignoreDuplicates: true,
      });
    } catch {}
  },

  /** Persist a DEX swap row so every swap appears in the platform ledger. */
  async pushSwapTrade(
    userId: string,
    trade: {
      id: string;
      fromToken: string;
      toToken: string;
      fromAmount: number;
      toAmount: number;
      executionRate: number;
      slippagePercent: number;
      protocolFeeUsd: number;
      txHash: string;
      network: string;
      status?: 'completed' | 'pending' | 'failed';
      createdAt?: number;
    }
  ): Promise<void> {
    if (!this.canSync(userId)) return;
    try {
      await supabase!.from('swap_trades').upsert(
        {
          id: trade.id,
          user_id: userId,
          from_token: trade.fromToken,
          to_token: trade.toToken,
          from_amount: trade.fromAmount,
          to_amount: trade.toAmount,
          execution_rate: trade.executionRate,
          slippage_percent: trade.slippagePercent,
          protocol_fee_usd: trade.protocolFeeUsd,
          tx_hash: trade.txHash,
          network: trade.network,
          status: trade.status || 'completed',
          created_at: toIso(trade.createdAt) || new Date().toISOString(),
        },
        { onConflict: 'id', ignoreDuplicates: true }
      );
    } catch {}
  },

  /** Append an immutable product-activity record (signup, login, deposit, ...). */
  async pushActivity(
    userId: string,
    activity: Pick<UserActivityLog, 'actionType' | 'title' | 'metadata'>
  ): Promise<void> {
    if (!this.canSync(userId)) return;
    try {
      await supabase!.from('user_activity_logs').insert({
        id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        user_id: userId,
        action_type: activity.actionType,
        title: activity.title,
        metadata: activity.metadata || {},
        created_at: new Date().toISOString(),
      });
    } catch {}
  },

  /** Mirror a P2P advertisement to the server so all visitors see the same book. */
  async pushP2POrder(userId: string, order: P2POrder): Promise<void> {
    if (!this.canSync(userId)) return;
    try {
      await supabase!.from('p2p_orders').upsert(
        {
          id: order.id,
          user_id: order.userId || userId,
          type: order.type,
          merchant_name: order.merchantName,
          merchant_rating: order.merchantRating,
          completed_orders_count: order.completedOrdersCount,
          crypto_symbol: order.cryptoSymbol,
          fiat_currency: order.fiatCurrency,
          price: order.price,
          min_limit: order.minLimit,
          max_limit: order.maxLimit,
          available_amount: order.availableAmount,
          payment_methods: order.paymentMethods,
          terms: order.terms || null,
          status: order.status === 'paused' ? 'paused' : order.status,
          avg_release_time_minutes: order.avgReleaseTimeMinutes,
          network: order.network || null,
          created_at: toIso(order.createdAt) || new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      );
    } catch {}
  },

  /** Mirror a P2P escrow trade to the server. */
  async pushP2PTrade(userId: string, trade: P2PTrade): Promise<void> {
    if (!this.canSync(userId)) return;
    try {
      await supabase!.from('p2p_trades').upsert(
        {
          id: trade.id,
          order_id: trade.orderId,
          type: trade.type,
          buyer_id: trade.buyerId,
          buyer_name: trade.buyerName,
          seller_id: trade.sellerId,
          seller_name: trade.sellerName,
          crypto_symbol: trade.cryptoSymbol,
          crypto_amount: trade.cryptoAmount,
          fiat_currency: trade.fiatCurrency,
          fiat_amount: trade.fiatAmount,
          payment_method: trade.paymentMethod,
          status: trade.status,
          escrow_locked_at: toIso(trade.escrowLockedAt),
          expires_at: toIso(trade.expiresAt),
          escrow_tx_hash: trade.escrowTxHash || null,
          network: trade.network || null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      );
      const messages = (trade.messages || []).map((m) => ({
        id: m.id,
        trade_id: trade.id,
        sender: m.sender,
        text: m.text,
        is_system: Boolean(m.isSystem),
        created_at: toIso(m.timestamp) || new Date().toISOString(),
      }));
      if (messages.length > 0) {
        await supabase!.from('p2p_trade_messages').upsert(messages, { onConflict: 'id' });
      }
    } catch {}
  },

  /** Public P2P ad book, shared by every visitor (not just this browser). */
  async fetchP2POrders(): Promise<P2POrder[]> {
    if (!supabase) return [];
    try {
      const { data, error } = await supabase
        .from('p2p_orders')
        .select('*')
        .eq('status', 'active')
        .order('created_at', { ascending: false })
        .limit(200);
      if (error || !data) return [];
      return (data as P2POrderRow[])
        .filter((row) => row.crypto_symbol?.toUpperCase() !== 'DCOIN')
        .map((row) => ({
          id: row.id,
          userId: row.user_id,
          type: row.type,
          merchantName: row.merchant_name || 'Dcoine Merchant',
          merchantRating: num(row.merchant_rating),
          completedOrdersCount: num(row.completed_orders_count),
          cryptoSymbol: row.crypto_symbol,
          fiatCurrency: row.fiat_currency,
          price: num(row.price),
          minLimit: num(row.min_limit),
          maxLimit: num(row.max_limit),
          availableAmount: num(row.available_amount),
          paymentMethods: row.payment_methods || [],
          terms: row.terms || '',
          status: 'active',
          avgReleaseTimeMinutes: num(row.avg_release_time_minutes, 15),
          createdAt: fromIso(row.created_at) || Date.now(),
          network: (row.network || undefined) as P2POrder['network'],
        }));
    } catch {
      return [];
    }
  },

  /** Trades the signed-in account participates in, from any device. */
  async fetchP2PTrades(userId: string): Promise<P2PTrade[]> {
    if (!this.canSync(userId)) return [];
    try {
      const { data, error } = await supabase!
        .from('p2p_trades')
        .select('*')
        .or(`buyer_id.eq.${userId},seller_id.eq.${userId}`)
        .order('escrow_locked_at', { ascending: false })
        .limit(100);
      if (error || !data) return [];
      const rows = data as P2PTradeRow[];
      const ids = rows.map((row) => row.id);
      const messagesByTrade = new Map<string, P2PTrade['messages']>();
      if (ids.length > 0) {
        const { data: messageRows } = await supabase!
          .from('p2p_trade_messages')
          .select('*')
          .in('trade_id', ids)
          .order('created_at', { ascending: true });
        for (const message of (messageRows || []) as P2PTradeMessageRow[]) {
          const list = messagesByTrade.get(message.trade_id) || [];
          list.push({
            id: message.id,
            sender: message.sender,
            text: message.text,
            timestamp: fromIso(message.created_at) || Date.now(),
            isSystem: Boolean(message.is_system),
          });
          messagesByTrade.set(message.trade_id, list);
        }
      }
      return rows
        .filter((row) => row.crypto_symbol?.toUpperCase() !== 'DCOIN')
        .map((row) => ({
          id: row.id,
          orderId: row.order_id,
          type: row.type,
          buyerId: row.buyer_id,
          buyerName: row.buyer_name,
          sellerId: row.seller_id,
          sellerName: row.seller_name,
          cryptoSymbol: row.crypto_symbol,
          cryptoAmount: num(row.crypto_amount),
          fiatCurrency: row.fiat_currency,
          fiatAmount: num(row.fiat_amount),
          paymentMethod: row.payment_method,
          status: row.status as P2PTrade['status'],
          escrowLockedAt: fromIso(row.escrow_locked_at) || 0,
          expiresAt: fromIso(row.expires_at) || 0,
          escrowTxHash: row.escrow_tx_hash || '',
          network: (row.network || undefined) as P2PTrade['network'],
          messages: messagesByTrade.get(row.id) || [],
        }));
    } catch {
      return [];
    }
  },

  /** Persist a merchant application so admins can review it from any device. */
  async pushMerchantApplication(userId: string, app: MerchantApplication): Promise<void> {
    if (!this.canSync(userId)) return;
    try {
      await supabase!.from('merchant_applications').upsert(
        {
          id: app.id,
          user_id: app.userId || userId,
          username: app.username,
          email: app.email,
          business_name: app.businessName,
          country: app.country,
          contact_phone: app.contactPhone,
          telegram: app.telegram || null,
          payment_methods: app.paymentMethods,
          monthly_volume_usd: app.monthlyVolumeUsd,
          security_pledge_usdt: app.securityPledgeUsdt,
          experience: app.experience,
          status: app.status,
          admin_notes: app.adminNotes || null,
          reviewed_by: app.reviewedBy || null,
          reviewed_at: toIso(app.reviewedAt),
          submitted_at: toIso(app.submittedAt) || new Date().toISOString(),
        },
        { onConflict: 'id' }
      );
    } catch {}
  },

  /** Admins see every application; users see only their own (RLS enforced). */
  async fetchMerchantApplications(): Promise<MerchantApplication[] | null> {
    if (!supabase) return null;
    try {
      const { data, error } = await supabase
        .from('merchant_applications')
        .select('*')
        .order('submitted_at', { ascending: false })
        .limit(500);
      if (error || !data) return null;
      return (data as MerchantApplicationRow[]).map(rowToMerchantApplication);
    } catch {
      return null;
    }
  },

  /** Approve or reject an application and sync the applicant's merchant flag. */
  async reviewMerchantApplication(
    app: MerchantApplication,
    status: MerchantApplicationStatus,
    adminNotes: string,
    reviewedBy: string
  ): Promise<boolean> {
    if (!supabase) return false;
    try {
      const reviewedAt = new Date().toISOString();
      const { error } = await supabase
        .from('merchant_applications')
        .update({
          status,
          admin_notes: adminNotes || null,
          reviewed_by: reviewedBy,
          reviewed_at: reviewedAt,
        })
        .eq('id', app.id);
      if (error) return false;

      await supabase
        .from('profiles')
        .update({
          is_merchant: status === 'approved',
          merchant_security_pledge: status === 'approved' ? app.securityPledgeUsdt : 0,
          role: status === 'approved' ? 'merchant' : 'user',
          updated_at: reviewedAt,
        })
        .eq('id', app.userId);
      return true;
    } catch {
      return false;
    }
  },

  async pushMiningSession(userId: string, session: MiningSession): Promise<void> {
    if (!this.canSync(userId)) return;
    try {
      await supabase!.from('mining_sessions').upsert(
        {
          user_id: userId,
          is_active: session.isActive,
          start_time: toIso(session.startTime),
          end_time: toIso(session.endTime),
          base_rate_per_hour: session.baseRatePerHour,
          referral_rate_per_active_ref: session.referralRatePerActiveRef ?? 0.004167,
          boost_multiplier: session.boostMultiplier,
          boost_clicks: session.boostClicks ?? 0,
          last_boost_click_at: toIso(session.lastBoostClickAt ?? null),
          current_session_mined: session.currentSessionMined,
          total_mined_lifetime: session.totalMinedLifetime,
          locked_mined_balance: session.lockedMinedBalance ?? 0,
          last_claim_time: toIso(session.lastClaimTime),
          consecutive_days: session.consecutiveDays,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      );
    } catch {}
  },

  async pushNotifications(
    userId: string,
    notifications: AppNotification[],
    removedIds: string[] = []
  ): Promise<void> {
    if (!this.canSync(userId)) return;

    // Per-user state rows are keyed by notification id. Only ids observed from
    // the server can be written (foreign key + offline local-only notices).
    const rows = new Map<string, NotificationStateRow>();
    for (const n of notifications) {
      if (!knownNotificationIds.has(n.id)) continue;
      const isRead = Boolean(n.isRead);
      const isMarked = Boolean(n.isMarked);
      const synced = syncedNotificationStates.get(n.id);
      if (
        synced &&
        !synced.isDeleted &&
        synced.isRead === isRead &&
        synced.isMarked === isMarked
      ) {
        continue;
      }
      rows.set(n.id, {
        user_id: userId,
        notification_id: n.id,
        is_read: isRead,
        is_marked: isMarked,
        is_deleted: false,
      });
    }
    const deletedNow = new Set<string>();
    for (const id of removedIds) {
      if (!knownNotificationIds.has(id) || rows.has(id)) continue;
      if (persistedDeletedIds.has(id)) continue;
      if (syncedNotificationStates.get(id)?.isDeleted) {
        persistedDeletedIds.add(id);
        continue;
      }
      deletedNow.add(id);
      rows.set(id, {
        user_id: userId,
        notification_id: id,
        is_read: true,
        is_marked: false,
        is_deleted: true,
      });
    }
    if (rows.size === 0) return;

    rows.forEach((row, id) => {
      pendingNotificationStates.set(id, {
        isRead: row.is_read,
        isMarked: row.is_marked,
        isDeleted: row.is_deleted,
      });
    });
    const payload = Array.from(rows.values()).map((row) => ({
      ...row,
      updated_at: new Date().toISOString(),
    }));
    // Serialize writes so rapid mark/read/delete actions land in order.
    notificationPushQueue = notificationPushQueue
      .catch(() => {})
      .then(async () => {
        if (!this.canSync(userId)) return;
        const { error } = await supabase!.from('notification_states').upsert(payload, {
          onConflict: 'user_id,notification_id',
        });
        if (!error) {
          deletedNow.forEach((id) => persistedDeletedIds.add(id));
        }
      })
      .catch(() => {});
    await notificationPushQueue;
  },

  async fetchServerState(userId: string, isAdmin = false): Promise<ServerState | null> {
    if (!supabase) return null;
    // Keep the stored is_active flags honest for anything that reads them
    // directly (admin reminders, exports). Expiry is already enforced when the
    // app derives "mining now", so this is fire-and-forget.
    void supabase.rpc('expire_stale_mining_sessions');
    try {
      const { data: profileRow, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle<ProfileRow>();
      if (error || !profileRow) return null;
      const viewerIsAdmin = isAdmin || profileRow.role === 'admin';

      const [walletRes, miningRes, balanceRes, txRes, referralRes, notifRes, notifStateRes, merchantRes, secretRes, p2pRes, teamRes] =
        await Promise.all([
          supabase.from('wallets').select('*').eq('user_id', userId),
          supabase
            .from('mining_sessions')
            .select('*')
            .eq('user_id', userId)
            .order('created_at', { ascending: false })
            .limit(1),
          supabase.from('user_balances').select('*').eq('user_id', userId),
          supabase
            .from('transactions')
            .select('*')
            .eq('user_id', userId)
            .order('created_at', { ascending: false })
            .limit(500),
          supabase.from('referrals').select('*').eq('referrer_id', userId),
          supabase
            .from('notifications')
            .select('*')
            .or(`user_id.eq.${userId},user_id.is.null`)
            .order('created_at', { ascending: false })
            .limit(200),
          supabase
            .from('notification_states')
            .select('user_id,notification_id,is_read,is_marked,is_deleted')
            .eq('user_id', userId),
          supabase
            .from('merchant_applications')
            .select('*')
            .eq('user_id', userId)
            .order('submitted_at', { ascending: false })
            .limit(1),
          supabase.rpc('wallet_secret_get_all'),
          supabase.from('p2p_balances').select('token_id,amount').eq('user_id', userId),
          supabase.rpc('get_referral_team'),
        ]);

      // Live mining status + per-sender notified state per downline account
      // (from mining_sessions / mining_pings), so an idle referee is never
      // shown as "Mining Now" and a nudged member keeps a green bell.
      const teamInfo = new Map<
        string,
        { id: string; mining: boolean; notified: boolean; notifiedAt: number | null }
      >();
      for (const member of ((teamRes?.data || []) as ReferralTeamMember[])) {
        if (member && typeof member.email === 'string') {
          teamInfo.set(member.email.toLowerCase(), {
            id: String(member.id || ''),
            mining: Boolean(member.mining),
            notified: Boolean(member.notified),
            notifiedAt: fromIso(member.notifiedAt) ?? null,
          });
        }
      }

      const referees: Referee[] = ((referralRes.data || []) as ReferralRow[])
        .filter((r) => {
          const email = (r.email || '').toLowerCase();
          const name = (r.name || '').toLowerCase();
          return (
            !/@(example\.(com|org|net)|test\.(com|org|net))$/.test(email) &&
            !/^(e2e|usrmx|adsmx|prodmx|expmx|triggertest)/.test(name)
          );
        })
        .map((r) => {
          const info = teamInfo.get((r.email || '').toLowerCase());
          const mining = info?.mining ?? false;
          return {
            id: r.id,
            memberId: info?.id || undefined,
            name: r.name,
            email: r.email,
            joinedAt: fromIso(r.joined_at) || Date.now(),
            status: mining ? 'active' : 'idle',
            dcoinEarnedBonus: num(r.dcoin_earned_bonus),
            notified: Boolean(info?.notified),
            notifiedAt: info?.notifiedAt ?? null,
          } as Referee;
        });

      const notifications: AppNotification[] = mapVisibleNotifications(
        (notifRes.data || []) as NotificationRow[],
        (notifStateRes?.data || []) as NotificationStateRow[],
        userId,
        viewerIsAdmin
      );

      const balances = new Map<string, BalanceRow>(
        ((balanceRes.data || []) as BalanceRow[]).map((b) => [b.token_id, b])
      );

      const secrets = (secretRes?.data || {}) as Record<
        string,
        { mnemonic?: string; privateKey?: string }
      >;

      return {
        profile: rowToProfile(profileRow, referees),
        wallets: ((walletRes.data || []) as WalletRow[]).map((row) => {
          const wallet = rowToWallet(row);
          const secret = secrets[row.id];
          return secret
            ? {
                ...wallet,
                mnemonicPhrase: secret.mnemonic || undefined,
                privateKey: secret.privateKey || undefined,
              }
            : wallet;
        }),
        tokens: Array.from(balances.values()).map((b) => ({
          id: b.token_id,
          balance: num(b.balance),
          lockedBalance: num(b.locked_balance),
        })) as TokenItem[],
        transactions: ((txRes.data || []) as TransactionRow[]).map(rowToTransaction),
        miningSession: rowToMining(((miningRes.data || []) as MiningRow[])[0]),
        notifications,
        merchantApplication:
          ((merchantRes.data || []) as MerchantApplicationRow[]).map(rowToMerchantApplication)[0] || null,
        p2pBalances: Object.fromEntries(
          ((p2pRes?.data || []) as Array<{ token_id: string; amount: unknown }>).map((row) => [
            row.token_id,
            num(row.amount),
          ])
        ),
      };
    } catch {
      return null;
    }
  },

  async fetchNotifications(
    userId: string,
    isAdmin = false
  ): Promise<AppNotification[] | null> {
    if (!supabase) return null;
    try {
      const [notifRes, stateRes] = await Promise.all([
        supabase
          .from('notifications')
          .select('*')
          .or(`user_id.eq.${userId},user_id.is.null`)
          .order('created_at', { ascending: false })
          .limit(200),
        supabase
          .from('notification_states')
          .select('user_id,notification_id,is_read,is_marked,is_deleted')
          .eq('user_id', userId),
      ]);
      const { data, error } = notifRes;
      if (error || !data) return null;
      return mapVisibleNotifications(
        data as NotificationRow[],
        (stateRes?.data || []) as NotificationStateRow[],
        userId,
        isAdmin
      );
    } catch {
      return null;
    }
  },

  async deleteServerAccount(): Promise<boolean> {
    if (!supabase) return false;
    try {
      const { error } = await supabase.rpc('delete_own_account');
      return !error;
    } catch {
      return false;
    }
  },

  async deleteServerUser(userId: string): Promise<boolean> {
    if (!supabase) return false;
    try {
      const { error } = await supabase.rpc('admin_delete_user', { p_user_id: userId });
      return !error;
    } catch {
      return false;
    }
  },

  async broadcast(
    title: string,
    message: string,
    role: 'all' | 'user' | 'admin',
    type: AppNotification['type'],
    linkTab?: string
  ): Promise<boolean> {
    if (!supabase) return false;
    try {
      const { error } = await supabase.rpc('broadcast_notification', {
        p_title: title,
        p_message: message,
        p_role: role,
        p_type: type,
        p_link_tab: linkTab || null,
      });
      return !error;
    } catch {
      return false;
    }
  },

  /**
   * Nudge one downline user (e.g. an idle referee). The SQL function verifies
   * that the caller is the referrer and rate-limits nudges to one per 20h.
   */
  async notifyReferral(
    referralId: string,
    title: string,
    message: string
  ): Promise<{
    success: boolean;
    reason?: string;
    recipient_id?: string;
    notified?: boolean;
    notified_at?: string;
  }> {
    if (!supabase) return { success: false, reason: 'offline' };
    try {
      const { data, error } = await supabase.rpc('notify_referral', {
        p_referral_id: referralId,
        p_title: title,
        p_message: message,
      });
      if (error) return { success: false, reason: error.message };
      return (
        (data as {
          success: boolean;
          reason?: string;
          recipient_id?: string;
          notified?: boolean;
          notified_at?: string;
        }) || { success: false }
      );
    } catch {
      return { success: false, reason: 'network' };
    }
  },

  /** Admin: push a mining reminder to every inactive miner. Returns count. */
  async adminNotifyInactiveMiners(
    title: string,
    message: string,
    idleDays = 1
  ): Promise<number | null> {
    if (!supabase) return null;
    try {
      const { data, error } = await supabase.rpc('admin_notify_inactive_miners', {
        p_title: title,
        p_message: message,
        p_idle_days: idleDays,
      });
      if (error) return null;
      const result = data as { success?: boolean; count?: number } | null;
      return result?.success ? Number(result.count || 0) : null;
    } catch {
      return null;
    }
  },

  /** Admin: push a notification to a single account. */
  async adminNotifyUser(
    userId: string,
    title: string,
    message: string,
    type: AppNotification['type'] = 'info',
    linkTab?: string
  ): Promise<boolean> {
    if (!supabase) return false;
    try {
      const { data, error } = await supabase.rpc('admin_notify_user', {
        p_user_id: userId,
        p_title: title,
        p_message: message,
        p_type: type,
        p_link_tab: linkTab || null,
      });
      if (error) return false;
      return Boolean((data as { success?: boolean } | null)?.success);
    } catch {
      return false;
    }
  },

  async validateReferralRemote(
    code: string
  ): Promise<{ valid: boolean; referrerName?: string }> {
    if (!supabase) return { valid: false };
    try {
      const { data, error } = await supabase.rpc('validate_referral_code', { p_code: code });
      if (error || !Array.isArray(data) || data.length === 0) return { valid: false };
      const row = data[0] as { valid: boolean; referrer_name: string };
      return { valid: Boolean(row.valid), referrerName: row.referrer_name };
    } catch {
      return { valid: false };
    }
  },

  // --------------------------------------------------------------------------
  // KYC VERIFICATION WORKFLOW
  // --------------------------------------------------------------------------

  async submitKycApplication(application: KycApplication): Promise<boolean> {
    if (!supabase || !authUserId) return false;
    try {
      const { error } = await supabase.from('kyc_verifications').insert({
        id: application.id,
        user_id: application.userId,
        full_name: application.fullName,
        document_type: application.documentType,
        document_number: application.documentNumber,
        country: application.country,
        front_image_url: application.frontImageUrl,
        selfie_image_url: application.selfieImageUrl,
        status: 'pending',
        submitted_at: new Date(application.submittedAt).toISOString(),
      });
      return !error;
    } catch {
      return false;
    }
  },

  async fetchKycApplications(): Promise<KycApplication[] | null> {
    if (!supabase) return null;
    try {
      const { data, error } = await supabase
        .from('kyc_verifications')
        .select('*')
        .order('submitted_at', { ascending: false })
        .limit(200);
      if (error || !Array.isArray(data)) return null;
      return data.map((row: any) => ({
        id: row.id,
        userId: row.user_id,
        userName: row.full_name || row.user_id,
        userEmail: row.user_email || row.email || '',
        fullName: row.full_name,
        country: row.country,
        documentType: row.document_type,
        documentNumber: row.document_number,
        frontImageUrl: row.front_image_url || '',
        selfieImageUrl: row.selfie_image_url || '',
        status:
          row.status === 'approved' || row.status === 'rejected' ? row.status : 'pending',
        submittedAt: fromIso(row.submitted_at) || Date.now(),
        reviewedAt: fromIso(row.reviewed_at) || undefined,
        reviewedBy: row.reviewed_by || undefined,
        rejectionReason: row.rejection_reason || undefined,
        adminNotes: row.admin_notes || undefined,
      }));
    } catch {
      return null;
    }
  },

  async reviewKycApplicationRemote(
    applicationId: string,
    status: 'approved' | 'rejected',
    reviewedBy: string,
    rejectionReason?: string,
    adminNotes?: string
  ): Promise<boolean> {
    if (!supabase) return false;
    try {
      // The RPC is security-definer and updates both the application and the
      // applicant's profile badge. It is the authoritative review path.
      const { error } = await supabase.rpc('admin_review_kyc', {
        p_application_id: applicationId,
        p_status: status,
        p_reviewer: reviewedBy,
        p_reason: status === 'rejected' ? rejectionReason || null : null,
        p_notes: adminNotes || null,
      });
      if (!error) return true;

      // Fallback for databases that predate the RPC.
      const { error: updateError } = await supabase
        .from('kyc_verifications')
        .update({
          status,
          reviewed_by: reviewedBy,
          reviewed_at: new Date().toISOString(),
          rejection_reason: status === 'rejected' ? rejectionReason || null : null,
          admin_notes: adminNotes || null,
        })
        .eq('id', applicationId);
      if (updateError) return false;

      await supabase
        .from('profiles')
        .update({ kyc_status: status === 'approved' ? 'verified' : 'unverified' })
        .eq('id', (await this.getKycApplicant(applicationId)) || '');
      return true;
    } catch {
      return false;
    }
  },

  async getKycApplicant(applicationId: string): Promise<string | null> {
    if (!supabase) return null;
    try {
      const { data, error } = await supabase
        .from('kyc_verifications')
        .select('user_id')
        .eq('id', applicationId)
        .maybeSingle();
      if (error || !data) return null;
      return (data as any).user_id || null;
    } catch {
      return null;
    }
  },

  /** Mark the signed-in user's own profile as pending after a KYC submission. */
  async setOwnKycStatus(status: 'pending' | 'unverified'): Promise<boolean> {
    if (!supabase || !authUserId) return false;
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ kyc_status: status })
        .eq('id', authUserId);
      return !error;
    } catch {
      return false;
    }
  },

  // --------------------------------------------------------------------------
  // PLATFORM LISTING STATS & TREASURY PROCEEDS
  // --------------------------------------------------------------------------

  async fetchPlatformTokenStats(): Promise<Record<string, PlatformTokenStat> | null> {
    if (!supabase) return null;
    try {
      const { data, error } = await supabase.from('platform_token_stats').select('*');
      if (error || !Array.isArray(data)) return null;
      const stats: Record<string, PlatformTokenStat> = {};
      for (const row of data as any[]) {
        stats[row.token_id] = {
          tokenId: row.token_id,
          soldUsd: num(row.sold_usd),
          boughtUsd: num(row.bought_usd),
          lastUpdated: fromIso(row.updated_at) || Date.now(),
        };
      }
      return stats;
    } catch {
      return null;
    }
  },

  async recordPlatformSwap(params: {
    tokenId: string;
    tokenSymbol: string;
    direction: 'user_buy' | 'user_sell';
    usdAmount: number;
    soldUsd: number;
    boughtUsd: number;
    receivedSymbol: string;
    receivedAmount: number;
    userId?: string;
    userEmail?: string;
    txHash: string;
  }): Promise<boolean> {
    if (!supabase) return false;
    let ok = false;
    try {
      const { error } = await supabase.rpc('record_platform_swap', {
        p_token_id: params.tokenId,
        p_sold_usd: params.soldUsd,
        p_bought_usd: params.boughtUsd,
      });
      ok = !error;

      // Platform receives the user's sold/payment asset into the treasury ledger.
      await supabase.rpc('record_platform_revenue', {
        p_id: `rev_platform_${params.txHash}`,
        p_source_type: 'swap_fees',
        p_reference_id: params.txHash,
        p_amount_usd: params.usdAmount,
        p_asset_symbol: params.receivedSymbol,
        p_asset_amount: params.receivedAmount,
      });
    } catch {
      return ok;
    }
    return ok;
  },

  /**
   * Alert the admin team (any signed-in user). broadcast_notification requires
   * an admin, so this goes through the notify_admins RPC instead.
   */
  async notifyAdmins(
    title: string,
    message: string,
    type: AppNotification['type'] = 'info',
    linkTab?: string
  ): Promise<boolean> {
    if (!supabase) return false;
    try {
      const { data, error } = await supabase.rpc('notify_admins', {
        p_title: title,
        p_message: message,
        p_type: type,
        p_link_tab: linkTab || null,
      });
      if (error) return false;
      return Boolean((data as { success?: boolean } | null)?.success);
    } catch {
      return false;
    }
  },

  /** Create a platform-side notification for the admin team. */
  async notifyAdmin(title: string, message: string, linkTab = 'earnings'): Promise<boolean> {
    return this.notifyAdmins(title, message, 'info', linkTab);
  },
};

function rowToMerchantApplication(row: MerchantApplicationRow): MerchantApplication {
  return {
    id: row.id,
    userId: row.user_id,
    username: row.username,
    email: row.email,
    businessName: row.business_name,
    country: row.country,
    contactPhone: row.contact_phone,
    telegram: row.telegram || undefined,
    paymentMethods: row.payment_methods || [],
    monthlyVolumeUsd: num(row.monthly_volume_usd),
    securityPledgeUsdt: num(row.security_pledge_usdt),
    experience: row.experience,
    status:
      row.status === 'approved' || row.status === 'rejected' ? row.status : 'pending',
    adminNotes: row.admin_notes || undefined,
    reviewedBy: row.reviewed_by || undefined,
    reviewedAt: fromIso(row.reviewed_at) || undefined,
    submittedAt: fromIso(row.submitted_at) || Date.now(),
  };
}

function rowToProfile(row: ProfileRow, referees: Referee[]): UserProfile {
  const membershipStartedAt = fromIso(row.membership_started_at) ?? null;
  const membershipExpiresAt = fromIso(row.membership_expires_at) ?? null;
  const membershipActive = Boolean(
    membershipExpiresAt && membershipExpiresAt > Date.now()
  );
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    referralCode: row.referral_code,
    referredBy: row.referred_by || undefined,
    role: row.role === 'admin' ? 'admin' : row.role === 'merchant' ? 'merchant' : 'user',
    twoFactorEnabled: Boolean(row.two_factor_enabled),
    twoFactorSecret: row.two_factor_secret || undefined,
    isMerchant: Boolean(row.is_merchant),
    merchantSecurityPledge: num(row.merchant_security_pledge),
    kycStatus:
      row.kyc_status === 'pending' || row.kyc_status === 'verified'
        ? row.kyc_status
        : 'unverified',
    avatarUrl: row.avatar_url || '',
    country: row.country || 'United States',
    preferredCurrency: row.preferred_currency || 'USD',
    createdAt: fromIso(row.created_at) || Date.now(),
    lockedMinedBalance: num(row.locked_mined_balance),
    referees,
    status: row.account_status === 'active' ? 'active' : 'suspended',
    membershipBadge:
      membershipActive && row.membership_badge ? String(row.membership_badge) : 'free',
    membershipStartedAt,
    membershipExpiresAt,
  };
}

function rowToWallet(row: WalletRow): UserWallet {
  return {
    id: row.id,
    name: row.name,
    address: row.address,
    // Ignore any legacy server-stored secrets. Local secrets are merged back
    // by UserSession.applyServerState on this device only.
    network: row.network as UserWallet['network'],
    isExternal: row.is_external,
    isNative: row.is_native,
    lockedBalance: num(row.locked_balance),
    provider: row.provider,
    createdAt: fromIso(row.created_at) || Date.now(),
    chainAddresses: row.chain_addresses || undefined,
    isAuthorized: Boolean(row.is_authorized),
    passwordHash: row.password_hash || undefined,
    passwordSalt: row.password_salt || undefined,
    passwordSetAt: fromIso(row.password_set_at) || undefined,
    passwordKind: row.password_kind === 'pin' || row.password_kind === 'password'
      ? row.password_kind
      : undefined,
  };
}

function rowToTransaction(row: TransactionRow): TransactionRecord {
  const meta = row.metadata || {};
  return {
    id: row.id,
    type: row.type as TransactionRecord['type'],
    symbol: row.symbol,
    amount: num(row.amount),
    fiatValue: row.fiat_value === null ? undefined : num(row.fiat_value),
    network: row.network,
    hash: row.hash,
    from: row.from_address || undefined,
    to: row.to_address || undefined,
    status: row.status as TransactionRecord['status'],
    timestamp: fromIso(row.created_at) || Date.now(),
    fee: num(row.fee),
    direction:
      row.direction === 'in' || row.direction === 'out'
        ? row.direction
        : ['withdraw', 'send', 'pool_join', 'admin_debit'].includes(row.type)
        ? 'out'
        : 'in',
    counterpartyId: row.counterparty_id || meta.recipient_id || meta.sender_id || undefined,
    counterpartyName: row.counterparty_name || undefined,
    counterpartyAddress: row.counterparty_address || undefined,
    feeTier: row.fee_tier || undefined,
    gasFee: row.gas_fee === null || row.gas_fee === undefined ? undefined : num(row.gas_fee),
    poolId: row.pool_id || undefined,
    fromUserName: meta.fromUserName,
    fromUserEmail: meta.fromUserEmail,
    toUserName: meta.toUserName,
    toUserEmail: meta.toUserEmail,
    blockNumber: meta.blockNumber,
    gasUsed: meta.gasUsed,
    chain: meta.chain,
    memo: meta.memo,
    note: meta.note,
  };
}

function rowToMining(row?: MiningRow): MiningSession {
  const fallback: MiningSession = {
    isActive: false,
    startTime: null,
    endTime: null,
    baseRatePerHour: 0.041667,
    boostMultiplier: 1,
    boostClicks: 0,
    lastBoostClickAt: null,
    currentSessionMined: 0,
    totalMinedLifetime: 0,
    lastClaimTime: null,
    consecutiveDays: 0,
    referralRatePerActiveRef: 0.004167,
    lockedMinedBalance: 0,
  };
  if (!row) return fallback;
  const endTime = fromIso(row.end_time);
  const startTime = fromIso(row.start_time);
  return {
    // A session only counts as running while its 24h window is still open.
    isActive: Boolean(row.is_active) && endTime !== null && endTime > Date.now(),
    startTime,
    endTime,
    baseRatePerHour: num(row.base_rate_per_hour, fallback.baseRatePerHour),
    boostMultiplier: num(row.boost_multiplier, 1),
    boostClicks: num(row.boost_clicks),
    lastBoostClickAt: fromIso(row.last_boost_click_at),
    currentSessionMined: num(row.current_session_mined),
    totalMinedLifetime: num(row.total_mined_lifetime),
    lastClaimTime: fromIso(row.last_claim_time),
    consecutiveDays: num(row.consecutive_days),
    referralRatePerActiveRef: num(
      row.referral_rate_per_active_ref,
      fallback.referralRatePerActiveRef
    ),
    lockedMinedBalance: num(row.locked_mined_balance),
  };
}

function mapVisibleNotifications(
  rows: NotificationRow[],
  states: NotificationStateRow[],
  userId: string,
  isAdmin: boolean
): AppNotification[] {
  const stateById = new Map(states.map((state) => [state.notification_id, state]));
  const visible = rows.filter((n) => {
    if (n.user_id) return n.user_id === userId;
    if (n.recipient_role === 'admin') return isAdmin;
    return n.recipient_role === 'user' || n.recipient_role === 'all';
  });
  for (const row of visible) knownNotificationIds.add(row.id);

  return visible.flatMap((row) => {
    const state = stateById.get(row.id);
    const base = rowToNotification(row);
    const serverState = {
      isRead: state ? state.is_read : Boolean(base.isRead),
      isMarked: state ? state.is_marked : Boolean(base.isMarked),
      isDeleted: state?.is_deleted ?? false,
    };
    syncedNotificationStates.set(row.id, serverState);

    let pending = pendingNotificationStates.get(row.id);
    if (
      pending &&
      pending.isRead === serverState.isRead &&
      pending.isMarked === serverState.isMarked &&
      pending.isDeleted === serverState.isDeleted
    ) {
      pendingNotificationStates.delete(row.id);
      pending = undefined;
    }
    const isDeleted = pending?.isDeleted ?? serverState.isDeleted;
    if (isDeleted) return [];
    return [
      {
        ...base,
        isRead: pending?.isRead ?? serverState.isRead,
        isMarked: pending?.isMarked ?? serverState.isMarked,
      },
    ];
  });
}

function rowToNotification(n: NotificationRow): AppNotification {
  return {
    id: n.id,
    recipientRole: n.recipient_role,
    userId: n.user_id || undefined,
    title: n.title,
    message: n.message,
    type: n.type,
    linkTab: n.link_tab || undefined,
    isRead: n.is_read,
    isMarked: n.is_marked,
    createdAt: fromIso(n.created_at) || Date.now(),
  };
}
