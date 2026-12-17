import {
  AdminProfileSettings,
  AdminSettings,
  AdminCustomSetting,
  AnnouncementItem,
  AnnouncementSettings,
  AppNotification,
  BlockchainNetwork,
  CommissionRule,
  DAppItem,
  FullSiteSettings,
  IntegrationSettings,
  MiningSession,
  NewsArticle,
  P2POrder,
  P2PTrade,
  PlatformCommissionConfig,
  Referee,
  RevenueRecord,
  SwapConfig,
  TokenItem,
  TransactionRecord,
  UserProfile,
  UserWallet,
  Employee,
  EmployeeActivityLog,
  FAQItem,
  CMSHeroContent,
  CMSPage,
  CMSPageBlock,
  CMSPageSEO,
  AuthContentSection,
  CoinTokenomicsConfig,
  CoinMigrationPolicy,
  UserMigrationStatus,
  CoinReserveAllocation,
  CoinVestingSchedule,
  AccountLockRule,
  CoinTransferRequest,
  LiveMinerTelemetry,
  AdsManagementConfig,
  AdSlotConfig,
  MiningAssistantSettings,
  PoolSettings,
  MerchantApplication,
  MerchantApplicationStatus,
  KycApplication,
  PlatformSwapLedgerEntry,
  PlatformTokenStat,
  SiteBranding,
  SiteChromeSettings,
  SiteNavLink,
} from '../types';
import { generateAddress, generateMnemonic, generatePrivateKey } from '../utils/crypto';
import { ServerSync } from './serverSync';
import { supabase } from './supabaseClient';
import { withTokenIcon } from './tokenIcons';

export const NETWORKS: BlockchainNetwork[] = [
  {
    id: 'dcoine',
    name: 'Dcoine Mainnet',
    symbol: 'DCOIN',
    rpcUrl: 'https://rpc.dcoine.network',
    chainId: 9988,
    explorerUrl: 'https://explorer.dcoine.network',
    iconBg: 'bg-amber-500/20 text-amber-400 border-amber-500/40',
    badgeColor: 'text-amber-400 bg-amber-500/10 border-amber-500/30',
  },
  {
    id: 'ethereum',
    name: 'Ethereum',
    symbol: 'ETH',
    rpcUrl: 'https://ethereum-rpc.publicnode.com',
    chainId: 1,
    explorerUrl: 'https://etherscan.io',
    iconBg: 'bg-indigo-500/20 text-indigo-400 border-indigo-500/40',
    badgeColor: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/30',
  },
  {
    id: 'bsc',
    name: 'BNB Smart Chain',
    symbol: 'BNB',
    rpcUrl: 'https://bsc-dataseed.binance.org',
    chainId: 56,
    explorerUrl: 'https://bscscan.com',
    iconBg: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/40',
    badgeColor: 'text-yellow-400 bg-yellow-500/10 border-yellow-500/30',
  },
  {
    id: 'solana',
    name: 'Solana',
    symbol: 'SOL',
    rpcUrl: 'https://api.mainnet-beta.solana.com',
    chainId: 101,
    explorerUrl: 'https://solscan.io',
    iconBg: 'bg-purple-500/20 text-purple-400 border-purple-500/40',
    badgeColor: 'text-purple-400 bg-purple-500/10 border-purple-500/30',
  },
  {
    id: 'polygon',
    name: 'Polygon PoS',
    symbol: 'POL',
    rpcUrl: 'https://polygon-bor-rpc.publicnode.com',
    chainId: 137,
    explorerUrl: 'https://polygonscan.com',
    iconBg: 'bg-violet-500/20 text-violet-400 border-violet-500/40',
    badgeColor: 'text-violet-400 bg-violet-500/10 border-violet-500/30',
  },
  {
    id: 'arbitrum',
    name: 'Arbitrum One',
    symbol: 'ARB',
    rpcUrl: 'https://arbitrum-one-rpc.publicnode.com',
    chainId: 42161,
    explorerUrl: 'https://arbiscan.io',
    iconBg: 'bg-blue-500/20 text-blue-400 border-blue-500/40',
    badgeColor: 'text-blue-400 bg-blue-500/10 border-blue-500/30',
  },
  {
    id: 'base',
    name: 'Base',
    symbol: 'ETH',
    rpcUrl: 'https://base-rpc.publicnode.com',
    chainId: 8453,
    explorerUrl: 'https://basescan.org',
    iconBg: 'bg-cyan-500/20 text-cyan-400 border-cyan-500/40',
    badgeColor: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/30',
  },
  {
    id: 'sidra',
    name: 'Sidra Chain',
    symbol: 'SDA',
    rpcUrl: 'https://rpc.sidrachain.com',
    chainId: 97453,
    explorerUrl: 'https://scan.sidrachain.com',
    iconBg: 'bg-teal-500/20 text-teal-400 border-teal-500/40',
    badgeColor: 'text-teal-400 bg-teal-500/10 border-teal-500/30',
    iconUrl: '/sda.png',
  },
  {
    id: 'tron',
    name: 'TRON',
    symbol: 'TRX',
    rpcUrl: 'https://api.trongrid.io',
    chainId: 728126428,
    explorerUrl: 'https://tronscan.org',
    iconBg: 'bg-red-500/20 text-red-400 border-red-500/40',
    badgeColor: 'text-red-400 bg-red-500/10 border-red-500/30',
    evm: false,
  },
];

// Production initial tokens with 0 balance
const INITIAL_TOKENS: TokenItem[] = [
  {
    id: 'dcoin',
    symbol: 'DCOIN',
    name: 'Dcoine Native',
    network: 'dcoine',
    contractAddress: '0x99dc01e74f1791a8291a27e7d90f7790b83e4a01',
    decimals: 18,
    balance: 0.0,
    priceUsd: 0, // DCOIN has no public market price until minting/listing
    change24h: 0,
    iconUrl: '/logo.png?v=2',
    lockedBalance: 0.0,
  },
  {
    id: 'eth',
    symbol: 'ETH',
    name: 'Ethereum',
    network: 'ethereum',
    decimals: 18,
    balance: 0.0,
    priceUsd: 0,
    change24h: 0,
  },
  {
    id: 'usdt',
    symbol: 'USDT',
    name: 'Tether USD',
    network: 'ethereum',
    contractAddress: '0xdac17f958d2ee523a2206206994597c13d831ec7',
    decimals: 6,
    balance: 0.0,
    priceUsd: 0,
    change24h: 0,
  },
  {
    id: 'usdc',
    symbol: 'USDC',
    name: 'USD Coin',
    network: 'ethereum',
    contractAddress: '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48',
    decimals: 6,
    balance: 0.0,
    priceUsd: 0,
    change24h: 0,
  },
  {
    id: 'bnb',
    symbol: 'BNB',
    name: 'BNB Chain',
    network: 'bsc',
    decimals: 18,
    balance: 0.0,
    priceUsd: 0,
    change24h: 0,
  },
  {
    id: 'usdt-bsc',
    symbol: 'USDT',
    name: 'Tether USD (BEP20)',
    network: 'bsc',
    contractAddress: '0x55d398326f99059ff775485246999027b3197955',
    decimals: 18,
    balance: 0.0,
    priceUsd: 0,
    change24h: 0,
  },
  {
    id: 'pol',
    symbol: 'POL',
    name: 'Polygon',
    network: 'polygon',
    decimals: 18,
    balance: 0.0,
    priceUsd: 0,
    change24h: 0,
  },
  {
    id: 'usdt-polygon',
    symbol: 'USDT',
    name: 'Tether USD (Polygon)',
    network: 'polygon',
    contractAddress: '0xc2132d05d31c914a87c6611c10748aeb04b58e8f',
    decimals: 6,
    balance: 0.0,
    priceUsd: 0,
    change24h: 0,
  },
  {
    id: 'arb',
    symbol: 'ARB',
    name: 'Arbitrum',
    network: 'arbitrum',
    contractAddress: '0x912ce59144191c1204e64559fe8253a0e49e6548',
    decimals: 18,
    balance: 0.0,
    priceUsd: 0,
    change24h: 0,
  },
  {
    id: 'usdt-arbitrum',
    symbol: 'USDT',
    name: 'Tether USD (Arbitrum)',
    network: 'arbitrum',
    contractAddress: '0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9',
    decimals: 6,
    balance: 0.0,
    priceUsd: 0,
    change24h: 0,
  },
  {
    id: 'usdt-base',
    symbol: 'USDT',
    name: 'Tether USD (Base)',
    network: 'base',
    contractAddress: '0xfde4c96c8593536e31f229ea8f37b2ada2699bb2',
    decimals: 6,
    balance: 0.0,
    priceUsd: 0,
    change24h: 0,
  },
  {
    id: 'trx',
    symbol: 'TRX',
    name: 'TRON',
    network: 'tron',
    decimals: 6,
    balance: 0.0,
    priceUsd: 0,
    change24h: 0,
  },
  {
    id: 'usdt-tron',
    symbol: 'USDT',
    name: 'Tether USD (TRC20)',
    network: 'tron',
    contractAddress: 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t',
    decimals: 6,
    balance: 0.0,
    priceUsd: 0,
    change24h: 0,
  },
  {
    id: 'sol',
    symbol: 'SOL',
    name: 'Solana',
    network: 'solana',
    decimals: 9,
    balance: 0.0,
    priceUsd: 0,
    change24h: 0,
  },
  {
    id: 'btc',
    symbol: 'BTC',
    name: 'Bitcoin',
    network: 'ethereum',
    contractAddress: '0x2260fac5e5542a773aa44fbcfedf7c193bc2c599',
    decimals: 8,
    balance: 0.0,
    priceUsd: 0,
    change24h: 0,
  },
  {
    id: 'sda',
    symbol: 'SDA',
    name: 'Sidra Chain',
    network: 'sidra',
    decimals: 18,
    balance: 0.0,
    // SDA has no official market price. P2P sellers set the reference price.
    priceUsd: 0,
    change24h: 0,
    iconUrl: '/sda.png',
    // Delisted from market pricing: swaps unlock only when the admin sets a
    // platform buy and/or sell price for SDA.
    listingStatus: 'delisted',
    platformSellPriceUsd: 0,
    platformBuyPriceUsd: 0,
    purchaseLimitUsd: 0,
  },
];

// ================= ECONOMY CONSTANTS =================
export const SIGNUP_BONUS_DC = 10; // Fixed joining bonus - never more than 10 DC
export const BOOST_PER_CLICK_24H = 0.2; // 5 clicks = +1 DC per 24h
export const MAX_BOOST_CLICKS = 5;

// News starts empty. Only articles published through the admin panel appear here.
// No fabricated articles, sources, likes, or engagement counts are seeded.
const INITIAL_NEWS: NewsArticle[] = [];

// DApp directory starts empty. Only listings added by the admin appear here.
const INITIAL_DAPPS: DAppItem[] = [];

// Production Master Admin Seed. Credentials live in Supabase Auth; this record
// only keeps the local, non-secret identity used to label the admin account.
const MASTER_ADMIN_SEED: UserProfile = {
  id: 'usr_admin_root',
  username: 'Admin',
  email: 'dcoiner.com@gmail.com',
  referralCode: 'DCOIN-ROOT',
  role: 'admin',
  twoFactorEnabled: false,
  isMerchant: false,
  merchantSecurityPledge: 0,
  kycStatus: 'verified',
  avatarUrl: '',
  country: '',
  preferredCurrency: 'USD',
  createdAt: 1700000000000,
  lockedMinedBalance: 0.0,
  referees: [],
  status: 'active',
  isLoggedIn: false,
  lastLogin: 0,
  walletBalance: 0,
};

const DEFAULT_SITE_SETTINGS: FullSiteSettings = {
  siteName: 'Dcoine Network',
  siteUrl: 'https://dcoine.network',
  supportEmail: 'support@dcoine.com',
  supportTelegram: '@dcoine_official',
  supportPhone: '',
  maintenanceMode: false,
  maintenanceNotice: 'Dcoine network scheduled maintenance. Core blockchain services remain fully operational.',
  baseMiningRate: 1.0,
  sessionDurationHours: 24,
  minWithdrawalDcoin: 10.0,
  referralMiningBonusPercent: 10,
  minDepositUsd: 10.0,
  maxDepositUsd: 100000.0,
  minWithdrawalUsd: 20.0,
  dailyWithdrawalLimitUsd: 50000.0,
  gasMultiplier: 1.15,
  swapFeePercent: 0.25,
  p2pSellFeePercent: 0.50,
  treasuryWalletAddress: '',
  enforce2FaWithdrawals: true,
  enforceKycP2P: true,
  autoFreezeSuspicious: true,
};

const DEFAULT_INTEGRATION_SETTINGS: IntegrationSettings = {
  geminiApiKey: '',
  rpcDcoineEndpoint: '',
  etherscanApiKey: '',
  bscscanApiKey: '',
  polygonRpc: 'https://polygon-rpc.com',
  solanaRpc: 'https://api.mainnet-beta.solana.com',
  coinGeckoApiKey: '',
  webhookUrl: '',
  webhookSecret: '',
  metaTitle: 'Dcoine - Decentralized Coin Ecosystem & Cloud Mining',
  metaDescription: 'Next-generation decentralized blockchain ecosystem featuring 24h cloud mining, multi-chain non-custodial wallet management, P2P escrow trading, and DEX swap.',
  metaKeywords: 'crypto, dcoine, cloud mining, p2p escrow, dex swap, decentralized wallet, web3',
  ogImageUrl: '/logo.png?v=2',
  twitterHandle: '@DcoineNetwork',
  canonicalUrl: 'https://dcoine.com',
  robotsTxt: 'User-agent: *\nAllow: /\nDisallow: /admin\nSitemap: https://dcoine.com/sitemap.xml',
  googleAnalyticsId: '',
  metaPixelId: '',
  tikTokPixelId: '',
  googleTagManagerId: '',
  adSensePublisherId: '',
  enableHeaderBanner: true,
  enableSidebarBanner: true,
  enableMiningBanner: true,
  simulatedAdsRevenueUsd: 0,
};

const DEFAULT_ADMIN_PROFILE: AdminProfileSettings = {
  name: 'Administrator',
  username: 'Admin',
  email: 'dcoiner.com@gmail.com',
  phone: '',
  country: '',
  avatarUrl: '',
  roleTitle: 'Super Administrator',
  twoFactorEnabled: false,
  twoFactorSecret: '',
};

export class StorageService {
  private static STORAGE_PREFIX = 'dcoine_app_';

  /**
   * In-memory cache of the database state. This is deliberately NOT
   * localStorage: the database is the source of truth, the cache only makes the
   * existing synchronous UI selectors fast.
   */
  private static memory = new Map<string, unknown>();
  private static contentHydrated = false;
  private static pendingContent = new Map<string, unknown>();
  private static contentTimer: ReturnType<typeof setTimeout> | null = null;
  private static contentRetries = 0;

  /**
   * Global content keys stored in public.app_content. `true` = readable by
   * anonymous visitors, `false` = admin-only (API keys, staff, revenue).
   */
  private static CONTENT_KEYS: Record<string, boolean> = {
    full_site_settings: true,
    admin_avatar_presets: true,
    admin_profile_settings: true,
    admin_settings: false,
    admin_custom_settings: false,
    integration_settings: false,
    ads_management_config: true,
    announcement_settings: true,
    announcements_list: true,
    auth_content_sections: true,
    cms_custom_pages: true,
    cms_faqs: true,
    cms_hero_content: true,
    site_branding: true,
    site_chrome: true,
    commission_config: true,
    crypto_news: true,
    custom_networks: true,
    dapps_list: true,
    platform_swap_ledger: false,
    platform_token_stats: true,
    revenue_records: false,
    admin_coin_tokenomics_config: true,
    admin_coin_migration_policies: true,
    admin_coin_reserves: true,
    admin_coin_live_miners: true,
    admin_coin_account_locks: false,
    admin_coin_user_migrations: false,
    admin_coin_transfer_requests: false,
    admin_employees_list: false,
    admin_employee_activity_logs: false,
    mining_assistant_settings: true,
    liquidity_pool_settings: true,
  };

  private static getItem<T>(key: string, defaultValue: T): T {
    if (this.memory.has(key)) return this.memory.get(key) as T;
    return defaultValue;
  }

  private static setItem<T>(key: string, value: T): void {
    this.memory.set(key, value);
    if (this.CONTENT_KEYS[key] === undefined) return;
    if (!this.contentHydrated) {
      this.pendingContent.set(key, value);
      return;
    }
    this.queueContentWrite(key, value);
  }

  /** Read a legacy localStorage value once, for migration into app_content. */
  private static readLegacy<T>(key: string): T | undefined {
    try {
      const raw = localStorage.getItem(this.STORAGE_PREFIX + key);
      return raw ? (JSON.parse(raw) as T) : undefined;
    } catch {
      return undefined;
    }
  }

  private static clearLegacyCache(): void {
    try {
      const keys: string[] = [];
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i);
        if (key && key.startsWith(this.STORAGE_PREFIX)) keys.push(key);
      }
      keys.forEach((key) => localStorage.removeItem(key));
    } catch {}
  }

  private static queueContentWrite(key: string, value: unknown): void {
    if (!supabase) return;
    if (this.getUser()?.role !== 'admin') return;
    this.pendingContent.set(key, value);
    if (this.contentTimer) return;
    this.contentTimer = setTimeout(() => {
      this.contentTimer = null;
      void this.flushContent();
    }, 350);
  }

  private static async flushContent(): Promise<void> {
    if (!supabase || this.pendingContent.size === 0) return;
    const isPublic = this.CONTENT_KEYS;
    const rows = Array.from(this.pendingContent.entries()).map(([key, value]) => ({
      key,
      value,
      is_public: isPublic[key] !== false,
    }));
    const snapshot = new Map(this.pendingContent);
    this.pendingContent.clear();
    try {
      const { error } = await supabase.from('app_content').upsert(rows, { onConflict: 'key' });
      if (error) throw error;
      this.contentRetries = 0;
    } catch (error) {
      // Put the failed writes back so a later save (or the retry below) can
      // persist them instead of silently dropping the admin's changes.
      snapshot.forEach((value, key) => {
        if (!this.pendingContent.has(key)) this.pendingContent.set(key, value);
      });
      console.warn('[content] Failed to persist CMS changes:', error);
      if (this.contentRetries < 3 && !this.contentTimer) {
        this.contentRetries += 1;
        this.contentTimer = setTimeout(() => {
          this.contentTimer = null;
          void this.flushContent();
        }, 4000 * this.contentRetries);
      }
    }
  }

  /**
   * Preserve seeds created before database-first storage. Earlier builds kept
   * wallet secrets only in localStorage; this reads them once, merges them into
   * the hydrated wallets, uploads them encrypted, and only then lets the caller
   * delete the browser cache. Returns false if any upload failed so the caller
   * keeps the legacy copy instead of destroying the last remaining seed.
   */
  private static async migrateLegacyWalletSecrets(): Promise<boolean> {
    const user = this.getUser();
    if (!user || !supabase) return true;

    const legacy = this.readLegacy<UserWallet[]>('user_wallets');
    if (!Array.isArray(legacy) || legacy.length === 0) return true;

    const merged = [...this.getItem<UserWallet[]>('user_wallets', [])];
    let dirty = false;
    // Assume success; flip to false when a legacy seed cannot be provably tied
    // to this account. In that case the browser copy is kept, never destroyed.
    let complete = true;

    for (const lw of legacy) {
      if (!lw || (!lw.mnemonicPhrase && !lw.privateKey)) continue;
      const addr = (lw.address || '').toLowerCase();

      // Match by address first, then by id only if the address agrees. Never
      // copy an unmatched wallet's seed into this account: on a shared browser
      // it could belong to a different user.
      let match =
        addr
          ? merged.find(
              (w) => (w.address || '').toLowerCase() === addr && w.network === lw.network
            )
          : undefined;
      if (!match) {
        const byId = merged.find((w) => w.id === lw.id);
        if (
          byId &&
          (!byId.address || !lw.address || byId.address.toLowerCase() === addr)
        ) {
          match = byId;
        }
      }
      if (!match) {
        complete = false;
        continue;
      }
      if (
        match.address &&
        lw.address &&
        match.address.toLowerCase() !== addr
      ) {
        complete = false;
        continue;
      }

      if (!match.mnemonicPhrase && lw.mnemonicPhrase) {
        match.mnemonicPhrase = lw.mnemonicPhrase;
        dirty = true;
      }
      if (!match.privateKey && lw.privateKey) {
        match.privateKey = lw.privateKey;
        dirty = true;
      }
    }

    if (dirty) {
      this.setItem('user_wallets', merged);
      // Persist the wallet rows first so the owner-checked secret RPC can find them.
      try {
        await ServerSync.pushWallets(user.id, merged);
      } catch {
        return false;
      }
    }

    let ok = true;
    for (const w of merged) {
      if (!w.mnemonicPhrase && !w.privateKey) continue;
      try {
        const { error } = await supabase.rpc('wallet_secret_save', {
          p_wallet_id: w.id,
          p_mnemonic: w.mnemonicPhrase || '',
          p_private_key: w.privateKey || '',
        });
        if (error) ok = false;
      } catch {
        ok = false;
      }
    }
    return ok && complete;
  }

  /**
   * Load global content from Supabase (called once after the auth session is
   * restored). Admins additionally migrate any legacy localStorage content to
   * the database. The legacy browser cache is deleted only after the signed-in
   * account's wallet secrets have been uploaded; anonymous visitors keep their
   * cache until they sign in, so no seed phrase is lost.
   */
  public static async initContent(): Promise<void> {
    const user = this.getUser();
    const secretsMigrated = user ? await this.migrateLegacyWalletSecrets() : false;

    if (!supabase) {
      this.contentHydrated = true;
      if (user && secretsMigrated) this.clearLegacyCache();
      return;
    }
    try {
      const { data } = await supabase.from('app_content').select('key,value');
      if (data) {
        for (const row of data as Array<{ key: string; value: unknown }>) {
          this.memory.set(row.key, row.value);
        }
      }
      // First deploy: an admin's browser may still hold the real content.
      if (this.getUser()?.role === 'admin') {
        for (const key of Object.keys(this.CONTENT_KEYS)) {
          if (this.memory.has(key)) continue;
          const legacy = this.readLegacy(key);
          if (legacy !== undefined) {
            this.memory.set(key, legacy);
            this.pendingContent.set(key, legacy);
          }
        }
      }
    } catch {
      // Keep defaults if the network is unavailable.
    } finally {
      this.contentHydrated = true;
      if (this.pendingContent.size > 0) {
        await this.flushContent();
      }
      if (this.getUser() && secretsMigrated) {
        this.clearLegacyCache();
      }
    }
  }

  // ============================================================================
  // USER ACCOUNTS REGISTRY & AUTHENTICATION
  // ============================================================================

  /**
   * Get all persistent registered user accounts in system (Production clean - strictly real registered accounts)
   */
  public static getUsersRegistry(): UserProfile[] {
    const defaultRegistry = [MASTER_ADMIN_SEED];
    const saved = this.getItem<UserProfile[]>('users_registry', []);
    if (!saved || saved.length === 0) {
      this.setItem('users_registry', defaultRegistry);
      return defaultRegistry;
    }
    // Clean out any legacy demo/seed users so only genuine registered user accounts are counted
    const DEMO_USER_IDS = [
      'usr_alex_v',
      'usr_elena_r',
      'usr_chen_w',
      'usr_sofia_m',
      'usr_marcus_t',
      'usr_priya_p',
      'usr_liam_o',
      'usr_liam_k',
      'usr_amara_o',
      'usr_kenji_s',
      'usr_david_m',
      'usr_sarah_c',
      'usr_dcoin_whale',
    ];
    const cleaned = saved.filter(
      (u) => u.role === 'admin' || !DEMO_USER_IDS.some((demoId) => u.id.startsWith(demoId))
    );
    // Strip legacy test referral rows (example.com addresses and e2e/seed names)
    // so fake invitees never inflate public or admin telemetry.
    for (const user of cleaned) {
      if (!user.referees || user.referees.length === 0) continue;
      user.referees = user.referees.filter((ref) => {
        const email = (ref.email || '').toLowerCase();
        const name = (ref.name || '').toLowerCase();
        return (
          !/@(example\.(com|org|net)|test\.(com|org|net))$/.test(email) &&
          !/^(e2e|usrmx|adsmx|prodmx|expmx|triggertest)/.test(name)
        );
      });
    }
    // Ensure admin exists
    const adminIndex = cleaned.findIndex((u) => u.email === 'dcoiner.com@gmail.com' || u.role === 'admin');
    if (adminIndex === -1) {
      cleaned.unshift(MASTER_ADMIN_SEED);
    } else {
      // Never keep fabricated balances on the admin seed
      cleaned[adminIndex] = { ...cleaned[adminIndex], walletBalance: 0 };
    }
    if (cleaned.length !== saved.length) {
      this.setItem('users_registry', cleaned);
    }
    return cleaned;
  }

  public static saveUsersRegistry(registry: UserProfile[]): void {
    this.setItem('users_registry', registry);
  }

  public static addUser(user: UserProfile): void {
    const list = this.getUsersRegistry();
    list.unshift(user);
    this.saveUsersRegistry(list);
  }

  public static updateUser(updated: UserProfile): void {
    const list = this.getUsersRegistry();
    const idx = list.findIndex((u) => u.id === updated.id);
    if (idx !== -1) {
      list[idx] = updated;
      this.saveUsersRegistry(list);
    }
    const current = this.getUser();
    if (current && current.id === updated.id) {
      this.saveUser(updated);
    }
  }

  public static deleteUser(userId: string): boolean {
    const list = this.getUsersRegistry();
    const target = list.find((u) => u.id === userId);
    if (target?.role === 'admin') {
      return false; // protect root admin
    }
    return this.purgeUserData(userId);
  }

  private static forget(keys: string[]): void {
    keys.forEach((key) => {
      this.memory.delete(key);
      this.pendingContent.delete(key);
    });
  }

  /**
   * Remove every locally cached trace of a user. Used for self-service account
   * deletion and when an administrator deletes another user.
   */
  public static purgeUserData(userId: string): boolean {
    const list = this.getUsersRegistry();
    const target = list.find((u) => u.id === userId);
    if (target?.role === 'admin') {
      return false; // protect root admin
    }

    this.saveUsersRegistry(list.filter((u) => u.id !== userId));

    const active = this.getUser();
    if (active && active.id === userId) {
      this.forget([
        'active_user',
        'user_wallets',
        'mining_session',
        'transactions_history',
        'notifications_list',
      ]);
    } else {
      // Keep the current user's cache intact; just drop notifications sent to
      // the deleted account.
      const remaining = this.getNotifications().filter((n) => n.userId !== userId);
      this.setItem('notifications_list', remaining);
    }

    return true;
  }

  /**
   * Active User Session: null when logged out (guest)
   */
  public static getUser(): UserProfile | null {
    return this.getItem<UserProfile | null>('active_user', null);
  }

  public static saveUser(user: UserProfile | null): void {
    this.setItem('active_user', user);
    if (user) {
      // Also sync user profile into registry
      const registry = this.getUsersRegistry();
      const updatedRegistry = registry.map((u) => (u.id === user.id ? user : u));
      if (!updatedRegistry.some((u) => u.id === user.id)) {
        updatedRegistry.push(user);
      }
      this.saveUsersRegistry(updatedRegistry);
      void ServerSync.pushProfile(user);
    }
  }

  /**
   * Normalize any referral code input (accepts plain code, lower-case, or a full ?ref= URL)
   */
  public static normalizeReferralCode(raw: string): string {
    if (!raw) return '';
    const urlMatch = raw.match(/[?&]ref=([^&\s#]+)/i);
    const base = urlMatch ? decodeURIComponent(urlMatch[1]) : raw;
    return base.trim().replace(/\s+/g, '').toUpperCase();
  }

  /**
   * Build a referral code from the user's full name, unique against `taken`.
   * Mirrors the database generator (public.generate_unique_referral_code).
   */
  public static referralCodeFromName(name: string, taken: string[] = []): string {
    const base =
      (name || '')
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 20) || 'DCOIN-USER';
    const used = new Set(taken.map((code) => this.normalizeReferralCode(code)));
    let code = base;
    let suffix = 1;
    while (used.has(code)) {
      suffix += 1;
      code = `${base}-${suffix}`;
    }
    return code;
  }

  /** Sample / placeholder codes that must never be usable for signup. */
  public static isReservedReferralCode(raw: string): boolean {
    const code = this.normalizeReferralCode(raw);
    return [
      'DCOIN-ROOT',
      'DCOIN-GUEST',
      'DCOIN-SAMPLE',
      'DCOIN-EXAMPLE',
      'DCOIN-INVITER',
      'DCOIN-CODE',
    ].includes(code);
  }

  /**
   * Validate a referral code against the live registry
   */
  public static validateReferralCode(raw: string): { valid: boolean; referrerName?: string; code: string } {
    const code = this.normalizeReferralCode(raw);
    if (!code || this.isReservedReferralCode(code)) return { valid: false, code };
    if (code === 'DCOIN-MAIN') return { valid: true, referrerName: 'Dcoine Mining Pool', code };
    const registry = this.getUsersRegistry();
    const found = registry.find(
      (u) => this.normalizeReferralCode(u.referralCode) === code
    );
    return found ? { valid: true, referrerName: found.username, code } : { valid: false, code };
  }

  /**
   * Register a new user account with MANDATORY referral attribution
   */
  public static registerUser(payload: {
    username: string;
    email: string;
    password?: string;
    referralCode: string;
  }): { success: boolean; user?: UserProfile; error?: string } {
    const registry = this.getUsersRegistry();
    const cleanEmail = payload.email.trim().toLowerCase();
    const cleanUsername = payload.username.trim();
    const cleanRefCode = this.normalizeReferralCode(payload.referralCode);

    // Check if user already exists
    if (registry.some((u) => u.email.toLowerCase() === cleanEmail)) {
      return { success: false, error: 'An account with this email address already exists. Please sign in.' };
    }
    if (registry.some((u) => u.username.toLowerCase() === cleanUsername.toLowerCase())) {
      return { success: false, error: 'Username is already taken. Please choose another username.' };
    }
    if (!cleanRefCode) {
      return { success: false, error: 'A valid referral code is required to join the mining pool.' };
    }
    if (this.isReservedReferralCode(cleanRefCode)) {
      return { success: false, error: 'That sample referral code cannot be used. Ask your inviter for their real code.' };
    }

    // MANDATORY REFERRAL CHECK: Look up referrer in registry (case-insensitive)
    let referrerUser: UserProfile | null = null;
    referrerUser =
      registry.find((u) => this.normalizeReferralCode(u.referralCode) === cleanRefCode) || null;

    if (!referrerUser && cleanRefCode !== 'DCOIN-MAIN') {
      return {
        success: false,
        error: `Referral code "${cleanRefCode}" is invalid. Please ask your inviter for their exact code.`,
      };
    }

    // Generate a unique, full-name based referral code for this new user.
    const newReferralCode = this.referralCodeFromName(
      cleanUsername,
      registry.map((u) => u.referralCode)
    );

    const newUser: UserProfile = {
      id: `usr_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      username: cleanUsername,
      email: cleanEmail,
      password: payload.password?.trim() || 'password',
      referralCode: newReferralCode,
      referredBy: referrerUser ? referrerUser.referralCode : cleanRefCode,
      role: 'user',
      twoFactorEnabled: false,
      isMerchant: false,
      merchantSecurityPledge: 0,
      kycStatus: 'unverified',
      avatarUrl: '',
      country: '',
      preferredCurrency: 'USD',
      createdAt: Date.now(),
      lockedMinedBalance: 0.0,
      referees: [],
    };

    // If referrer was found, credit the referral directly into referrer's account!
    if (referrerUser) {
      const newRefereeEntry: Referee = {
        id: `ref-${newUser.id}`,
        name: newUser.username,
        email: newUser.email,
        joinedAt: Date.now(),
        status: 'active',
        dcoinEarnedBonus: 0.0,
      };

      const referrerReferees = referrerUser.referees || [];
      referrerUser.referees = [newRefereeEntry, ...referrerReferees];

      // Add a system notification for the referrer
      this.addNotification({
        recipientRole: 'user',
        userId: referrerUser.id,
        title: 'New Referee Joined Your Mining Pool!',
        message: `${newUser.username} registered using your referral code ${referrerUser.referralCode}. Your 24h mining hashrate bonus increased!`,
        type: 'success',
        linkTab: 'mining',
        isRead: false,
      });

      // Update referrer in registry
      const updatedRegistry = registry.map((u) => (u.id === referrerUser!.id ? referrerUser! : u));
      updatedRegistry.push(newUser);
      this.saveUsersRegistry(updatedRegistry);
    } else {
      registry.push(newUser);
      this.saveUsersRegistry(registry);
    }

    // Set active user session
    this.saveUser(newUser);

    // =======================================================================
    // PRODUCTION: NOTIFY ADMIN IMMEDIATELY ON NEW USER REGISTRATION
    // =======================================================================
    const refDetail = referrerUser
      ? `via referral code ${referrerUser.referralCode} (${referrerUser.username})`
      : cleanRefCode
      ? `via referral code ${cleanRefCode}`
      : 'directly (no referral)';

    this.addNotification({
      recipientRole: 'admin',
      title: 'New User Registered',
      message: `User @${newUser.username} (${newUser.email}) registered ${refDetail}. Native vault created & 24h cloud mining session ready.`,
      type: 'success',
      linkTab: 'users',
      isRead: false,
    });

    // Record immutable audit entry in Employee/System Activity Log
    this.addEmployeeActivity({
      employeeId: 'system-auth',
      employeeName: 'Registration Engine',
      employeeRole: 'admin',
      actionType: 'user_registered',
      actionTitle: 'New User Registered',
      targetDetails: `@${newUser.username} (${newUser.email}) - ${refDetail}`,
      ipAddress: '127.0.0.1 (WebClient)',
      status: 'success',
      notes: `User ID: ${newUser.id} • Assigned Referral Code: ${newUser.referralCode}`,
    });

    // Broadcast across windows/tabs so open admin consoles update in real-time
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const adminBc = new BroadcastChannel('dcoine_admin_events_bus');
        adminBc.postMessage({
          type: 'NEW_USER_REGISTERED',
          payload: {
            user: newUser,
            referrer: referrerUser,
            refDetail,
            timestamp: Date.now(),
          },
        });
        setTimeout(() => adminBc.close(), 100);
      }
    } catch {}

    // Initialize fresh native wallet for this user with 0 balance
    const userWallet: UserWallet = {
      id: `w-${newUser.id}`,
      name: `${newUser.username}'s Dcoine Vault`,
      address: generateAddress(),
      mnemonicPhrase: generateMnemonic(),
      privateKey: generatePrivateKey(),
      network: 'dcoine',
      isNative: true,
      lockedBalance: 0.0,
      createdAt: Date.now(),
    };
    this.saveWallets([userWallet]);

    // Initialize fresh 0-balance mining session
    this.saveMiningSession({
      isActive: false,
      startTime: null,
      endTime: null,
      baseRatePerHour: parseFloat((1 / 24).toFixed(6)),
      boostMultiplier: 1.0,
      currentSessionMined: 0,
      totalMinedLifetime: 0,
      lastClaimTime: null,
      consecutiveDays: 0,
      referralRatePerActiveRef: parseFloat((0.1 / 24).toFixed(6)),
      lockedMinedBalance: 0,
      boostClicks: 0,
    });

    // =======================================================================
    // FIXED 10 DC JOINING BONUS (credited exactly once, never more than 10)
    // =======================================================================
    // Preserve the current asset catalog (which may have been enriched by the
    // Supabase `tokens` table) and only reset per-user balances for the new account.
    const catalogById = new Map<string, TokenItem>();
    for (const t of this.getTokens()) catalogById.set(t.id, t);
    for (const t of INITIAL_TOKENS) if (!catalogById.has(t.id)) catalogById.set(t.id, t);

    const freshTokens: TokenItem[] = Array.from(catalogById.values()).map((t) => ({
      ...t,
      balance: t.id === 'dcoin' ? SIGNUP_BONUS_DC : 0,
      lockedBalance: 0,
      priceUsd: 0,
      change24h: 0,
    }));
    this.saveTokens(freshTokens);
    this.saveTransactions([
      {
        id: `tx-signup-${newUser.id}`,
        type: 'referral',
        symbol: 'DCOIN',
        amount: SIGNUP_BONUS_DC,
        fiatValue: 0,
        network: 'dcoine',
        hash: `0x${Array.from(crypto.getRandomValues(new Uint8Array(20)), (b) => b.toString(16).padStart(2, '0')).join('')}`,
        from: '0x0000000000000000000000000000000000000000',
        to: userWallet.address,
        fromUserName: 'Dcoine Welcome Bonus Pool',
        toUserName: newUser.username,
        toUserEmail: newUser.email,
        status: 'completed',
        timestamp: Date.now(),
        fee: 0,
      },
    ]);

    this.addNotification({
      recipientRole: 'user',
      userId: newUser.id,
      title: `Welcome bonus: +${SIGNUP_BONUS_DC} DC credited`,
      message: `Your ${SIGNUP_BONUS_DC} DC joining bonus is now in your native platform wallet. Start your first 24h mining session to earn more.`,
      type: 'success',
      linkTab: 'mining',
      isRead: false,
    });

    return { success: true, user: newUser };
  }

  /**
   * Log in an existing user or admin
   */
  public static loginUser(
    emailOrUsername: string,
    password?: string
  ): { success: boolean; user?: UserProfile; error?: string } {
    const registry = this.getUsersRegistry();
    const query = emailOrUsername.trim().toLowerCase();

    const matchedUser = registry.find(
      (u) => u.email.toLowerCase() === query || u.username.toLowerCase() === query
    );

    if (!matchedUser) {
      return { success: false, error: 'No account found with this username or email.' };
    }

    if (password && matchedUser.password && matchedUser.password !== password.trim()) {
      return { success: false, error: 'Incorrect password. Please try again.' };
    }

    this.saveUser(matchedUser);

    // Broadcast session update
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel('dcoine_session_bus');
        bc.postMessage({ type: 'USER_LOGGED_IN', user: matchedUser });
        setTimeout(() => bc.close(), 100);
      }
    } catch {}

    return { success: true, user: matchedUser };
  }

  /**
   * Log out active user and reset session
   */
  public static logoutUser(): void {
    // Drop the previous user's private cache so a different account never sees it.
    this.forget([
      'active_user',
      'user_wallets',
      'mining_session',
      'transactions_history',
      'notifications_list',
      'tokens_list',
      'wallet_onchain_balances',
      'chain_checkpoints',
      'credited_deposits',
      'p2p_balances',
      'p2p_trades',
      'kyc_applications',
      'merchant_applications',
    ]);
    ServerSync.setAuthUserId(null);
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel('dcoine_session_bus');
        bc.postMessage({ type: 'USER_LOGGED_OUT' });
        setTimeout(() => bc.close(), 100);
      }
    } catch {}
  }

  // ============================================================================
  // WALLETS (Zero Demo Balances)
  // ============================================================================

  /**
   * Globally unique wallet id scoped to the signed-in account.
   *
   * `public.wallets.id` is a global primary key, so a literal id like
   * `w-primary` can only ever belong to one account. Older builds reused it for
   * every account, which silently dropped all later vaults/PINs on sync.
   */
  public static newWalletId(): string {
    const user = this.getUser();
    const scope = (user?.id || '').replace(/[^a-z0-9]/gi, '').slice(0, 12).toLowerCase();
    const random = Math.random().toString(36).slice(2, 8);
    return scope ? `w-${scope}-${random}` : `w-${random}${Date.now().toString(36)}`;
  }

  /**
   * Re-key any legacy `w-primary` wallet for non-admin accounts to a unique id
   * before it is read or pushed. Admin keeps `w-primary` (the existing row).
   */
  private static scopeWalletIds(list: UserWallet[]): UserWallet[] {
    const user = this.getUser();
    if (!user || user.role === 'admin' || !Array.isArray(list)) return list;
    const used = new Set(list.map((w) => w.id));
    let changed = false;
    const next = list.map((w) => {
      if (w.id !== 'w-primary') return w;
      changed = true;
      let id = this.newWalletId();
      while (used.has(id)) id = this.newWalletId();
      used.add(id);
      return { ...w, id };
    });
    return changed ? next : list;
  }

  /** Build the one non-custodial native Dcoine Vault for an account. */
  private static buildPrimaryWallet(name?: string): UserWallet {
    return {
      id: this.newWalletId(),
      name: name || 'Main Dcoine Vault',
      address: generateAddress(),
      mnemonicPhrase: generateMnemonic(),
      privateKey: generatePrivateKey(),
      network: 'dcoine',
      isNative: true,
      lockedBalance: 0.0,
      createdAt: Date.now(),
    };
  }

  /**
   * Create the single native Dcoine Vault for the signed-in user.
   *
   * Wallets are never generated automatically: the user must open the wallet
   * page, save the 12-word recovery phrase and choose a 6-digit PIN first.
   */
  public static createNativeWallet(name?: string): UserWallet {
    const wallet = this.buildPrimaryWallet(name);
    const next = this.reconcileWallets([...this.getWallets(), wallet]);
    this.saveWallets(next);
    return next.find((w) => w.id === wallet.id) || wallet;
  }

  /**
   * One account can only ever have a single native Dcoine Vault. Older builds
   * appended a brand-new vault every time "Create Wallet" was tapped, so return
   * exactly one native wallet (preferring `w-primary`) and drop the duplicates.
   * Connected 3rd-party wallets are kept and de-duplicated by address.
   */
  public static reconcileWallets(list: UserWallet[]): UserWallet[] {
    const input = Array.isArray(list) ? list : [];
    const natives = input.filter((w) => !w.isExternal && Boolean(w.address));
    const primary =
      natives.find((w) => w.id === 'w-primary') ||
      natives[0];

    const seenAddresses = new Set<string>(
      primary?.address ? [primary.address.toLowerCase()] : []
    );
    const externals = input.filter((w) => {
      if (!w.isExternal) return false;
      const key = (w.address || '').toLowerCase();
      if (!key || seenAddresses.has(key)) return false;
      seenAddresses.add(key);
      return true;
    });

    // No native wallet means the user still has to create one manually.
    return primary ? [primary, ...externals] : externals;
  }

  public static getWallets(): UserWallet[] {
    let existing = this.getItem<UserWallet[]>('user_wallets', []);

    if (existing.length === 0) {
      // One-time migration from the pre-database build: the previous version
      // kept the vault (including its seed) only in localStorage. Load it into
      // memory so the real address/secret is never replaced by a fresh vault.
      const legacy = this.readLegacy<UserWallet[]>('user_wallets');
      if (Array.isArray(legacy) && legacy.length > 0) {
        this.setItem('user_wallets', legacy);
        existing = legacy;
      }
    }

    if (existing.length > 0) {
      const raw = existing;
      existing = this.scopeWalletIds(existing);
      const reconciled = this.reconcileWallets(existing);
      const changed =
        existing !== raw ||
        reconciled.length !== existing.length ||
        reconciled.some((w, i) => w.id !== existing[i]?.id || w.address !== existing[i]?.address);
      if (changed) this.setItem('user_wallets', reconciled);
      return reconciled;
    }

    // No auto-created vault: the user creates their first wallet by hand.
    return [];
  }

  public static saveWallets(wallets: UserWallet[]): void {
    // Enforce the single-vault rule on every write (including server hydration)
    // so duplicate vaults can never be created or re-hydrated again. Password
    // hashes are part of the wallet row and are hydrated from Postgres.
    const scoped = this.scopeWalletIds(wallets);
    const reconciled = this.reconcileWallets(scoped);
    this.setItem('user_wallets', reconciled);
    const user = this.getUser();
    if (user) {
      // Remove duplicate server rows for extra native vaults before pushing.
      const kept = new Set(reconciled.map((w) => w.id));
      for (const w of scoped) {
        if (!kept.has(w.id)) void ServerSync.deleteWallet(user.id, w.id);
      }
      void ServerSync.pushWallets(user.id, reconciled);
      // Encrypted at rest in Postgres via Vault; plaintext never leaves this
      // in-memory session and is never written to localStorage.
      if (supabase) {
        for (const w of reconciled) {
          if (!w.mnemonicPhrase && !w.privateKey) continue;
          void supabase.rpc('wallet_secret_save', {
            p_wallet_id: w.id,
            p_mnemonic: w.mnemonicPhrase || '',
            p_private_key: w.privateKey || '',
          });
        }
      }
    }
  }

  // ============================================================================
  // PERSISTED PER-WALLET ON-CHAIN BALANCES
  // ============================================================================

  /**
   * Latest on-chain balances (`tokenId -> formatted amount`) scanned for a
   * wallet. Shared by Wallet, P2P and Swap so all three show the same spot
   * balance even before a fresh scan runs on the current page.
   */
  public static getOnChainBalances(walletId: string): Record<string, number> {
    if (!walletId) return {};
    const all = this.getItem<Record<string, Record<string, number>>>('wallet_onchain_balances', {});
    return all[walletId] || {};
  }

  public static saveOnChainBalances(walletId: string, balances: Record<string, number>): void {
    if (!walletId) return;
    const all = this.getItem<Record<string, Record<string, number>>>('wallet_onchain_balances', {});
    all[walletId] = { ...(all[walletId] || {}), ...balances };
    this.setItem('wallet_onchain_balances', all);
  }

  // ============================================================================
  // WALLET TRANSACTION PASSWORD (separate from the login password)
  // ============================================================================

  public static getWalletById(walletId: string): UserWallet | null {
    return this.getWallets().find((w) => w.id === walletId) || null;
  }

  /** Password hashes live on the wallet row in Postgres (never plaintext). */
  public static getWalletPassword(
    walletId: string
  ): { hash: string; salt: string; setAt: number } | null {
    const wallet = this.getWallets().find((w) => w.id === walletId);
    if (wallet?.passwordHash && wallet.passwordSalt) {
      return {
        hash: wallet.passwordHash,
        salt: wallet.passwordSalt,
        setAt: wallet.passwordSetAt || 0,
      };
    }
    return null;
  }

  public static setWalletPassword(
    walletId: string,
    passwordHash: string,
    passwordSalt: string
  ): UserWallet | null {
    const setAt = Date.now();
    const list = this.getWallets();
    const updated = list.map((w) =>
      w.id === walletId
        ? { ...w, passwordHash, passwordSalt, passwordSetAt: setAt, passwordKind: 'pin' as const }
        : w
    );
    this.saveWallets(updated);
    // The bulk wallet upsert is skipped during hydration, so always write the
    // PIN through its dedicated single-row RPC as well. This is what prevented
    // the UI from asking for a PIN the user had already created.
    void ServerSync.saveWalletPin(walletId, passwordHash, passwordSalt);
    return updated.find((w) => w.id === walletId) || null;
  }

  public static hasWalletPassword(walletId: string): boolean {
    return Boolean(this.getWalletPassword(walletId));
  }

  // ============================================================================
  // DELISTED-COIN P2P PLATFORM VAULT
  // ============================================================================

  /**
   * Delisted coins are settled through the platform treasury vault instead of
   * a direct wallet-to-wallet transfer. The vault is keyed by token id.
   */
  public static getP2PPlatformVault(): Record<string, number> {
    return this.getItem<Record<string, number>>('p2p_platform_vault', {});
  }

  public static saveP2PPlatformVault(vault: Record<string, number>): void {
    this.setItem('p2p_platform_vault', vault);
  }

  public static adjustP2PPlatformVault(tokenId: string, delta: number): Record<string, number> {
    const vault = this.getP2PPlatformVault();
    vault[tokenId] = Math.max(0, Number(((vault[tokenId] || 0) + delta).toFixed(8)));
    this.saveP2PPlatformVault(vault);
    void ServerSync.adjustP2PVault(tokenId, delta);
    return vault;
  }

  // ============================================================================
  // ON-CHAIN DEPOSIT CHECKPOINTS + CREDITED TX REGISTRY
  // ============================================================================

  /** Last seen on-chain raw balance per wallet/network/token (as a string). */
  public static getChainCheckpoints(): Record<string, string> {
    return this.getItem<Record<string, string>>('chain_checkpoints', {});
  }

  public static saveChainCheckpoints(checkpoints: Record<string, string>): void {
    this.setItem('chain_checkpoints', checkpoints);
  }

  /** Transaction hashes already credited, so a deposit cannot be credited twice. */
  public static getCreditedDeposits(): Record<string, number> {
    return this.getItem<Record<string, number>>('credited_deposits', {});
  }

  public static markDepositCredited(hash: string): void {
    const credited = this.getCreditedDeposits();
    credited[hash.toLowerCase()] = Date.now();
    this.setItem('credited_deposits', credited);
  }

  // Active Network
  public static getCustomNetworks(): BlockchainNetwork[] {
    const list = this.getItem<BlockchainNetwork[]>('custom_networks', []);
    return Array.isArray(list) ? list : [];
  }

  public static saveCustomNetworks(networks: BlockchainNetwork[]): void {
    this.setItem('custom_networks', networks);
  }

  public static addCustomNetwork(network: BlockchainNetwork): BlockchainNetwork[] {
    const list = this.getCustomNetworks();
    const idx = list.findIndex((n) => n.id === network.id);
    if (idx === -1) list.push(network);
    else list[idx] = network;
    this.saveCustomNetworks(list);
    return this.getAllNetworks();
  }

  /** Default networks + any user-added chains (MetaMask-style "Add Chain"). */
  public static getAllNetworks(): BlockchainNetwork[] {
    const defaults = NETWORKS.map((n) => ({ ...n }));
    const custom = this.getCustomNetworks().filter(
      (n) => n && n.id && !defaults.some((d) => d.id === n.id)
    );
    return [...defaults, ...custom];
  }

  public static getActiveNetwork(): BlockchainNetwork {
    const netId = this.getItem<string>('active_network_id', 'dcoine');
    return this.getAllNetworks().find((n) => n.id === netId) || NETWORKS[0];
  }

  public static setActiveNetwork(networkId: string): void {
    this.setItem('active_network_id', networkId);
  }

  // Tokens (All initial balances 0, live prices fetched from market API)
  public static getTokens(): TokenItem[] {
    const list = this.getItem<TokenItem[]>('tokens_list', INITIAL_TOKENS);
    const byId = new Map<string, TokenItem>((list || []).map((t) => [t.id, t]));
    let migrated = false;

    // Keep existing users up to date with newly supported assets (e.g. SDA)
    // without ever touching their real balances.
    for (const token of INITIAL_TOKENS) {
      if (!byId.has(token.id)) {
        byId.set(token.id, { ...token });
        migrated = true;
      }
    }
    const btc = byId.get('btc');
    if (btc && btc.symbol !== 'BTC') {
      byId.set('btc', { ...btc, symbol: 'BTC', name: 'Bitcoin' });
      migrated = true;
    }

    const merged = Array.from(byId.values()).map((token) => {
      const withDefaults: TokenItem = {
        ...token,
        listingStatus: token.listingStatus ?? (token.id === 'sda' ? 'delisted' : 'active'),
        platformSellPriceUsd: token.platformSellPriceUsd ?? 0,
        platformBuyPriceUsd: token.platformBuyPriceUsd ?? 0,
        purchaseLimitUsd: token.purchaseLimitUsd ?? 0,
      };
      return withTokenIcon(withDefaults);
    });
    if (migrated) this.setItem('tokens_list', merged);

    // DCOIN has no public market price until minting & public listing. Never show a fake conversion rate.
    return merged.map((t) =>
      t.id === 'dcoin' ? { ...t, priceUsd: 0, change24h: 0 } : t
    );
  }

  public static saveTokens(tokens: TokenItem[]): void {
    // Balances are authoritative in public.user_balances. This only updates the
    // in-memory view; every value-moving action writes through a server RPC.
    this.setItem('tokens_list', tokens);
  }

  // ============================================================================
  // KYC SUBMISSIONS (User self-verification + Admin approval)
  // ============================================================================

  public static getKycApplications(): KycApplication[] {
    return this.getItem<KycApplication[]>('kyc_applications', []);
  }

  public static saveKycApplications(applications: KycApplication[]): void {
    this.setItem('kyc_applications', applications);
  }

  public static submitKycApplication(
    payload: Omit<KycApplication, 'id' | 'status' | 'submittedAt'>
  ): { application: KycApplication; user: UserProfile | null } {
    const application: KycApplication = {
      ...payload,
      id: `kyc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      status: 'pending',
      submittedAt: Date.now(),
    };

    const list = this.getKycApplications().filter((a) => a.userId !== payload.userId);
    this.saveKycApplications([application, ...list]);

    let updatedUser: UserProfile | null = null;
    const registry = this.getUsersRegistry();
    const nextRegistry = registry.map((u) => {
      if (u.id !== payload.userId) return u;
      updatedUser = { ...u, kycStatus: 'pending' };
      return updatedUser;
    });
    this.saveUsersRegistry(nextRegistry);

    const active = this.getUser();
    if (active && active.id === payload.userId) {
      updatedUser = { ...active, kycStatus: 'pending' };
      this.saveUser(updatedUser);
    }
    return { application, user: updatedUser };
  }

  public static reviewKycApplication(
    applicationId: string,
    status: 'approved' | 'rejected',
    reviewedBy: string,
    rejectionReason?: string,
    adminNotes?: string
  ): KycApplication | null {
    let reviewed: KycApplication | null = null;
    const list = this.getKycApplications().map((app) => {
      if (app.id !== applicationId) return app;
      reviewed = {
        ...app,
        status,
        reviewedAt: Date.now(),
        reviewedBy,
        rejectionReason: status === 'rejected' ? rejectionReason || 'Verification details could not be confirmed.' : undefined,
        adminNotes,
      };
      return reviewed;
    });
    this.saveKycApplications(list);
    if (!reviewed) return null;

    const nextKyc: UserProfile['kycStatus'] = status === 'approved' ? 'verified' : 'unverified';
    const registry = this.getUsersRegistry().map((u) =>
      u.id === (reviewed as KycApplication).userId ? { ...u, kycStatus: nextKyc } : u
    );
    this.saveUsersRegistry(registry);

    const active = this.getUser();
    if (active && active.id === (reviewed as KycApplication).userId) {
      this.saveUser({ ...active, kycStatus: nextKyc });
    }
    return reviewed;
  }

  // ============================================================================
  // PLATFORM TOKEN LEDGER (Delisted-token buy/sell pricing, limits & proceeds)
  // ============================================================================

  public static getPlatformTokenStats(): Record<string, PlatformTokenStat> {
    return this.getItem<Record<string, PlatformTokenStat>>('platform_token_stats', {});
  }

  public static savePlatformTokenStats(stats: Record<string, PlatformTokenStat>): void {
    this.setItem('platform_token_stats', stats);
  }

  public static incrementPlatformTokenStat(
    tokenId: string,
    soldUsd: number,
    boughtUsd: number
  ): PlatformTokenStat {
    const stats = this.getPlatformTokenStats();
    const current = stats[tokenId] || { tokenId, soldUsd: 0, boughtUsd: 0, lastUpdated: 0 };
    const next: PlatformTokenStat = {
      tokenId,
      soldUsd: Number((current.soldUsd + Math.max(0, soldUsd)).toFixed(8)),
      boughtUsd: Number((current.boughtUsd + Math.max(0, boughtUsd)).toFixed(8)),
      lastUpdated: Date.now(),
    };
    this.savePlatformTokenStats({ ...stats, [tokenId]: next });
    return next;
  }

  public static getPlatformSwapLedger(): PlatformSwapLedgerEntry[] {
    return this.getItem<PlatformSwapLedgerEntry[]>('platform_swap_ledger', []);
  }

  public static addPlatformSwapLedgerEntry(entry: PlatformSwapLedgerEntry): void {
    const list = this.getPlatformSwapLedger();
    this.setItem('platform_swap_ledger', [entry, ...list].slice(0, 500));
  }

  /** Add or update a single token without dropping other holdings. */
  public static addToken(token: TokenItem): TokenItem[] {
    const list = this.getTokens();
    const idx = list.findIndex(
      (t) => t.id === token.id || (t.symbol === token.symbol && t.network === token.network)
    );
    if (idx >= 0) {
      list[idx] = {
        ...list[idx],
        ...token,
        balance: list[idx].balance,
        lockedBalance: list[idx].lockedBalance ?? token.lockedBalance ?? 0,
      };
    } else {
      list.push(token);
    }
    this.saveTokens(list);
    return list;
  }


  // ============================================================================
  // MINING SESSION (Zero Demo Mined Lifetime)
  // ============================================================================

  public static getMiningSession(): MiningSession {
    const defaultSession: MiningSession = {
      isActive: false,
      startTime: null,
      endTime: null,
      baseRatePerHour: parseFloat((1 / 24).toFixed(6)), // 24h = 1 DC
      boostMultiplier: 1.0,
      currentSessionMined: 0,
      totalMinedLifetime: 0.0,
      lastClaimTime: null,
      consecutiveDays: 0,
      referralRatePerActiveRef: parseFloat((0.1 / 24).toFixed(6)),
      lockedMinedBalance: 0.0,
      boostClicks: 0,
    };
    return this.getItem<MiningSession>('mining_session', defaultSession);
  }

  public static saveMiningSession(session: MiningSession): void {
    this.setItem('mining_session', session);
    const user = this.getUser();
    if (user) void ServerSync.pushMiningSession(user.id, session);
  }

  // ============================================================================
  // REFERRALS (Linked to active user)
  // ============================================================================

  public static getReferees(): Referee[] {
    const user = this.getUser();
    if (!user) return [];
    // Read from user in registry
    const registry = this.getUsersRegistry();
    const liveUser = registry.find((u) => u.id === user.id);
    return liveUser?.referees || user.referees || [];
  }

  public static saveReferees(referees: Referee[]): void {
    const user = this.getUser();
    if (user) {
      user.referees = referees;
      this.saveUser(user);
    }
  }

  // ============================================================================
  // P2P ORDERS & TRADES
  // ============================================================================

  public static getP2POrders(): P2POrder[] {
    const list = this.getItem<P2POrder[]>('p2p_orders', []);
    // Strip legacy demo orders everywhere
    const cleaned = (list || []).filter((o) => !o.id.startsWith('ord_p2p_'));
    if (cleaned.length !== (list || []).length) {
      this.setItem('p2p_orders', cleaned);
    }
    return cleaned;
  }

  public static saveP2POrders(orders: P2POrder[]): void {
    this.setItem('p2p_orders', orders);
    const user = this.getUser();
    if (user) {
      // Persist only ads owned by the signed-in user (RLS is per-user).
      orders
        .filter((o) => o.userId === user.id)
        .slice(0, 50)
        .forEach((o) => void ServerSync.pushP2POrder(user.id, o));
    }
  }

  public static addP2POrder(order: P2POrder): void {
    const list = this.getP2POrders();
    list.unshift(order);
    this.saveP2POrders(list);
  }

  public static updateP2POrder(updated: P2POrder): void {
    const list = this.getP2POrders();
    const idx = list.findIndex((o) => o.id === updated.id);
    if (idx !== -1) {
      list[idx] = updated;
      this.saveP2POrders(list);
    }
  }

  public static deleteP2POrder(orderId: string): void {
    const list = this.getP2POrders();
    const filtered = list.filter((o) => o.id !== orderId);
    this.saveP2POrders(filtered);
  }

  public static getP2PTrades(): P2PTrade[] {
    return this.getItem<P2PTrade[]>('p2p_trades', []);
  }

  public static saveP2PTrades(trades: P2PTrade[]): void {
    this.setItem('p2p_trades', trades);
    const user = this.getUser();
    if (user) {
      trades
        .filter((t) => t.buyerId === user.id || t.sellerId === user.id)
        .slice(0, 50)
        .forEach((t) => void ServerSync.pushP2PTrade(user.id, t));
    }
  }

  /** Escrow funding balances, keyed by token id so USDT variants stay separate. */
  public static getP2PBalances(userId?: string): Record<string, number> {
    const uid = userId || this.getUser()?.id;
    if (!uid) return {};
    const all = this.getItem<Record<string, Record<string, number>>>('p2p_balances', {});
    const own = all[uid];
    return own && typeof own === 'object' ? own : {};
  }

  /**
   * Replace the cached P2P escrow view. Hydration uses this; value moves go
   * through BalanceService.p2pMoveToEscrow / p2pMoveFromEscrow so the ledger and
   * escrow stay in sync on the server.
   */
  public static setP2PBalances(balances: Record<string, number>, userId?: string): void {
    const uid = userId || this.getUser()?.id;
    if (!uid) return;
    const all = this.getItem<Record<string, Record<string, number>>>('p2p_balances', {});
    all[uid] = balances;
    this.setItem('p2p_balances', all);
  }

  /** @deprecated Use BalanceService.p2pMoveToEscrow / p2pMoveFromEscrow. */
  public static saveP2PBalances(balances: Record<string, number>, userId?: string): void {
    this.setP2PBalances(balances, userId);
  }

  // ============================================================================
  // MERCHANT APPLICATIONS (real pending / approved / rejected workflow)
  // ============================================================================

  public static getMerchantApplications(): MerchantApplication[] {
    const list = this.getItem<MerchantApplication[]>('merchant_applications', []);
    return Array.isArray(list) ? list : [];
  }

  public static saveMerchantApplications(apps: MerchantApplication[]): void {
    this.setItem('merchant_applications', apps);
    const user = this.getUser();
    if (user?.role === 'admin') return;
    if (user) {
      const own = apps.filter((a) => a.userId === user.id);
      own.slice(0, 5).forEach((a) => void ServerSync.pushMerchantApplication(user.id, a));
    }
  }

  public static getMerchantApplicationForUser(userId: string): MerchantApplication | null {
    const own = this.getMerchantApplications()
      .filter((a) => a.userId === userId)
      .sort((a, b) => b.submittedAt - a.submittedAt);
    return own[0] || null;
  }

  public static upsertMerchantApplication(app: MerchantApplication): MerchantApplication[] {
    const list = this.getMerchantApplications();
    const idx = list.findIndex((a) => a.id === app.id);
    if (idx >= 0) list[idx] = app;
    else list.unshift(app);
    this.saveMerchantApplications(list);
    return list;
  }

  public static updateMerchantApplicationStatus(
    id: string,
    status: MerchantApplicationStatus,
    adminNotes?: string,
    reviewedBy?: string
  ): MerchantApplication[] {
    const list = this.getMerchantApplications().map((a) =>
      a.id === id
        ? {
            ...a,
            status,
            adminNotes: adminNotes ?? a.adminNotes,
            reviewedBy: reviewedBy ?? a.reviewedBy,
            reviewedAt: Date.now(),
          }
        : a
    );
    this.setItem('merchant_applications', list);
    return list;
  }

  // ============================================================================
  // TRANSACTIONS
  // ============================================================================

  public static getTransactions(): TransactionRecord[] {
    const list = this.getItem<TransactionRecord[]>('transactions_history', []);
    // Strip legacy demo transactions (tx_01..tx_08) from existing browsers
    const cleaned = (list || []).filter((tx) => !/^tx_0[1-8]$/.test(tx.id));
    if (cleaned.length !== (list || []).length) {
      this.setItem('transactions_history', cleaned);
    }
    return cleaned;
  }

  public static saveTransactions(txs: TransactionRecord[]): void {
    this.setItem('transactions_history', txs);
    const user = this.getUser();
    if (user) void ServerSync.pushTransactions(user.id, txs);
  }

  public static addTransaction(tx: TransactionRecord): void {
    const list = this.getTransactions();
    list.unshift(tx);
    this.setItem('transactions_history', list);
    const user = this.getUser();
    if (user) {
      // Persist the new ledger entry immediately so swaps/withdrawals/mining
      // claims are never only present in the browser cache.
      void ServerSync.pushTransactions(user.id, list);
      void ServerSync.pushActivity(user.id, {
        actionType: tx.type,
        title: `${tx.type.replace('_', ' ')} · ${tx.amount} ${tx.symbol}`,
        metadata: {
          symbol: tx.symbol,
          amount: tx.amount,
          network: tx.network,
          chain: tx.chain || tx.network,
          hash: tx.hash,
          status: tx.status,
          memo: tx.memo || null,
          note: tx.note || null,
          transactionId: tx.id,
        },
      });
    }
  }

  /** Record a product activity for the signed-in user (server + no local bloat). */
  public static logActivity(
    actionType: string,
    title: string,
    metadata?: Record<string, unknown>
  ): void {
    const user = this.getUser();
    if (!user) return;
    void ServerSync.pushActivity(user.id, { actionType, title, metadata });
  }

  // ============================================================================
  // REVENUE & EARNINGS
  // ============================================================================

  public static getRevenueRecords(): RevenueRecord[] {
    const list = this.getItem<RevenueRecord[]>('revenue_records', []);
    // Strip legacy demo revenue records (rev_01..rev_06)
    const cleaned = (list || []).filter((r) => !/^rev_0[1-9]$/.test(r.id));
    if (cleaned.length !== (list || []).length) {
      this.setItem('revenue_records', cleaned);
    }
    return cleaned;
  }

  public static saveRevenueRecords(records: RevenueRecord[]): void {
    this.setItem('revenue_records', records);
  }

  public static addRevenueRecord(record: RevenueRecord): void {
    const list = this.getRevenueRecords();
    list.unshift(record);
    this.saveRevenueRecords(list);
  }

  // ============================================================================
  // FULL SITE SETTINGS & INTEGRATIONS & ADMIN PROFILE
  // ============================================================================

  public static getSiteSettings(): FullSiteSettings {
    const settings = this.getItem<FullSiteSettings>('full_site_settings', DEFAULT_SITE_SETTINGS);
    let dirty = false;
    if (settings.supportPhone === '+1 (888) 326-4631') {
      settings.supportPhone = '';
      dirty = true;
    }
    if (settings.treasuryWalletAddress === '0x9fa4b2e817c6e0018a99cde3194a02be9761e05a8d90') {
      settings.treasuryWalletAddress = '';
      dirty = true;
    }
    if (dirty) this.setItem('full_site_settings', settings);
    return settings;
  }

  public static saveSiteSettings(settings: FullSiteSettings): void {
    this.setItem('full_site_settings', settings);
  }

  /** Restore the factory configuration (shared by every admin device). */
  public static resetSiteSettings(): FullSiteSettings {
    const defaults: FullSiteSettings = { ...DEFAULT_SITE_SETTINGS };
    this.setItem('full_site_settings', defaults);
    return defaults;
  }

  /** Admin-defined key/value rows for the Global Platform Settings tab. */
  public static getAdminCustomSettings(): AdminCustomSetting[] {
    const list = this.getItem<AdminCustomSetting[]>('admin_custom_settings', []);
    return Array.isArray(list) ? list : [];
  }

  public static saveAdminCustomSettings(list: AdminCustomSetting[]): void {
    this.setItem('admin_custom_settings', list);
  }

  public static getIntegrationSettings(): IntegrationSettings {
    const settings = this.getItem<IntegrationSettings>('integration_settings', DEFAULT_INTEGRATION_SETTINGS);
    const FAKE_KEYS = new Set([
      'AIzaSyDcoine_SampleLiveIntegrationKey_99182',
      'ETH_SCAN_7A88B92K119Q',
      'BSC_SCAN_8192X0192',
      'CG-PRO_99824X88A10',
      'whsec_99a8b1c4e7f80dcoine2026',
    ]);
    let dirty = false;
    for (const key of ['geminiApiKey', 'etherscanApiKey', 'bscscanApiKey', 'coinGeckoApiKey', 'webhookSecret'] as const) {
      if (settings[key] && FAKE_KEYS.has(settings[key])) {
        settings[key] = '';
        dirty = true;
      }
    }
    if (settings.simulatedAdsRevenueUsd === 1420.5) {
      settings.simulatedAdsRevenueUsd = 0;
      dirty = true;
    }
    if (dirty) this.setItem('integration_settings', settings);
    return settings;
  }

  public static saveIntegrationSettings(settings: IntegrationSettings): void {
    this.setItem('integration_settings', settings);
  }

  public static DEFAULT_ADMIN_AVATAR_PRESETS: string[] = [];

  public static getAdminAvatarPresets(): string[] {
    return this.getItem<string[]>('admin_avatar_presets', this.DEFAULT_ADMIN_AVATAR_PRESETS);
  }

  public static saveAdminAvatarPresets(presets: string[]): void {
    this.setItem('admin_avatar_presets', presets);
  }

  public static getAdminProfileSettings(): AdminProfileSettings {
    const profile = this.getItem<AdminProfileSettings>('admin_profile_settings', DEFAULT_ADMIN_PROFILE);
    let dirty = false;
    if (profile.phone === '+1 (415) 890-2341') {
      profile.phone = '';
      dirty = true;
    }
    if (profile.country === 'United States') {
      profile.country = '';
      dirty = true;
    }
    if (/unsplash\.com/i.test(profile.avatarUrl || '')) {
      profile.avatarUrl = '';
      dirty = true;
    }
    if (profile.twoFactorSecret === 'JBSWY3DPEHPK3PXP') {
      profile.twoFactorSecret = '';
      dirty = true;
    }
    if (dirty) this.setItem('admin_profile_settings', profile);
    return profile;
  }

  public static saveAdminProfileSettings(profile: AdminProfileSettings): void {
    this.setItem('admin_profile_settings', profile);
  }

  // News (live feed only - no fabricated demo articles)
  public static getNews(): NewsArticle[] {
    const list = this.getItem<NewsArticle[]>('crypto_news', []);
    // Strip the old demo articles (news-1..news-5) from existing browsers
    const cleaned = (list || []).filter((a) => !/^news-[1-5]$/.test(a.id));
    if (cleaned.length !== (list || []).length) {
      this.setItem('crypto_news', cleaned);
    }
    return cleaned;
  }

  public static saveNews(news: NewsArticle[]): void {
    this.setItem('crypto_news', news);
  }

  // DApps (only admin-added listings; legacy seeded entries are stripped)
  public static getDApps(): DAppItem[] {
    const list = this.getItem<DAppItem[]>('dapps_list', INITIAL_DAPPS);
    const LEGACY_IDS = new Set([
      'dapp-dcoine-stake',
      'dapp-uniswap',
      'dapp-pancakeswap',
      'dapp-aave',
      'dapp-opensea',
    ]);
    const cleaned = (list || []).filter(
      (d) => !LEGACY_IDS.has(d.id) && !/24\.5%|APY yield/i.test(d.description || '')
    );
    if (cleaned.length !== (list || []).length) {
      this.setItem('dapps_list', cleaned);
    }
    return cleaned;
  }

  // Admin Settings
  public static DEFAULT_SWAP_CONFIG: SwapConfig = {
    enabled: true,
    maintenanceMessage: 'DEX Liquidity Swap is temporarily paused for protocol upgrade. Please check back shortly.',
    announcementBanner: 'Swap supported tokens with configurable slippage and price-impact protection.',
    allowCustomTokens: true,
    defaultFromToken: 'DCOIN',
    defaultToToken: 'USDT',
    protocolFeePercent: 0.15,
    feeCollectorAddress: '',
    routerName: 'Dcoine Multi-Hop Auto Router',
    routerContractAddress: '0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D',
    factoryContractAddress: '0x5C69bEe701ef814a2B6a3EDD4B1652CB9cc5aA6f',
    estimatedGasFee: '< $0.05',
    gasLimit: 250000,
    defaultSlippage: 0.5,
    slippagePresets: [0.1, 0.5, 1.0, 2.5],
    minSwapAmountUsd: 5.0,
    maxSwapAmountUsd: 50000.0,
    priceImpactWarningPercent: 5.0,
    supportedNetworks: ['dcoine', 'ethereum', 'bsc', 'solana', 'polygon', 'arbitrum', 'base'],
  };

  public static getAdminSettings(): AdminSettings {
    const defaultSettings: AdminSettings = {
      apiKeys: {
        rpcDcoineEndpoint: '',
        etherscanApiKey: '',
        coinGeckoApiKey: '',
        supabaseProjectUrl: '',
        supabaseAnonKey: '',
        bscscanApiKey: '',
        customWebhookSecret: '',
      },
      seo: {
        googleSearchConsoleTag: '',
        googleAnalyticsId: '',
        googleTagManagerId: '',
        facebookPixelId: '',
        googleDomainVerification: '',
        customMetaKeywords: '',
      },
      emails: [],
      miningConfig: {
        baseRatePerHour: 1.0,
        sessionDurationHours: 24,
        referralBonusPercent: 10,
        minWithdrawalDcoin: 10.0,
      },
      pages: [
        {
          id: 'page-terms',
          slug: 'terms',
          title: 'Terms of Service & Escrow Rules',
          content: 'Dcoine decentralized protocol provides non-custodial smart contracts. Users are solely responsible for safeguarding seed phrases and private keys. All P2P marketplace trades are protected by automated lock contracts until fiat payment is acknowledged.',
          isPublished: true,
          updatedAt: Date.now() - 86400000 * 5,
        },
        {
          id: 'page-privacy',
          slug: 'privacy',
          title: 'Decentralized Privacy Policy',
          content: 'No centralized personal tracking or IP profiling is executed on-chain. Zero-knowledge authentication and encrypted client-side storage guarantee complete self-sovereignty.',
          isPublished: true,
          updatedAt: Date.now() - 86400000 * 5,
        },
      ],
      swapConfig: this.DEFAULT_SWAP_CONFIG,
    };
    const loaded = this.getItem<AdminSettings>('admin_settings', defaultSettings);
    if (!loaded.swapConfig) {
      loaded.swapConfig = this.DEFAULT_SWAP_CONFIG;
    }
    let dirty = false;
    const fakeKeyValues = new Set([
      'https://rpc.dcoine.network/v1/mainnet',
      'ETH_SCAN_7A88B92K119Q',
      'CG-PRO_99824X88A10',
      'https://dcoine-db.supabase.co',
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
      'BSC_SCAN_8192X0192',
      'whsec_99a8b1c4e7f80',
    ]);
    for (const key of Object.keys(loaded.apiKeys || {}) as Array<keyof AdminSettings['apiKeys']>) {
      if (loaded.apiKeys[key] && fakeKeyValues.has(loaded.apiKeys[key])) {
        loaded.apiKeys[key] = '';
        dirty = true;
      }
    }
    const fakeSeo = new Set([
      'google-site-verification=dcoine_7F819A0192X881',
      'G-DCOINE9988',
      'GTM-DCOINE1',
      'fbq_9918273645',
      'google-domain-verification=dcoine.network',
    ]);
    for (const key of Object.keys(loaded.seo || {}) as Array<keyof AdminSettings['seo']>) {
      if (loaded.seo[key] && fakeSeo.has(loaded.seo[key])) {
        loaded.seo[key] = '';
        dirty = true;
      }
    }
    if ((loaded.emails || []).some((e) => e.id === 'email-1')) {
      loaded.emails = (loaded.emails || []).filter((e) => e.id !== 'email-1');
      dirty = true;
    }
    if (dirty) this.setItem('admin_settings', loaded);
    return loaded;
  }

  public static saveAdminSettings(settings: AdminSettings): void {
    this.setItem('admin_settings', settings);
  }

  public static getSwapConfig(): SwapConfig {
    return this.getAdminSettings().swapConfig || this.DEFAULT_SWAP_CONFIG;
  }

  public static saveSwapConfig(config: SwapConfig): void {
    const current = this.getAdminSettings();
    current.swapConfig = config;
    this.saveAdminSettings(current);
  }

  // ============================================================================
  // ANNOUNCEMENTS & TICKER BAR
  // ============================================================================

  private static DEFAULT_ANNOUNCEMENTS: AnnouncementItem[] = [
    {
      id: 'ann-mining',
      text: 'Cloud mining is live. Every active user accrues DCOIN over a 24h session; referral invites add hashrate.',
      linkText: 'Start Mining',
      linkUrl: 'mining',
      type: 'reward',
      isActive: true,
      priority: 1,
      createdAt: Date.now() - 86400000,
    },
    {
      id: 'ann-p2p',
      text: 'The P2P marketplace uses escrow contracts that hold funds until the trade is confirmed by both sides.',
      linkText: 'Explore P2P',
      linkUrl: 'p2p',
      type: 'info',
      isActive: true,
      priority: 2,
      createdAt: Date.now() - 86400000 * 2,
    },
    {
      id: 'ann-swap',
      text: 'DEX swap routes supported networks through liquidity pools with adjustable slippage.',
      linkText: 'Swap Coins',
      linkUrl: 'swap',
      type: 'info',
      isActive: true,
      priority: 3,
      createdAt: Date.now() - 86400000 * 3,
    },
  ];

  private static DEFAULT_ANNOUNCEMENT_SETTINGS: AnnouncementSettings = {
    isPublished: true,
    speedSeconds: 55,
    allowDismiss: true,
  };

  public static getAnnouncements(): AnnouncementItem[] {
    const list = this.getItem<AnnouncementItem[]>('announcements_list', this.DEFAULT_ANNOUNCEMENTS);
    // Drop legacy seeded announcements that carried unverifiable marketing claims.
    const legacyIds = new Set(['ann-1', 'ann-2', 'ann-3']);
    const cleaned = list.filter((a) => !legacyIds.has(a.id));
    return cleaned.length > 0 ? cleaned : this.DEFAULT_ANNOUNCEMENTS;
  }

  public static saveAnnouncements(list: AnnouncementItem[]): void {
    this.setItem('announcements_list', list);
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel('dcoine_announcements_bus');
        bc.postMessage({ type: 'ANNOUNCEMENTS_UPDATED', payload: list });
        setTimeout(() => bc.close(), 100);
      }
    } catch {}
  }

  public static getAnnouncementSettings(): AnnouncementSettings {
    const settings = this.getItem<AnnouncementSettings>('announcement_settings', this.DEFAULT_ANNOUNCEMENT_SETTINGS);
    if (settings && (!settings.speedSeconds || settings.speedSeconds < 40)) {
      settings.speedSeconds = 55;
      this.setItem('announcement_settings', settings);
    }
    return settings;
  }

  public static saveAnnouncementSettings(settings: AnnouncementSettings): void {
    this.setItem('announcement_settings', settings);
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel('dcoine_announcements_bus');
        bc.postMessage({ type: 'ANNOUNCEMENT_SETTINGS_UPDATED', payload: settings });
        setTimeout(() => bc.close(), 100);
      }
    } catch {}
  }

  // ============================================================================
  // NOTIFICATIONS (User & Admin)
  // ============================================================================

  // Notifications start empty; only real events populate this list.
  private static DEFAULT_NOTIFICATIONS: AppNotification[] = [];

  public static getNotifications(): AppNotification[] {
    return this.getItem<AppNotification[]>('notifications_list', []);
  }

  public static saveNotifications(list: AppNotification[]): void {
    this.setItem('notifications_list', list);
    const user = this.getUser();
    if (user) {
      // Pass the tombstones so only explicitly cleared rows are deleted.
      const removed = this.getClearedNotificationIds(user.id);
      void ServerSync.pushNotifications(user.id, list, removed);
    }
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel('dcoine_notifications_bus');
        bc.postMessage({ type: 'NOTIFICATIONS_UPDATED', payload: list });
        setTimeout(() => bc.close(), 100);
      }
    } catch {}
  }

  public static addNotification(notif: Omit<AppNotification, 'id' | 'createdAt'>): void {
    const list = this.getNotifications();
    const newNotif: AppNotification = {
      ...notif,
      id: `notif-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      createdAt: Date.now(),
    };
    this.saveNotifications([newNotif, ...list]);
  }

  /**
   * Tombstones for notifications the user cleared locally. Server broadcasts
   * (user_id = null) cannot be deleted by RLS, so remembering their ids stops
   * them from reappearing on the next refresh.
   */
  public static getClearedNotificationIds(userId?: string): string[] {
    const id = userId || this.getUser()?.id || 'guest';
    return this.getItem<string[]>(`cleared_notification_ids_${id}`, []);
  }

  public static addClearedNotificationIds(ids: string[], userId?: string): void {
    if (ids.length === 0) return;
    const id = userId || this.getUser()?.id || 'guest';
    const merged = Array.from(new Set([...this.getClearedNotificationIds(id), ...ids]));
    this.setItem(`cleared_notification_ids_${id}`, merged.slice(-1000));
  }

  // ============================================================================
  // PLATFORM COMMISSION & FEE ENGINE (P2P, Swap, Buy, Sell)
  // ============================================================================

  private static DEFAULT_COMMISSION_CONFIG: PlatformCommissionConfig = {
    isPublished: true,
    p2pBuyRatePercent: 0.1,
    p2pSellRatePercent: 0.2,
    swapBuyRatePercent: 0.15,
    swapSellRatePercent: 0.15,
    treasuryWalletAddress: '',
    discountTokenSymbol: 'DCOIN',
    discountPercent: 25,
    rules: [
      {
        id: 'rule-std-global',
        name: 'Standard User Tier (Global)',
        category: 'all',
        buyRatePercent: 0.1,
        sellRatePercent: 0.2,
        minFeeUsd: 0.05,
        fixedFeeUsd: 0.0,
        description: 'Standard platform commission for retail trades and decentralized swaps across all chains.',
        isActive: true,
        isDefault: true,
        createdAt: Date.now() - 86400000 * 10,
      },
      {
        id: 'rule-merchant-p2p',
        name: 'Verified Merchant Tier (P2P)',
        category: 'p2p',
        buyRatePercent: 0.05,
        sellRatePercent: 0.1,
        minFeeUsd: 0.02,
        fixedFeeUsd: 0.0,
        description: 'Preferred low commission for verified merchants maintaining 500+ USDT escrow security pledge.',
        isActive: true,
        isDefault: false,
        createdAt: Date.now() - 86400000 * 8,
      },
    ],
  };

  public static getCommissionConfig(): PlatformCommissionConfig {
    return this.getItem<PlatformCommissionConfig>('commission_config', this.DEFAULT_COMMISSION_CONFIG);
  }

  public static saveCommissionConfig(config: PlatformCommissionConfig): void {
    this.setItem('commission_config', config);
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel('dcoine_commissions_bus');
        bc.postMessage({ type: 'COMMISSIONS_UPDATED', payload: config });
        setTimeout(() => bc.close(), 100);
      }
    } catch {}
  }

  // ============================================================================
  // AUTH / CREATE-ACCOUNT CONTENT (Admin editable sections)
  // ============================================================================

  public static getAuthContentSections(): AuthContentSection[] {
    return this.getItem<AuthContentSection[]>('auth_content_sections', []).sort(
      (a, b) => (a.order ?? 0) - (b.order ?? 0)
    );
  }

  public static saveAuthContentSections(sections: AuthContentSection[]): void {
    this.setItem('auth_content_sections', sections);
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel('dcoine_auth_content_bus');
        bc.postMessage({ type: 'AUTH_CONTENT_UPDATED' });
        setTimeout(() => bc.close(), 100);
      }
    } catch {}
  }

  // ============================================================================
  // CMS CONTENT MANAGEMENT SYSTEM (Hero, FAQs, Articles, Pages)
  // ============================================================================

  private static DEFAULT_HERO_CONTENT: CMSHeroContent = {
    headline: 'Decentralized Non-Custodial Multi-Chain Ecosystem &',
    highlightWord: '24h Cloud Mining',
    subheadline: 'Manage non-custodial wallets, trade through escrow-protected P2P listings, swap supported tokens, and accrue DCOIN with a 24-hour mining cycle.',
    primaryCtaText: 'Start Mining DC Now',
    secondaryCtaText: 'Explore P2P Escrow',
    badgeText: 'Dcoine Platform',
    promoBannerText: 'Cloud mining is live. Start a 24-hour DCOIN mining session from your dashboard.',
    isBannerActive: true,
    stats: [
      { label: 'Mining Cycle', value: '24 Hours' },
      { label: 'Wallet Model', value: 'Non-Custodial' },
      { label: 'P2P Settlement', value: 'Escrow' },
      { label: 'Supported Chains', value: '7' },
    ],
  };

  public static getHeroContent(): CMSHeroContent {
    const hero = this.getItem<CMSHeroContent>('cms_hero_content', this.DEFAULT_HERO_CONTENT);
    // Remove legacy demo marketing stats saved in older local storage.
    const legacyStats = new Set(['148,200+', '$12.4M', '99.98%', '7 Chains']);
    const hasLegacyStats = (hero.stats || []).some((s) => legacyStats.has(s.value));
    if (hasLegacyStats || /audited/i.test(hero.badgeText || '')) {
      return this.DEFAULT_HERO_CONTENT;
    }
    return hero;
  }

  public static saveHeroContent(hero: CMSHeroContent): void {
    this.setItem('cms_hero_content', hero);
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel('dcoine_cms_bus');
        bc.postMessage({ type: 'HERO_UPDATED', payload: hero });
        setTimeout(() => bc.close(), 100);
      }
    } catch {}
  }

  // ============================================================================
  // BRAND ASSETS (logo / favicon / PWA icon) & SITE CHROME (header/footer/social)
  // ============================================================================

  private static DEFAULT_SITE_BRANDING: SiteBranding = {
    siteName: 'Dcoine',
    tagline: 'Decentralized Coin Ecosystem',
    logoUrl: '/logo.png',
    faviconUrl: '/favicon.png',
    pwaIconUrl: '/pwa-any-192x192.png',
    miningCoinImageUrl: '/logo.png',
    authCoinImageUrl: '/logo.png',
    qrCenterLogoUrl: '/logo.png',
    coinSelectorLogoUrl: '/logo.png',
    authPageLogoUrl: '/logo.png',
    emailLogoUrl: '/logo.png',
  };

  public static readonly DEFAULT_MINING_ASSISTANT_LAYOUT = [
    'hero',
    'prize',
    'usage',
    'plans',
    'payment',
    'activations',
  ];

  private static DEFAULT_MINING_ASSISTANT_SETTINGS: MiningAssistantSettings = {
    enabled: true,
    network: 'bsc',
    networkLabel: 'BNB Smart Chain (BEP20)',
    tokenSymbol: 'USDT',
    tokenContract: '0x55d398326f99059ff775485246999027b3197955',
    tokenDecimals: 18,
    payAddress: '0x0bd4bBB7D8B862E82DF4B75109CcAC2E5463B292',
    minConfirmations: 1,
    headline: 'Mining Assistant',
    tagline: 'The assistant claims your DCOIN and restarts mining every day, automatically.',
    ctaLabel: 'Get Mining Assistant',
    instructions:
      'Send the exact USDT amount on BNB Smart Chain (BEP20) to the address shown, then paste the transaction hash. Activation is automatic once the transfer is confirmed.',
    pageHeaderLabel: 'MINING ASSISTANT',
    pageHeaderTitle: 'Mining Assistant',
    pageHeaderSubtitle: 'Put your daily DCOIN claims and mining restarts on autopilot.',
    heroBadge: 'Paid auto-claim service',
    heroImageUrl: '',
    heroCtaLabel: 'Choose a plan',
    heroCtaUrl: '#assistant-plans',
    paymentCardTitle: 'Complete your payment',
    paymentCardSubtitle: 'Send USDT (BEP20) and confirm the transaction below.',
    paymentCardImageUrl: '',
    paymentCardFooterNote:
      'Activation is automatic once the transfer is confirmed on BNB Smart Chain.',
    plansTitle: 'Choose your assistant plan',
    plansSubtitle: 'Every plan includes automatic daily claims and mining restarts.',
    prizeSectionTitle: 'Assistant Prize Pool & Winners',
    prizeSectionSubtitle:
      'Stay active for 3 consecutive cycles to enter the lottery prize draw.',
    prizeRulesText:
      'Weekly users must keep the assistant active for 3 consecutive weeks, monthly for 3 consecutive months, and annual for 3 consecutive years. Missing a cycle resets the streak and removes the user from that prize draw.',
    usageSectionTitle: 'Miners using the Assistant',
    usageSectionSubtitle: 'Live count of members with an active Mining Assistant.',
    pageLayout: [
      'hero',
      'prize',
      'usage',
      'plans',
      'payment',
      'activations',
    ],
  };

  private static DEFAULT_SITE_CHROME: SiteChromeSettings = {
    headerLinks: [
      { id: 'header-mining', label: 'Mining', url: 'mining', icon: 'pickaxe', isPublished: true },
      { id: 'header-wallet', label: 'Wallet', url: 'wallet', icon: 'wallet', isPublished: true },
      { id: 'header-p2p', label: 'P2P', url: 'p2p', icon: 'users', isPublished: true },
      { id: 'header-swap', label: 'Swap', url: 'swap', icon: 'repeat', isPublished: true },
    ],
    footerSections: [
      {
        id: 'footer-platform',
        title: 'Platform',
        isPublished: true,
        links: [
          { id: 'footer-mining', label: 'Cloud Mining', url: 'mining', isPublished: true },
          { id: 'footer-wallet', label: 'Wallet', url: 'wallet', isPublished: true },
          { id: 'footer-p2p', label: 'P2P Escrow', url: 'p2p', isPublished: true },
          { id: 'footer-swap', label: 'DEX Swap', url: 'swap', isPublished: true },
        ],
      },
      {
        id: 'footer-company',
        title: 'Company',
        isPublished: true,
        links: [
          { id: 'footer-news', label: 'News', url: 'news', isPublished: true },
          { id: 'footer-explorer', label: 'Explorer', url: 'explorer', isPublished: true },
        ],
      },
    ],
    socialLinks: [
      { id: 'social-x', label: 'X (Twitter)', url: 'https://x.com/', icon: 'twitter', isPublished: true, openInNewTab: true },
      { id: 'social-telegram', label: 'Telegram', url: 'https://t.me/', icon: 'telegram', isPublished: true, openInNewTab: true },
    ],
    footerNote: '© 2026 Dcoine. All rights reserved.',
  };

  public static getSiteBranding(): SiteBranding {
    const stored = this.getItem<Partial<SiteBranding>>('site_branding', {});
    return { ...this.DEFAULT_SITE_BRANDING, ...(stored || {}) };
  }

  public static saveSiteBranding(branding: SiteBranding): void {
    this.setItem('site_branding', branding);
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel('dcoine_branding_bus');
        bc.postMessage({ type: 'BRANDING_UPDATED', payload: branding });
        setTimeout(() => bc.close(), 100);
      }
    } catch {}
  }

  public static getSiteChrome(): SiteChromeSettings {
    const stored = this.getItem<Partial<SiteChromeSettings>>('site_chrome', {});
    return { ...this.DEFAULT_SITE_CHROME, ...(stored || {}) };
  }

  public static saveSiteChrome(chrome: SiteChromeSettings): void {
    this.setItem('site_chrome', chrome);
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel('dcoine_chrome_bus');
        bc.postMessage({ type: 'CHROME_UPDATED', payload: chrome });
        setTimeout(() => bc.close(), 100);
      }
    } catch {}
  }

  /**
   * Mining Assistant configuration (admin-editable). The same JSON key is read
   * by the verify-mining-payment edge function, so the payment address has one
   * source of truth.
   */
  public static normalizeMiningAssistantSettings(
    raw: Partial<MiningAssistantSettings> | null | undefined
  ): MiningAssistantSettings {
    const merged = { ...this.DEFAULT_MINING_ASSISTANT_SETTINGS, ...(raw || {}) };
    const layout = Array.isArray(merged.pageLayout)
      ? merged.pageLayout.filter((key) => typeof key === 'string' && key.trim() !== '')
      : [];
    return {
      ...merged,
      pageLayout: layout.length
        ? Array.from(new Set(layout))
        : [...this.DEFAULT_MINING_ASSISTANT_LAYOUT],
    };
  }

  public static getMiningAssistantSettings(): MiningAssistantSettings {
    const stored = this.getItem<Partial<MiningAssistantSettings>>('mining_assistant_settings', {});
    return this.normalizeMiningAssistantSettings(stored);
  }

  public static saveMiningAssistantSettings(settings: MiningAssistantSettings): void {
    const normalized = this.normalizeMiningAssistantSettings(settings);
    const value = { ...normalized, updatedAt: Date.now() };
    this.setItem('mining_assistant_settings', value);
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel('dcoine_assistant_bus');
        bc.postMessage({ type: 'ASSISTANT_SETTINGS_UPDATED', payload: value });
        setTimeout(() => bc.close(), 100);
      }
    } catch {}
  }

  /* ------------------------------------------------------------------ */
  /* LIQUIDITY POOL PAGE SETTINGS (admin-editable, DB-backed)            */
  /* ------------------------------------------------------------------ */
  public static readonly DEFAULT_POOL_LAYOUT = [
    'hero',
    'stats',
    'pools',
    'bonus',
    'howitworks',
    'rules',
    'positions',
  ];

  private static DEFAULT_POOL_SETTINGS: PoolSettings = {
    enabled: true,
    pageHeaderLabel: 'LIQUIDITY POOLS',
    pageHeaderTitle: 'Liquidity Pool',
    pageHeaderSubtitle: 'Add paired coins, keep them working and earn from platform trading activity.',
    heroBadge: 'Paired-coin liquidity',
    heroTitle: 'Earn with paired-coin liquidity',
    heroImageUrl: '',
    heroCtaLabel: 'Browse pools',
    heroCtaUrl: '#pool-list',
    howItWorksTitle: 'How the pools work',
    howItWorksText:
      'Add two coins of equal USDT value. The platform prices both sides with the live swap rate, so your deposit is always balanced. Earnings accrue while the pool is running and the principal returns when you exit after the minimum staking time.',
    bonusEnabled: true,
    bonusTitle: 'DC bonus pool',
    bonusAmount: '0',
    bonusCurrency: 'DC',
    bonusMinimumStakeUsd: 5,
    bonusRulesText:
      'Join any running pool to qualify. The bonus pool is shared every cycle among active liquidity providers; deeper and longer positions earn a larger share.',
    rulesTitle: 'Pool rules',
    rulesText:
      'Both sides of a pair must carry equal USDT value at the platform swap price. Minimum staking time varies per pool and is shown on each card. Cancelling before the minimum time returns your principal without earnings.',
    pageLayout: [],
    faq: [],
  };

  public static normalizePoolSettings(raw: Partial<PoolSettings> | null | undefined): PoolSettings {
    const merged = { ...this.DEFAULT_POOL_SETTINGS, ...(raw || {}) };
    const layout = Array.isArray(merged.pageLayout)
      ? merged.pageLayout.filter((key) => typeof key === 'string' && key.trim() !== '')
      : [];
    return {
      ...merged,
      pageLayout: layout.length ? Array.from(new Set(layout)) : [...this.DEFAULT_POOL_LAYOUT],
      faq: Array.isArray(merged.faq) ? merged.faq : [],
    };
  }

  public static getPoolSettings(): PoolSettings {
    const stored = this.getItem<Partial<PoolSettings>>('liquidity_pool_settings', {});
    return this.normalizePoolSettings(stored);
  }

  public static savePoolSettings(settings: Partial<PoolSettings>): void {
    const normalized = this.normalizePoolSettings({
      ...this.getPoolSettings(),
      ...settings,
    });
    this.setItem('liquidity_pool_settings', { ...normalized, updatedAt: Date.now() });
  }

  /** Generate a stable id for a CMS-managed link / section. */  public static newChromeId(prefix = 'item'): string {
    return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  }

  public static newSiteLink(label = ''): SiteNavLink {
    return {
      id: this.newChromeId('link'),
      label,
      url: '',
      icon: 'globe',
      isPublished: true,
      openInNewTab: false,
    };
  }

  private static DEFAULT_FAQS: FAQItem[] = [
    {
      id: 'faq-1',
      question: 'How does Dcoine 24h Cloud Mining work?',
      answer: 'Users can activate one cloud mining cycle every 24 hours with zero hardware wear. Mining rewards accumulate in real time based on the active network hashrate and referral multipliers. Claimed DC tokens are credited directly to your non-custodial platform wallet.',
      category: 'mining',
      order: 1,
      isPublished: true,
      updatedAt: Date.now() - 86400000 * 3,
    },
    {
      id: 'faq-2',
      question: 'How does the P2P Escrow protect buyers and sellers?',
      answer: 'When a trade is initiated, the seller crypto is locked by the platform escrow. The seller cannot withdraw or move those funds while the trade is open. Once the buyer pays fiat and the seller confirms receipt, escrow releases the crypto to the buyer.',
      category: 'p2p',
      order: 2,
      isPublished: true,
      updatedAt: Date.now() - 86400000 * 4,
    },
    {
      id: 'faq-3',
      question: 'Are my private keys and seed phrases custodial?',
      answer: 'No. Dcoine is non-custodial. Your recovery seed and private keys are generated and stored only on your device and are never uploaded to Dcoine servers. Keep your device and backups secure.',
      category: 'security',
      order: 3,
      isPublished: true,
      updatedAt: Date.now() - 86400000 * 5,
    },
    {
      id: 'faq-4',
      question: 'What are the DEX Swap fees and supported chains?',
      answer: 'Dcoine Auto-Router supports 7 major blockchains (Dcoine Mainnet, Ethereum, BNB Smart Chain, Solana, Polygon, Arbitrum, Base). Swaps feature deep aggregated liquidity with 0.15% standard protocol fee and automated multi-hop routing.',
      category: 'wallet',
      order: 4,
      isPublished: true,
      updatedAt: Date.now() - 86400000 * 6,
    },
  ];

  public static getFAQs(): FAQItem[] {
    const list = this.getItem<FAQItem[]>('cms_faqs', this.DEFAULT_FAQS);
    const hasLegacyClaims = (list || []).some(
      (f) =>
        /AES-256|custodial smart contract|audited decentralized escrow|zero counterparty risk/i.test(
          f.answer || ''
        )
    );
    if (hasLegacyClaims) return this.DEFAULT_FAQS;
    return list;
  }

  public static saveFAQs(faqs: FAQItem[]): void {
    this.setItem('cms_faqs', faqs);
  }

  public static addFAQ(faq: Omit<FAQItem, 'id' | 'updatedAt'>): FAQItem {
    const list = this.getFAQs();
    const newFaq: FAQItem = {
      ...faq,
      id: `faq-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      updatedAt: Date.now(),
    };
    this.saveFAQs([newFaq, ...list]);
    return newFaq;
  }

  public static updateFAQ(faq: FAQItem): void {
    const list = this.getFAQs();
    const index = list.findIndex((f) => f.id === faq.id);
    if (index !== -1) {
      list[index] = { ...faq, updatedAt: Date.now() };
      this.saveFAQs([...list]);
    }
  }

  public static deleteFAQ(id: string): void {
    const list = this.getFAQs().filter((f) => f.id !== id);
    this.saveFAQs(list);
  }

  public static addNewsArticle(article: Omit<NewsArticle, 'id'>): NewsArticle {
    const list = this.getNews();
    const newArticle: NewsArticle = {
      ...article,
      id: `news-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    };
    this.saveNews([newArticle, ...list]);
    return newArticle;
  }

  public static updateNewsArticle(article: NewsArticle): void {
    const list = this.getNews();
    const idx = list.findIndex((a) => a.id === article.id);
    if (idx !== -1) {
      list[idx] = article;
      this.saveNews([...list]);
    }
  }

  public static deleteNewsArticle(id: string): void {
    const list = this.getNews().filter((a) => a.id !== id);
    this.saveNews(list);
  }

  public static updatePage(pageId: string, title: string, content: string, isPublished: boolean): void {
    const settings = this.getAdminSettings();
    if (!settings.pages) settings.pages = [];
    const idx = settings.pages.findIndex((p) => p.id === pageId || p.slug === pageId);
    if (idx !== -1) {
      settings.pages[idx] = {
        ...settings.pages[idx],
        title,
        content,
        isPublished,
        updatedAt: Date.now(),
      };
    } else {
      settings.pages.push({
        id: pageId,
        slug: pageId,
        title,
        content,
        isPublished,
        updatedAt: Date.now(),
      });
    }
    this.saveAdminSettings(settings);
  }

  // ============================================================================
  // CMS PAGES & BUILDER (Blocks, Text, Image, Video, Layout, Colors, SEO)
  // ============================================================================

  private static DEFAULT_CMS_PAGES: CMSPage[] = [
    {
      id: 'page-terms',
      slug: 'terms',
      title: 'Terms of Service & Escrow Rules',
      subtitle: 'Decentralized Smart Contract Terms & P2P Trading Regulations',
      isPublished: true,
      isSystemPage: true,
      createdAt: Date.now() - 86400000 * 30,
      updatedAt: Date.now() - 86400000 * 2,
      author: 'Legal & Compliance Desk',
      blocks: [
        {
          id: 'b-terms-1',
          type: 'hero',
          heading: 'Decentralized Protocol Terms & Non-Custodial Agreement',
          subheading: 'Please review our smart contract arbitration rules, escrow release conditions, and security safeguards.',
          alignment: 'center',
          containerWidth: 'medium',
          paddingY: 'relaxed',
          bgTheme: 'midnight_gradient',
          accentColor: 'amber',
          hasBorder: true,
        },
        {
          id: 'b-terms-2',
          type: 'text',
          heading: '1. Non-Custodial Protocol Operations',
          text: 'Dcoine operates as a sovereign non-custodial decentralized platform. Users maintain full cryptographic ownership of their private keys and 12-word seed phrases. Dcoine administrators, staff, and smart contract operators cannot access user balances, seize native wallets, or initiate unauthorized transactions on behalf of any participant.',
          alignment: 'left',
          containerWidth: 'medium',
          paddingY: 'normal',
          bgTheme: 'slate_card',
          accentColor: 'amber',
          hasBorder: false,
        },
        {
          id: 'b-terms-3',
          type: 'text',
          heading: '2. P2P Escrow Guarantee & Dispute Arbitration',
          text: 'All fiat-to-crypto trades conducted via the Dcoine P2P Marketplace are protected by automated lock contracts. Crypto assets remain securely locked in the decentralized escrow until the seller confirms fiat receipt. In the event of conflicting claims, verified moderators arbitrate based on signed banking payment advice.',
          alignment: 'left',
          containerWidth: 'medium',
          paddingY: 'normal',
          bgTheme: 'slate_dark',
          accentColor: 'amber',
          hasBorder: true,
        },
      ],
      seo: {
        metaTitle: 'Terms of Service & Escrow Rules | Dcoine Network',
        metaDescription: 'Official terms of service, non-custodial wallet responsibilities, and decentralized P2P escrow arbitration protocol rules for Dcoine users.',
        tags: ['terms', 'escrow rules', 'non-custodial', 'arbitration', 'crypto trading'],
        ogTitle: 'Terms of Service & Escrow Rules – Dcoine Protocol',
        ogDescription: 'Read the official smart contract terms and escrow rules governing the Dcoine decentralized ecosystem.',
        ogImageUrl: 'https://images.unsplash.com/photo-1639762681485-074b7f938ba0?auto=format&fit=crop&w=1200&q=80',
        canonicalUrl: 'https://dcoine.network/terms',
        robotsDirective: 'index, follow',
        schemaType: 'WebPage',
      },
    },
    {
      id: 'page-privacy',
      slug: 'privacy',
      title: 'Decentralized Privacy Policy',
      subtitle: 'Zero-Knowledge Privacy, Local Client Encryption & Data Protection',
      isPublished: true,
      isSystemPage: true,
      createdAt: Date.now() - 86400000 * 30,
      updatedAt: Date.now() - 86400000 * 2,
      author: 'Data Privacy Officer',
      blocks: [
        {
          id: 'b-priv-1',
          type: 'hero',
          heading: 'Zero-Knowledge Self-Sovereign Privacy Policy',
          subheading: 'We believe privacy is a fundamental human right. Learn how your cryptographic keys and identities remain protected.',
          alignment: 'center',
          containerWidth: 'medium',
          paddingY: 'relaxed',
          bgTheme: 'midnight_gradient',
          accentColor: 'blue',
          hasBorder: true,
        },
        {
          id: 'b-priv-2',
          type: 'text',
          heading: '1. Local Client-Side Key Storage',
          text: 'Wallet recovery phrases and private keys are generated and kept on your device and are never uploaded to Dcoine servers. You are the sole custodian of your keys; keep your device and backups secure.',
          alignment: 'left',
          containerWidth: 'medium',
          paddingY: 'normal',
          bgTheme: 'slate_card',
          accentColor: 'blue',
          hasBorder: false,
        },
      ],
      seo: {
        metaTitle: 'Privacy Policy | Dcoine Network',
        metaDescription: 'Learn how Dcoine keeps wallet keys on your device and limits data collection across the platform.',
        tags: ['privacy policy', 'self-custody', 'crypto security', 'data sovereignty'],
        ogTitle: 'Privacy Policy – Dcoine',
        ogDescription: 'Client-side key storage. Minimal data collection.',
        ogImageUrl: '',
        canonicalUrl: 'https://dcoine.com/privacy',
        robotsDirective: 'index, follow',
        schemaType: 'WebPage',
      },
    },
    {
      id: 'page-about',
      slug: 'about',
      title: 'About Dcoine Ecosystem & Mission',
      subtitle: 'Democratizing Global Web3 Access via 24h Cloud Mining & P2P Freedom',
      isPublished: true,
      isSystemPage: false,
      createdAt: Date.now() - 86400000 * 20,
      updatedAt: Date.now() - 86400000 * 1,
      author: 'Core Contributors',
      blocks: [
        {
          id: 'b-about-1',
          type: 'hero',
          heading: 'The Sovereign Financial Layer for Everyone',
          subheading: 'Built to empower individuals worldwide with decentralized cloud mining, fee-less P2P trades, and cross-chain liquidity.',
          alignment: 'center',
          containerWidth: 'wide',
          paddingY: 'spacious',
          bgTheme: 'amber_subtle',
          accentColor: 'amber',
          hasBorder: true,
        },
        {
          id: 'b-about-2',
          type: 'image',
          heading: 'Global Multi-Chain Decentralized Architecture',
          imageUrl: '',
          imageAlt: 'Dcoine multi-chain architecture',
          imageCaption: 'Supports Dcoine Mainnet, Ethereum, BNB Smart Chain, Solana, Polygon, Arbitrum & Base.',
          alignment: 'center',
          containerWidth: 'medium',
          paddingY: 'normal',
          bgTheme: 'slate_card',
          accentColor: 'amber',
          hasBorder: true,
        },
        {
          id: 'b-about-4',
          type: 'cta',
          heading: 'Ready to Start Mining & Trading?',
          subheading: 'Create an account to start a 24-hour DCOIN mining session and access the P2P marketplace with zero hardware costs.',
          ctaText: 'Launch Cloud Mining',
          ctaUrl: 'mining',
          alignment: 'center',
          containerWidth: 'medium',
          paddingY: 'relaxed',
          bgTheme: 'midnight_gradient',
          accentColor: 'amber',
          hasBorder: true,
        },
      ],
      seo: {
        metaTitle: 'About Dcoine Ecosystem & Mission',
        metaDescription: 'Discover the Dcoine mission: 24-hour proof-of-engagement mining, multi-chain non-custodial vaults, and P2P escrow trading.',
        tags: ['about dcoine', 'cloud mining', 'web3', 'p2p trading', 'crypto mission', 'blockchain'],
        ogTitle: 'About Dcoine – The Sovereign Financial Layer',
        ogDescription: 'Decentralized cloud mining and P2P trading across supported blockchains.',
        ogImageUrl: '',
        canonicalUrl: 'https://dcoine.com/about',
        robotsDirective: 'index, follow',
        schemaType: 'AboutPage',
      },
    },
  ];

  public static getCMSPages(): CMSPage[] {
    const pages = this.getItem<CMSPage[]>('cms_custom_pages', this.DEFAULT_CMS_PAGES);
    let dirty = false;
    const cleaned = (pages || []).map((page) => {
      const blocks = (page.blocks || [])
        .filter((b) => b.videoUrl !== 'https://www.youtube.com/embed/dQw4w9WgXcQ')
        .map((b) => {
          const block = { ...b };
          if (/148,000 active global miners/i.test(block.subheading || '')) {
            block.subheading =
              'Create an account to start a 24-hour DCOIN mining session and access the P2P marketplace with zero hardware costs.';
            dirty = true;
          }
          if (/AES-256/i.test(block.heading || '') || /AES-256/i.test(block.text || '')) {
            block.heading = '1. Local Client-Side Key Storage';
            block.text =
              'Wallet recovery phrases and private keys are generated and kept on your device and are never uploaded to Dcoine servers. You are the sole custodian of your keys; keep your device and backups secure.';
            dirty = true;
          }
          if (/images\.unsplash\.com/i.test(block.imageUrl || '')) {
            block.imageUrl = '';
            dirty = true;
          }
          return block;
        });
      if (blocks.length !== (page.blocks || []).length) dirty = true;
      return { ...page, blocks };
    });
    if (dirty) this.setItem('cms_custom_pages', cleaned);
    return cleaned;
  }

  public static saveCMSPages(pages: CMSPage[]): void {
    this.setItem('cms_custom_pages', pages);
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel('dcoine_cms_pages_bus');
        bc.postMessage({ type: 'PAGES_UPDATED', payload: pages });
        setTimeout(() => bc.close(), 100);
      }
    } catch {}
  }

  public static getCMSPageBySlug(slug: string): CMSPage | undefined {
    const list = this.getCMSPages();
    return list.find((p) => p.slug === slug || p.id === slug);
  }

  public static addCMSPage(page: Omit<CMSPage, 'id' | 'createdAt' | 'updatedAt'>): CMSPage {
    const list = this.getCMSPages();
    const newPage: CMSPage = {
      ...page,
      id: `page-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const updated = [newPage, ...list];
    this.saveCMSPages(updated);
    return newPage;
  }

  public static updateCMSPage(page: CMSPage): void {
    const list = this.getCMSPages();
    const idx = list.findIndex((p) => p.id === page.id);
    if (idx !== -1) {
      list[idx] = { ...page, updatedAt: Date.now() };
      this.saveCMSPages([...list]);
    }
  }

  public static deleteCMSPage(id: string): void {
    const list = this.getCMSPages().filter((p) => p.id !== id);
    this.saveCMSPages(list);
  }

  // ============================================================================
  // STAFF & TEAM MANAGEMENT (Managers & Moderators + Activity Logs)
  // ============================================================================

  // Staff accounts start empty and are created explicitly by the admin.
  private static DEFAULT_EMPLOYEES: Employee[] = [];

  public static getEmployees(): Employee[] {
    const list = this.getItem<Employee[]>('admin_employees_list', this.DEFAULT_EMPLOYEES);
    const LEGACY_IDS = new Set(['emp-001', 'emp-002', 'emp-003', 'emp-004', 'emp-005']);
    const cleaned = (list || []).filter(
      (e) => !LEGACY_IDS.has(e.id) && !/@dcoine\.network$/i.test(e.email || '')
    );
    if (cleaned.length !== (list || []).length) {
      this.setItem('admin_employees_list', cleaned);
    }
    return cleaned;
  }

  public static saveEmployees(list: Employee[]): void {
    this.setItem('admin_employees_list', list);
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel('dcoine_employees_bus');
        bc.postMessage({ type: 'EMPLOYEES_UPDATED', payload: list });
        setTimeout(() => bc.close(), 100);
      }
    } catch {}
  }

  public static addEmployee(
    emp: Omit<Employee, 'id' | 'assignedTicketsCount' | 'actionsCount' | 'lastActive' | 'joinedAt'>
  ): Employee {
    const list = this.getEmployees();
    const newEmployee: Employee = {
      ...emp,
      id: `emp-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 5)}`,
      assignedTicketsCount: 0,
      actionsCount: 1,
      lastActive: Date.now(),
      joinedAt: Date.now(),
    };
    const updated = [newEmployee, ...list];
    this.saveEmployees(updated);

    // Record creation activity
    this.addEmployeeActivity({
      employeeId: newEmployee.id,
      employeeName: newEmployee.name,
      employeeRole: newEmployee.role,
      actionType: 'login',
      actionTitle: `Employee Account Created`,
      targetDetails: `Assigned role ${newEmployee.role.toUpperCase()} in ${newEmployee.department}`,
      ipAddress: '127.0.0.1 (System)',
      status: 'success',
      notes: 'Initial account credentials provisioned by Root Admin.',
    });

    return newEmployee;
  }

  public static updateEmployee(emp: Employee): void {
    const list = this.getEmployees();
    const idx = list.findIndex((e) => e.id === emp.id);
    if (idx !== -1) {
      list[idx] = { ...emp, lastActive: Date.now() };
      this.saveEmployees([...list]);
    }
  }

  public static deleteEmployee(id: string): void {
    const list = this.getEmployees().filter((e) => e.id !== id);
    this.saveEmployees(list);
  }

  // Activity logs start empty; only real admin/staff actions are recorded.
  private static DEFAULT_ACTIVITY_LOGS: EmployeeActivityLog[] = [];

  public static getEmployeeActivityLogs(employeeId?: string): EmployeeActivityLog[] {
    const saved = this.getItem<EmployeeActivityLog[]>('admin_employee_activity_logs', this.DEFAULT_ACTIVITY_LOGS);
    const LEGACY_IDS = new Set(['act-001', 'act-002', 'act-003', 'act-004', 'act-005', 'act-006', 'act-007']);
    const cleaned = (saved || []).filter((a) => !LEGACY_IDS.has(a.id));
    if (cleaned.length !== (saved || []).length) {
      this.setItem('admin_employee_activity_logs', cleaned);
    }
    if (employeeId) {
      return cleaned.filter((a) => a.employeeId === employeeId);
    }
    return cleaned;
  }

  public static saveEmployeeActivityLogs(logs: EmployeeActivityLog[]): void {
    this.setItem('admin_employee_activity_logs', logs);
  }

  public static addEmployeeActivity(log: Omit<EmployeeActivityLog, 'id' | 'timestamp'>): void {
    const list = this.getEmployeeActivityLogs();
    const newLog: EmployeeActivityLog = {
      ...log,
      id: `act-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      timestamp: Date.now(),
    };
    this.saveEmployeeActivityLogs([newLog, ...list]);
  }

  // ============================================================================
  // ADS MANAGEMENT (Admin-editable ads shown on Claim / Start Mining / Boost)
  // ============================================================================

  private static DEFAULT_AD_SLOTS: AdSlotConfig[] = [
    {
      id: 'claim',
      label: 'Claim Button Ad',
      enabled: false,
      code: '',
      height: 90,
    },
    {
      id: 'start_mining',
      label: 'Start Mining Button Ad',
      enabled: false,
      code: '',
      height: 90,
    },
    {
      id: 'boost_mining',
      label: 'Boost Mining Button Ad',
      enabled: false,
      code: '',
      height: 90,
    },
  ];

  public static getAdsConfig(): AdsManagementConfig {
    const saved = this.getItem<AdsManagementConfig>('ads_management_config', {
      isPublished: true,
      slots: this.DEFAULT_AD_SLOTS,
      headCode: '',
      bodyCode: '',
      rewardedCode: '',
      interstitialCode: '',
      updatedAt: Date.now(),
    });
    const slots = this.DEFAULT_AD_SLOTS.map((def) => {
      const found = saved.slots?.find((s) => s.id === def.id);
      return found ? { ...def, ...found } : def;
    });
    return {
      headCode: '',
      bodyCode: '',
      rewardedCode: '',
      interstitialCode: '',
      ...saved,
      slots,
    };
  }

  public static saveAdsConfig(config: AdsManagementConfig): void {
    this.setItem('ads_management_config', config);
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel('dcoine_ads_bus');
        bc.postMessage({ type: 'ADS_UPDATED', payload: config });
        setTimeout(() => bc.close(), 100);
      }
    } catch {}
  }

  // ============================================================================
  // NATIVE DC COIN & TOKENOMICS MANAGEMENT
  // ============================================================================

  private static DEFAULT_COIN_TOKENOMICS: CoinTokenomicsConfig = {
    totalSupply: 100000000, // 100M DC Cap
    minablePoolCap: 40000000, // 40M DC Total Minable Pool
    circulatingSupply: 0, // Derived from real balances only
    minedSupply: 0, // No coins mined until real users mine
    reserveSupply: 0, // No reserves allocated yet
    presaleSupply: 0, // No presale recorded in-app
    miningRewardPerBlock: 5.0,
    blockTimeSeconds: 15,
    nextHalvingBlock: 0,
    currentBlockHeight: 0,
    baseMiningRatePerUser24h: 1.0, // 1.0 DC / user / 24h
    referralMiningRatePerRef24h: 0.1, // 0.1 DC / referral / 24h
    activeMinersCount: 0, // Dynamic from real database (0 if no users joined)
    activeReferralsCount: 0, // Dynamic from real database
    mining24hMined: 0.0, // Dynamic from live user fleet
    previous24hMined: 0.0,
    transfersGloballyEnabled: false, // Default AUTO-REJECT mode until admin activates
    require2FAForTransfers: true,
    requireAdminApprovalForTransfers: true,
    strictKycEnforcedForMigration: true, // Non-KYC users on Auto-Hold
    updatedAt: Date.now(),
  };

  private static DEFAULT_MIGRATION_POLICIES: CoinMigrationPolicy[] = [];
  private static DEFAULT_USER_MIGRATIONS: UserMigrationStatus[] = [];
  private static DEFAULT_RESERVES: CoinReserveAllocation[] = [];
  private static DEFAULT_ACCOUNT_LOCKS: AccountLockRule[] = [];
  private static DEFAULT_TRANSFER_REQUESTS: CoinTransferRequest[] = [];
  private static DEFAULT_LIVE_MINERS: LiveMinerTelemetry[] = [];

  public static getCoinTokenomicsConfig(): CoinTokenomicsConfig {
    const saved = this.getItem<CoinTokenomicsConfig>('admin_coin_tokenomics_config', this.DEFAULT_COIN_TOKENOMICS);
    let dirty = false;
    // Legacy seeded values shipped with the demo build. Zero them so the UI
    // never reports mined/circulating supply that no real user produced.
    if (saved) {
      if (saved.activeMinersCount === 6 || saved.activeReferralsCount === 46) {
        saved.activeMinersCount = 0;
        saved.activeReferralsCount = 0;
        saved.mining24hMined = 0.0;
        dirty = true;
      }
      if (saved.minedSupply === 1000000) {
        saved.minedSupply = 0;
        dirty = true;
      }
      if (saved.circulatingSupply === 14520300) {
        saved.circulatingSupply = 0;
        dirty = true;
      }
      if (saved.reserveSupply === 30000000) {
        saved.reserveSupply = 0;
        dirty = true;
      }
      if (saved.presaleSupply === 14228810) {
        saved.presaleSupply = 0;
        dirty = true;
      }
      if (saved.currentBlockHeight === 1489205) {
        saved.currentBlockHeight = 0;
        dirty = true;
      }
      if (saved.nextHalvingBlock === 2100000) {
        saved.nextHalvingBlock = 0;
        dirty = true;
      }
      if (dirty) this.setItem('admin_coin_tokenomics_config', saved);
    }
    return saved || this.DEFAULT_COIN_TOKENOMICS;
  }

  public static saveCoinTokenomicsConfig(config: CoinTokenomicsConfig): void {
    this.setItem('admin_coin_tokenomics_config', config);
  }

  public static getMigrationPolicies(): CoinMigrationPolicy[] {
    const list = this.getItem<CoinMigrationPolicy[]>('admin_coin_migration_policies', this.DEFAULT_MIGRATION_POLICIES);
    const LEGACY_IDS = new Set(['mig-phase-1', 'mig-phase-2']);
    const cleaned = (list || []).filter((p) => !LEGACY_IDS.has(p.id) && p.totalEligibleUsers !== 124);
    if (cleaned.length !== (list || []).length) {
      this.setItem('admin_coin_migration_policies', cleaned);
    }
    return cleaned;
  }

  public static saveMigrationPolicies(policies: CoinMigrationPolicy[]): void {
    this.setItem('admin_coin_migration_policies', policies);
  }

  public static getActiveMigrationPolicy(): CoinMigrationPolicy {
    const list = this.getMigrationPolicies();
    const active = list.find((p) => p.isActive) || list[0];
    if (active) return active;
    return {
      id: 'mig-default',
      phaseName: 'Migration phase not configured',
      globalReleasePercentage: 60,
      globalLockedPercentage: 40,
      maxTransferCapPerUser: 0,
      minMinedThreshold: 0,
      requireKycVerification: true,
      isActive: true,
      totalEligibleUsers: 0,
      totalMinedAggregate: 0,
      totalAuthorizedForRelease: 0,
      totalRetainedInLockup: 0,
      totalKycAutoHeld: 0,
      updatedAt: Date.now(),
    };
  }

  public static getUserMigrationStatuses(): UserMigrationStatus[] {
    const list = this.getItem<UserMigrationStatus[]>('admin_coin_user_migrations', []);
    // Remove legacy demo migration rows belonging to fabricated users
    const DEMO_IDS = ['usr_alex_v', 'usr_liam_o', 'usr_priya_p', 'usr_sarah_c', 'usr_elena_r', 'usr_dcoin_whale'];
    const cleaned = (list || []).filter((r) => !DEMO_IDS.some((id) => r.userId.startsWith(id)));
    if (cleaned.length !== (list || []).length) {
      this.setItem('admin_coin_user_migrations', cleaned);
    }
    return cleaned;
  }

  public static getUserMigrations(): UserMigrationStatus[] {
    return this.getUserMigrationStatuses();
  }

  public static saveUserMigrationStatuses(records: UserMigrationStatus[]): void {
    this.setItem('admin_coin_user_migrations', records);
  }

  public static saveUserMigrations(records: UserMigrationStatus[]): void {
    this.saveUserMigrationStatuses(records);
  }

  public static updateUserKycMigrationStatus(
    userId: string,
    newKyc: 'verified' | 'unverified' | 'pending' | 'rejected'
  ): void {
    const list = this.getUserMigrationStatuses();
    const policy = this.getActiveMigrationPolicy();
    const updated = list.map((u) => {
      if (u.userId === userId || u.userEmail === userId) {
        const isVerified = newKyc === 'verified';
        const holdState: 'active_unlocked' | 'auto_hold_kyc_required' = isVerified
          ? 'active_unlocked'
          : 'auto_hold_kyc_required';
        const releasePercent = u.customOverridePercentage ?? policy.globalReleasePercentage;
        const unlocked = isVerified ? (u.totalMined * releasePercent) / 100 : 0;
        const locked = u.totalMined - unlocked;
        return {
          ...u,
          kycStatus: newKyc,
          migrationHoldState: holdState,
          unlockedMigratableAmount: unlocked,
          lockedReserveAmount: locked,
          lastUpdated: Date.now(),
        };
      }
      return u;
    });
    this.saveUserMigrationStatuses(updated);
  }

  public static getReserveAllocations(): CoinReserveAllocation[] {
    const list = this.getItem<CoinReserveAllocation[]>('admin_coin_reserves', this.DEFAULT_RESERVES);
    const LEGACY_IDS = new Set(['res-001', 'res-002', 'res-003', 'res-004', 'res-005']);
    const cleaned = (list || []).filter((r) => !LEGACY_IDS.has(r.id));
    if (cleaned.length !== (list || []).length) {
      this.setItem('admin_coin_reserves', cleaned);
    }
    return cleaned;
  }

  public static saveReserveAllocations(allocations: CoinReserveAllocation[]): void {
    this.setItem('admin_coin_reserves', allocations);
  }

  public static getAccountLockRules(): AccountLockRule[] {
    const list = this.getItem<AccountLockRule[]>('admin_coin_account_locks', this.DEFAULT_ACCOUNT_LOCKS);
    const LEGACY_IDS = new Set(['lock-001', 'lock-002', 'lock-003']);
    const cleaned = (list || []).filter((r) => !LEGACY_IDS.has(r.id));
    if (cleaned.length !== (list || []).length) {
      this.setItem('admin_coin_account_locks', cleaned);
    }
    return cleaned;
  }

  public static saveAccountLockRules(rules: AccountLockRule[]): void {
    this.setItem('admin_coin_account_locks', rules);
  }

  public static getCoinTransferRequests(): CoinTransferRequest[] {
    const list = this.getItem<CoinTransferRequest[]>('admin_coin_transfer_requests', this.DEFAULT_TRANSFER_REQUESTS);
    const LEGACY_IDS = new Set(['tx-req-001', 'tx-req-002', 'tx-req-003', 'tx-req-004']);
    const cleaned = (list || []).filter((r) => !LEGACY_IDS.has(r.id));
    if (cleaned.length !== (list || []).length) {
      this.setItem('admin_coin_transfer_requests', cleaned);
    }
    return cleaned;
  }

  public static saveCoinTransferRequests(requests: CoinTransferRequest[]): void {
    this.setItem('admin_coin_transfer_requests', requests);
  }

  public static getLiveMiners(): LiveMinerTelemetry[] {
    const saved = this.getItem<LiveMinerTelemetry[]>('admin_coin_live_miners', []);
    if (!saved || saved.length === 0) {
      return [];
    }
    // Clean out mock demo miner nodes
    const cleaned = saved.filter(
      (m) =>
        !m.minerId.startsWith('miner-node-01') &&
        !m.minerId.startsWith('miner-node-02') &&
        !m.minerId.startsWith('miner-node-03') &&
        !m.minerId.startsWith('miner-node-04') &&
        !m.minerId.startsWith('miner-node-05') &&
        !m.minerId.startsWith('miner-node-06')
    );
    if (cleaned.length !== saved.length) {
      this.setItem('admin_coin_live_miners', cleaned);
    }
    return cleaned;
  }

  public static saveLiveMiners(miners: LiveMinerTelemetry[]): void {
    this.setItem('admin_coin_live_miners', miners);
  }
}
