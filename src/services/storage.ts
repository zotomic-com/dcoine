import {
  AdminProfileSettings,
  AdminSettings,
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
  MerchantApplication,
  MerchantApplicationStatus,
  KycApplication,
  PlatformSwapLedgerEntry,
  PlatformTokenStat,
} from '../types';
import { generateAddress, generateMnemonic, generatePrivateKey, generateReferralCode } from '../utils/crypto';
import { ServerSync } from './serverSync';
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
    iconUrl: '/logo.png',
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
export const BOOST_COOLDOWN_MS = 15 * 1000; // minimum 15s between boost clicks (ad gate)

// Production initial news without fake comments
const INITIAL_NEWS: NewsArticle[] = [
  {
    id: 'news-1',
    title: 'Dcoine Launches Layer-1 Mobile Mining Protocol with Zero Battery Drain',
    excerpt: 'The revolutionary Proof-of-Engagement consensus algorithm allows smartphone users to mine DCOIN in lightweight 24-hour cycles.',
    content: 'Dcoine has officially deployed its next-generation consensus mechanism allowing decentralization enthusiasts worldwide to participate in network validation without expensive GPU rigs or battery exhaustion. By leveraging synchronized cryptographic time-locks and proof-of-engagement, miners lock 24-hour non-custodial sessions and earn daily network emissions along with layered referral boosts.',
    source: 'CoinDesk',
    sourceUrl: 'https://coindesk.com',
    imageUrl: 'https://images.unsplash.com/photo-1639762681485-074b7f938ba0?auto=format&fit=crop&w=1200&q=80',
    category: 'Dcoine',
    publishedAt: '2 hours ago',
    readTime: '3 min read',
    likes: 342,
    comments: [],
  },
  {
    id: 'news-2',
    title: 'Bitcoin Surges Towards New All-Time Highs Amid Global Institutional Inflows',
    excerpt: 'Sustained ETF demand and macroeconomic easing push BTC market capitalization above $1.75 Trillion.',
    content: 'Institutional capital continues to pour into sovereign and spot digital asset reserves as global treasuries explore Bitcoin allocations. Analysts point to cross-chain liquidity networks and decentralized stablecoin rails as key catalysts accelerating transaction velocities across major financial centers.',
    source: 'CoinTelegraph',
    sourceUrl: 'https://cointelegraph.com',
    imageUrl: 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1200&q=80',
    category: 'Bitcoin',
    publishedAt: '4 hours ago',
    readTime: '4 min read',
    likes: 512,
    comments: [],
  },
  {
    id: 'news-3',
    title: 'Ethereum Layer-2 Fees Drop 90% Following Modular Data Availability Upgrade',
    excerpt: 'Rollups on Arbitrum, Base, and Polygon report record daily active wallets following blob transaction optimizations.',
    content: 'Gas fee compression across Ethereum Layer-2 rollups has democratized micro-transactions for Web3 users. Swapping tokens and bridging assets across decentralized liquidity pools now costs fractions of a cent, opening the gates for mass retail DeFi adoption.',
    source: 'Decrypt',
    sourceUrl: 'https://decrypt.co',
    imageUrl: 'https://images.unsplash.com/photo-1622979135225-d2ba269bc1df?auto=format&fit=crop&w=1200&q=80',
    category: 'Ethereum',
    publishedAt: '6 hours ago',
    readTime: '3 min read',
    likes: 289,
    comments: [],
  },
  {
    id: 'news-4',
    title: 'Cross-Chain Decentralized P2P Escrow Emerges as Prime Alternative to CEXs',
    excerpt: 'Automated smart contract escrow protections eliminate counterparty risk for global fiat-to-crypto traders.',
    content: 'Traders across emerging economies are rapidly migrating to decentralized P2P trading desks. By locking crypto in non-custodial smart escrow contracts until fiat payment verification is confirmed, platforms like Dcoine safeguard both buyer and merchant without requiring third-party fund custody.',
    source: 'The Block',
    sourceUrl: 'https://theblock.co',
    imageUrl: 'https://images.unsplash.com/photo-1642543492481-44e81e3914a7?auto=format&fit=crop&w=1200&q=80',
    category: 'DeFi',
    publishedAt: '12 hours ago',
    readTime: '5 min read',
    likes: 419,
    comments: [],
  },
  {
    id: 'news-5',
    title: 'Global Regulators Form Unified Digital Asset Framework Supporting Web3 Innovation',
    excerpt: 'Standardized guidelines emphasize transparency, self-custody rights, and verifiable reserve credentials.',
    content: 'International financial regulators have published a comprehensive framework recognizing non-custodial wallets and decentralized autonomous protocols while establishing strict anti-fraud rules for centralized brokers.',
    source: 'Bloomberg Crypto',
    sourceUrl: 'https://bloomberg.com/crypto',
    imageUrl: 'https://images.unsplash.com/photo-1526304640581-d334cdbbf45e?auto=format&fit=crop&w=1200&q=80',
    category: 'Regulation',
    publishedAt: '1 day ago',
    readTime: '4 min read',
    likes: 198,
    comments: [],
  },
];

const INITIAL_DAPPS: DAppItem[] = [
  {
    id: 'dapp-dcoine-stake',
    name: 'Dcoine Liquidity Pool',
    category: 'Staking',
    description: 'Stake DCOIN/USDT pairs and earn up to 24.5% APY yield with auto-compounder.',
    url: 'https://dcoine.network/stake',
    iconBg: 'bg-amber-500/20 text-amber-400 border-amber-500/40',
    badge: 'Verified',
    rating: 4.9,
    chain: 'Dcoine Mainnet',
  },
  {
    id: 'dapp-uniswap',
    name: 'Uniswap V3',
    category: 'DEX',
    description: 'Swap tokens across Ethereum, Arbitrum, and Polygon with concentrated liquidity.',
    url: 'https://app.uniswap.org',
    iconBg: 'bg-pink-500/20 text-pink-400 border-pink-500/40',
    badge: 'Popular',
    rating: 4.8,
    chain: 'Multi-Chain',
  },
  {
    id: 'dapp-pancakeswap',
    name: 'PancakeSwap',
    category: 'DEX',
    description: 'Trade, earn, and win crypto on all-in-one decentralized DEX on BNB Chain.',
    url: 'https://pancakeswap.finance',
    iconBg: 'bg-cyan-500/20 text-cyan-400 border-cyan-500/40',
    badge: 'DeFi',
    rating: 4.7,
    chain: 'BNB Chain',
  },
  {
    id: 'dapp-aave',
    name: 'Aave Protocol',
    category: 'DeFi',
    description: 'Decentralized non-custodial liquidity market protocol to earn interest on deposits.',
    url: 'https://app.aave.com',
    iconBg: 'bg-teal-500/20 text-teal-400 border-teal-500/40',
    badge: 'Lending',
    rating: 4.9,
    chain: 'Ethereum',
  },
  {
    id: 'dapp-opensea',
    name: 'OpenSea Marketplace',
    category: 'NFT',
    description: 'Discover, collect, and sell extraordinary Web3 digital collectibles and NFTs.',
    url: 'https://opensea.io',
    iconBg: 'bg-blue-500/20 text-blue-400 border-blue-500/40',
    badge: 'NFT',
    rating: 4.6,
    chain: 'Multi-Chain',
  },
];

// Production Master Admin Seed
const MASTER_ADMIN_SEED: UserProfile = {
  id: 'usr_admin_root',
  username: 'Admin',
  email: 'dcoiner.com@gmail.com',
  password: 'Admin@dcoiner.com',
  referralCode: 'DCOIN-ROOT',
  role: 'admin',
  twoFactorEnabled: true,
  twoFactorSecret: 'JBSWY3DPEHPK3PXP',
  isMerchant: true,
  merchantSecurityPledge: 5000,
  kycStatus: 'verified',
  avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80',
  country: 'United States',
  preferredCurrency: 'USD',
  createdAt: 1700000000000,
  lockedMinedBalance: 0.0,
  referees: [],
  phone: '+1 (415) 890-2341',
  status: 'active',
  isLoggedIn: true,
  lastLogin: Date.now() - 1800000,
  walletBalance: 0,
};

const DEFAULT_SITE_SETTINGS: FullSiteSettings = {
  siteName: 'Dcoine Network',
  siteUrl: 'https://dcoine.network',
  supportEmail: 'support@dcoine.network',
  supportTelegram: '@dcoine_official',
  supportPhone: '+1 (888) 326-4631',
  maintenanceMode: false,
  maintenanceNotice: 'Dcoine network scheduled maintenance. Core blockchain services remain fully operational.',
  baseMiningRate: 1.25,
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
  treasuryWalletAddress: '0x9fa4b2e817c6e0018a99cde3194a02be9761e05a8d90',
  enforce2FaWithdrawals: true,
  enforceKycP2P: true,
  autoFreezeSuspicious: true,
};

const DEFAULT_INTEGRATION_SETTINGS: IntegrationSettings = {
  geminiApiKey: 'AIzaSyDcoine_SampleLiveIntegrationKey_99182',
  rpcDcoineEndpoint: 'https://rpc.dcoine.network/v1/mainnet',
  etherscanApiKey: 'ETH_SCAN_7A88B92K119Q',
  bscscanApiKey: 'BSC_SCAN_8192X0192',
  polygonRpc: 'https://polygon-rpc.com',
  solanaRpc: 'https://api.mainnet-beta.solana.com',
  coinGeckoApiKey: 'CG-PRO_99824X88A10',
  webhookUrl: 'https://api.dcoine.network/v1/webhooks/blockchain-events',
  webhookSecret: 'whsec_99a8b1c4e7f80dcoine2026',
  metaTitle: 'Dcoine - Decentralized Coin Ecosystem & Cloud Mining',
  metaDescription: 'Next-generation decentralized blockchain ecosystem featuring 24h cloud mining, multi-chain non-custodial wallet management, P2P escrow trading, and DEX swap.',
  metaKeywords: 'crypto, dcoine, cloud mining, p2p escrow, dex swap, decentralized wallet, web3',
  ogImageUrl: 'https://dcoine.network/logo.png',
  twitterHandle: '@DcoineNetwork',
  canonicalUrl: 'https://dcoine.network',
  robotsTxt: 'User-agent: *\nAllow: /\nDisallow: /admin\nSitemap: https://dcoine.network/sitemap.xml',
  googleAnalyticsId: 'G-DCOINE9988',
  metaPixelId: 'fbq_9918273645',
  tikTokPixelId: 'tt_dcoine_pixel_77',
  googleTagManagerId: 'GTM-DCOINE1',
  adSensePublisherId: 'pub-8192849182948192',
  enableHeaderBanner: true,
  enableSidebarBanner: true,
  enableMiningBanner: true,
  simulatedAdsRevenueUsd: 1420.50,
};

const DEFAULT_ADMIN_PROFILE: AdminProfileSettings = {
  name: 'Chief Administrator',
  username: 'Admin',
  email: 'dcoiner.com@gmail.com',
  phone: '+1 (415) 890-2341',
  country: 'United States',
  avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80',
  roleTitle: 'Super Administrator',
  twoFactorEnabled: true,
  twoFactorSecret: 'JBSWY3DPEHPK3PXP',
};

export class StorageService {
  private static STORAGE_PREFIX = 'dcoine_app_';

  private static getItem<T>(key: string, defaultValue: T): T {
    try {
      const saved = localStorage.getItem(this.STORAGE_PREFIX + key);
      return saved ? JSON.parse(saved) : defaultValue;
    } catch {
      return defaultValue;
    }
  }

  private static setItem<T>(key: string, value: T): void {
    try {
      localStorage.setItem(this.STORAGE_PREFIX + key, JSON.stringify(value));
    } catch (e) {
      console.warn('LocalStorage error:', e);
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
      const keys = [
        'active_user',
        'user_wallets',
        'mining_session',
        'transactions_history',
        'notifications_list',
      ];
      try {
        keys.forEach((key) => localStorage.removeItem(this.STORAGE_PREFIX + key));
      } catch {}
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

    // Generate unique referral code for this new user
    let newReferralCode = generateReferralCode('DCOIN');
    while (registry.some((u) => u.referralCode === newReferralCode)) {
      newReferralCode = generateReferralCode('DCOIN');
    }

    const newUser: UserProfile = {
      id: `usr_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      username: cleanUsername,
      email: cleanEmail,
      password: payload.password?.trim() || 'password',
      referralCode: newReferralCode,
      referredBy: referrerUser ? referrerUser.referralCode : cleanRefCode,
      role: 'user',
      twoFactorEnabled: false,
      twoFactorSecret: 'JBSWY3DPEHPK3PXP',
      isMerchant: false,
      merchantSecurityPledge: 0,
      kycStatus: 'unverified',
      avatarUrl: '',
      country: 'United States',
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
    localStorage.removeItem(this.STORAGE_PREFIX + 'active_user');
    // Drop the previous user's private cache so a different account never sees it.
    try {
      ['user_wallets', 'mining_session', 'transactions_history', 'notifications_list'].forEach(
        (key) => localStorage.removeItem(this.STORAGE_PREFIX + key)
      );
      localStorage.removeItem(this.STORAGE_PREFIX + 'tokens_list');
    } catch {}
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

  /** Build the one non-custodial native Dcoine Vault for an account. */
  private static buildPrimaryWallet(): UserWallet {
    return {
      id: 'w-primary',
      name: 'Main Dcoine Vault',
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
   * One account can only ever have a single native Dcoine Vault. Older builds
   * appended a brand-new vault every time "Create Wallet" was tapped, so return
   * exactly one native wallet (preferring `w-primary`) and drop the duplicates.
   * Connected 3rd-party wallets are kept and de-duplicated by address.
   */
  public static reconcileWallets(list: UserWallet[]): UserWallet[] {
    const input = Array.isArray(list) ? list : [];
    const natives = input.filter((w) => !w.isExternal);
    const primary =
      natives.find((w) => w.id === 'w-primary') ||
      natives[0] ||
      this.buildPrimaryWallet();

    const seenAddresses = new Set<string>([primary.address.toLowerCase()]);
    const externals = input.filter((w) => {
      if (!w.isExternal) return false;
      const key = (w.address || '').toLowerCase();
      if (!key || seenAddresses.has(key)) return false;
      seenAddresses.add(key);
      return true;
    });

    return [primary, ...externals];
  }

  public static getWallets(): UserWallet[] {
    const existing = this.getItem<UserWallet[]>('user_wallets', []);
    const records = this.getWalletPasswordRecords();
    const attachPassword = (list: UserWallet[]) =>
      list.map((w) => {
        const record = records[w.id];
        return record && (!w.passwordHash || w.passwordSalt !== record.salt)
          ? { ...w, passwordHash: record.hash, passwordSalt: record.salt, passwordSetAt: record.setAt }
          : w;
      });

    if (existing.length > 0) {
      const reconciled = attachPassword(this.reconcileWallets(existing));
      const changed =
        reconciled.length !== existing.length ||
        reconciled.some((w, i) => w.id !== existing[i]?.id || w.address !== existing[i]?.address);
      if (changed) this.setItem('user_wallets', reconciled);
      return reconciled;
    }

    const initialWallets: UserWallet[] = [this.buildPrimaryWallet()];
    this.setItem('user_wallets', initialWallets);
    return initialWallets;
  }

  public static saveWallets(wallets: UserWallet[]): void {
    // Enforce the single-vault rule on every write (including server hydration)
    // so duplicate vaults can never be created or re-hydrated again.
    const records = this.getWalletPasswordRecords();
    const reconciled = this.reconcileWallets(wallets).map((w) => {
      const record = records[w.id];
      return record ? { ...w, passwordHash: record.hash, passwordSalt: record.salt, passwordSetAt: record.setAt } : w;
    });
    this.setItem('user_wallets', reconciled);
    const user = this.getUser();
    if (user) {
      // Remove duplicate server rows for extra native vaults before pushing.
      const kept = new Set(reconciled.map((w) => w.id));
      for (const w of wallets) {
        if (!kept.has(w.id)) void ServerSync.deleteWallet(user.id, w.id);
      }
      void ServerSync.pushWallets(user.id, reconciled);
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

  /** Password records stay local so server hydration can never wipe them. */
  private static getWalletPasswordRecords(): Record<
    string,
    { hash: string; salt: string; setAt: number }
  > {
    return this.getItem<Record<string, { hash: string; salt: string; setAt: number }>>(
      'wallet_passwords',
      {}
    );
  }

  public static getWalletPassword(
    walletId: string
  ): { hash: string; salt: string; setAt: number } | null {
    const record = this.getWalletPasswordRecords()[walletId];
    if (record?.hash && record?.salt) return record;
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
    const records = this.getWalletPasswordRecords();
    records[walletId] = { hash: passwordHash, salt: passwordSalt, setAt: Date.now() };
    this.setItem('wallet_passwords', records);

    const list = this.getWallets();
    const updated = list.map((w) =>
      w.id === walletId
        ? { ...w, passwordHash, passwordSalt, passwordSetAt: records[walletId].setAt }
        : w
    );
    this.saveWallets(updated);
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
    this.setItem('tokens_list', tokens);
    const user = this.getUser();
    if (user) void ServerSync.pushTokenBalances(user.id, tokens);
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

  public static saveP2PBalances(balances: Record<string, number>, userId?: string): void {
    const uid = userId || this.getUser()?.id;
    if (!uid) return;
    const all = this.getItem<Record<string, Record<string, number>>>('p2p_balances', {});
    all[uid] = balances;
    this.setItem('p2p_balances', all);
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
    return this.getItem<FullSiteSettings>('full_site_settings', DEFAULT_SITE_SETTINGS);
  }

  public static saveSiteSettings(settings: FullSiteSettings): void {
    this.setItem('full_site_settings', settings);
  }

  public static getIntegrationSettings(): IntegrationSettings {
    return this.getItem<IntegrationSettings>('integration_settings', DEFAULT_INTEGRATION_SETTINGS);
  }

  public static saveIntegrationSettings(settings: IntegrationSettings): void {
    this.setItem('integration_settings', settings);
  }

  public static DEFAULT_ADMIN_AVATAR_PRESETS: string[] = [
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80',
    'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=200&q=80',
    'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&w=200&q=80',
    'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=200&q=80',
  ];

  public static getAdminAvatarPresets(): string[] {
    return this.getItem<string[]>('admin_avatar_presets', this.DEFAULT_ADMIN_AVATAR_PRESETS);
  }

  public static saveAdminAvatarPresets(presets: string[]): void {
    this.setItem('admin_avatar_presets', presets);
  }

  public static getAdminProfileSettings(): AdminProfileSettings {
    return this.getItem<AdminProfileSettings>('admin_profile_settings', DEFAULT_ADMIN_PROFILE);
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

  // DApps
  public static getDApps(): DAppItem[] {
    return this.getItem<DAppItem[]>('dapps_list', INITIAL_DAPPS);
  }

  // Admin Settings
  public static DEFAULT_SWAP_CONFIG: SwapConfig = {
    enabled: true,
    maintenanceMessage: 'DEX Liquidity Swap is temporarily paused for protocol upgrade. Please check back shortly.',
    announcementBanner: '⚡ Zero protocol fee promotion on Dcoine Mainnet swaps!',
    allowCustomTokens: true,
    defaultFromToken: 'DCOIN',
    defaultToToken: 'USDT',
    protocolFeePercent: 0.15,
    feeCollectorAddress: '0x9fa4b2e817c6e0018a99cde3194a02be9761e05a8d90',
    routerName: 'Dcoine Multi-Hop Auto Router',
    routerContractAddress: '0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D',
    factoryContractAddress: '0x5C69bEe701ef814a2B6a3EDD4B1652CB9cc5aA6f',
    estimatedGasFee: '< $0.05',
    gasLimit: 250000,
    defaultSlippage: 0.5,
    slippagePresets: [0.1, 0.5, 1.0, 2.5],
    minSwapAmountUsd: 1.0,
    maxSwapAmountUsd: 50000.0,
    priceImpactWarningPercent: 5.0,
    supportedNetworks: ['dcoine', 'ethereum', 'bsc', 'solana', 'polygon', 'arbitrum', 'base'],
  };

  public static getAdminSettings(): AdminSettings {
    const defaultSettings: AdminSettings = {
      apiKeys: {
        rpcDcoineEndpoint: 'https://rpc.dcoine.network/v1/mainnet',
        etherscanApiKey: 'ETH_SCAN_7A88B92K119Q',
        coinGeckoApiKey: 'CG-PRO_99824X88A10',
        supabaseProjectUrl: 'https://dcoine-db.supabase.co',
        supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
        bscscanApiKey: 'BSC_SCAN_8192X0192',
        customWebhookSecret: 'whsec_99a8b1c4e7f80',
      },
      seo: {
        googleSearchConsoleTag: 'google-site-verification=dcoine_7F819A0192X881',
        googleAnalyticsId: 'G-DCOINE9988',
        googleTagManagerId: 'GTM-DCOINE1',
        facebookPixelId: 'fbq_9918273645',
        googleDomainVerification: 'google-domain-verification=dcoine.network',
        customMetaKeywords: 'crypto mining, dcoine, p2p crypto, non custodial wallet, dex swap, blockchain',
      },
      emails: [
        {
          id: 'email-1',
          subject: 'Welcome to Dcoine Mining 2.0 & Gas Rebates!',
          body: 'Hello Miners,\n\nWe have boosted the network mining pool bonus by 15% for all active sessions. Invite your friends to unlock second-layer rewards.\n\nBest,\nThe Dcoine Ecosystem Team',
          recipientGroup: 'all',
          status: 'sent',
          sentAt: Date.now() - 86400000 * 2,
        },
      ],
      miningConfig: {
        baseRatePerHour: 1.25,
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
      id: 'ann-1',
      text: '🚀 Mainnet 2.0 Cloud Mining is live! Every active user earns 1 DC every 24h. Referrals boost hashrate by +0.1 DC/24h per active invitee.',
      linkText: 'Start Mining',
      linkUrl: 'mining',
      type: 'reward',
      isActive: true,
      priority: 1,
      createdAt: Date.now() - 86400000,
    },
    {
      id: 'ann-2',
      text: '🛡️ P2P Escrow Marketplace 100% Protected: Zero counterparty risk with audited multi-sig decentralized smart contracts.',
      linkText: 'Explore P2P',
      linkUrl: 'p2p',
      type: 'urgent',
      isActive: true,
      priority: 2,
      createdAt: Date.now() - 86400000 * 2,
    },
    {
      id: 'ann-3',
      text: '⚡ Multi-Chain DEX Swap now supports 7 major blockchains with automated low-slippage routing & liquidity pools.',
      linkText: 'Swap Coins',
      linkUrl: 'swap',
      type: 'event',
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
    return this.getItem<AnnouncementItem[]>('announcements_list', this.DEFAULT_ANNOUNCEMENTS);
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

  private static DEFAULT_NOTIFICATIONS: AppNotification[] = [
    {
      id: 'notif-1',
      recipientRole: 'all',
      title: 'Welcome to Dcoine Ecosystem',
      message: 'Your decentralized multi-chain wallet is ready. Begin 24h cloud mining or explore verified P2P escrow trades.',
      type: 'info',
      linkTab: 'dashboard',
      isRead: false,
      createdAt: Date.now() - 3600000 * 2,
    },
    {
      id: 'notif-2',
      recipientRole: 'user',
      title: 'Mining Session Ready',
      message: 'Your 24-hour mining reward is accumulating! Remember to check your native platform wallet balance.',
      type: 'mining',
      linkTab: 'mining',
      isRead: false,
      createdAt: Date.now() - 3600000 * 4,
    },
    {
      id: 'notif-3',
      recipientRole: 'user',
      title: 'P2P Escrow Protection Active',
      message: 'Zero maker fees and 100% smart contract escrow protection are enabled for all fiat-crypto trades.',
      type: 'trade',
      linkTab: 'p2p',
      isRead: true,
      createdAt: Date.now() - 86400000,
    },
  ];

  public static getNotifications(): AppNotification[] {
    return this.getItem<AppNotification[]>('notifications_list', []);
  }

  public static saveNotifications(list: AppNotification[]): void {
    this.setItem('notifications_list', list);
    const user = this.getUser();
    if (user) void ServerSync.pushNotifications(user.id, list);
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
    treasuryWalletAddress: '0x71C0F4A972b2c45163D8a0B5d4Ce45Fa91f24A22',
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
    subheadline: 'Trade crypto securely with zero counterparty risk through audited P2P escrow, swap cross-chain tokens instantly, and mine DC tokens with high-yield boost.',
    primaryCtaText: 'Start Mining DC Now',
    secondaryCtaText: 'Explore P2P Escrow',
    badgeText: 'Dcoine Mainnet 2.0 Live & Audited',
    promoBannerText: '⚡ Zero protocol fee promotion on Dcoine Mainnet swaps + 15% Hashrate Boost this week!',
    isBannerActive: true,
    stats: [
      { label: 'Active Miners', value: '148,200+' },
      { label: '24h P2P Volume', value: '$12.4M' },
      { label: 'Supported Chains', value: '7 Chains' },
      { label: 'Escrow Success Rate', value: '99.98%' },
    ],
  };

  public static getHeroContent(): CMSHeroContent {
    return this.getItem<CMSHeroContent>('cms_hero_content', this.DEFAULT_HERO_CONTENT);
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
      question: 'How does the P2P Escrow smart contract protect buyers and sellers?',
      answer: 'When a trade is initiated, the seller crypto is instantly locked into an audited decentralized escrow smart contract. The seller cannot withdraw or run away with the funds. Once the buyer pays fiat and the seller confirms receipt, the escrow contract releases the crypto automatically.',
      category: 'p2p',
      order: 2,
      isPublished: true,
      updatedAt: Date.now() - 86400000 * 4,
    },
    {
      id: 'faq-3',
      question: 'Are my private keys and seed phrases custodial?',
      answer: 'No. Dcoine is 100% non-custodial. Your 12-word recovery seed and private keys are encrypted locally on your device with AES-256. Neither Dcoine administrators nor staff ever have access to your keys.',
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
    return this.getItem<FAQItem[]>('cms_faqs', this.DEFAULT_FAQS);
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
          heading: '1. Local Client-Side AES-256 Storage',
          text: 'All private keys, mnemonics, and personal credentials are encrypted on the client device before touching any persistent storage. No centralized surveillance or behavioral tracking is executed against on-chain transactions.',
          alignment: 'left',
          containerWidth: 'medium',
          paddingY: 'normal',
          bgTheme: 'slate_card',
          accentColor: 'blue',
          hasBorder: false,
        },
      ],
      seo: {
        metaTitle: 'Decentralized Privacy Policy | Dcoine Network',
        metaDescription: 'Learn how Dcoine safeguards your sovereignty with zero-knowledge authentication, client-side AES encryption, and decentralized privacy.',
        tags: ['privacy policy', 'zero-knowledge', 'AES-256', 'crypto security', 'data sovereignty'],
        ogTitle: 'Decentralized Privacy Policy – Dcoine',
        ogDescription: 'Zero tracking. Client-side encryption. Transparent on-chain privacy.',
        ogImageUrl: 'https://images.unsplash.com/photo-1563089145-599997674d42?auto=format&fit=crop&w=1200&q=80',
        canonicalUrl: 'https://dcoine.network/privacy',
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
          imageUrl: 'https://images.unsplash.com/photo-1639762681485-074b7f938ba0?auto=format&fit=crop&w=1200&q=80',
          imageAlt: 'Dcoine Multi-Chain Protocol Illustration',
          imageCaption: 'Seamlessly bridging Dcoine Mainnet, Ethereum, BNB Smart Chain, Solana, Polygon, Arbitrum & Base.',
          alignment: 'center',
          containerWidth: 'medium',
          paddingY: 'normal',
          bgTheme: 'slate_card',
          accentColor: 'amber',
          hasBorder: true,
        },
        {
          id: 'b-about-3',
          type: 'video',
          heading: 'Video Overview: How Dcoine 24h Cloud Mining Works',
          videoUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
          alignment: 'center',
          containerWidth: 'medium',
          paddingY: 'normal',
          bgTheme: 'slate_dark',
          accentColor: 'amber',
          hasBorder: true,
        },
        {
          id: 'b-about-4',
          type: 'cta',
          heading: 'Ready to Start Mining & Trading?',
          subheading: 'Join over 148,000 active global miners and start accumulating DCOIN with zero hardware costs.',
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
        metaTitle: 'About Dcoine Ecosystem & Mission | Web3 Cloud Mining',
        metaDescription: 'Discover Dcoine mission: democratizing decentralized finance with 24h proof-of-engagement cloud mining, multi-chain non-custodial vaults, and P2P escrow.',
        tags: ['about dcoine', 'cloud mining', 'web3', 'p2p trading', 'crypto mission', 'blockchain'],
        ogTitle: 'About Dcoine – The Sovereign Financial Layer',
        ogDescription: 'Democratizing decentralized cloud mining and P2P trading across 7 blockchains.',
        ogImageUrl: 'https://images.unsplash.com/photo-1639762681485-074b7f938ba0?auto=format&fit=crop&w=1200&q=80',
        canonicalUrl: 'https://dcoine.network/about',
        robotsDirective: 'index, follow',
        schemaType: 'AboutPage',
      },
    },
  ];

  public static getCMSPages(): CMSPage[] {
    return this.getItem<CMSPage[]>('cms_custom_pages', this.DEFAULT_CMS_PAGES);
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

  private static DEFAULT_EMPLOYEES: Employee[] = [
    {
      id: 'emp-001',
      name: 'Marcus Vance',
      email: 'marcus.vance@dcoine.network',
      phone: '+1 (555) 234-8901',
      role: 'manager',
      department: 'P2P Escrow & Fraud Prevention',
      avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80',
      status: 'active',
      permissions: ['kyc_approval', 'p2p_disputes', 'user_moderation', 'refund_escalation', 'transaction_audit'],
      assignedTicketsCount: 14,
      actionsCount: 382,
      lastActive: Date.now() - 1000 * 60 * 12,
      joinedAt: Date.now() - 86400000 * 180,
      notes: 'Senior compliance lead handling tier-3 merchant verification and cross-border escrow resolutions.',
    },
    {
      id: 'emp-002',
      name: 'Elena Rostova',
      email: 'elena.rostova@dcoine.network',
      phone: '+44 20 7946 0912',
      role: 'moderator',
      department: 'KYC Compliance & Verification',
      avatarUrl: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=200&q=80',
      status: 'active',
      permissions: ['kyc_approval', 'user_moderation'],
      assignedTicketsCount: 9,
      actionsCount: 614,
      lastActive: Date.now() - 1000 * 60 * 4,
      joinedAt: Date.now() - 86400000 * 120,
      notes: 'Specialist in European AML passport vetting and biometric matching audits.',
    },
    {
      id: 'emp-003',
      name: 'Kenji Takahashi',
      email: 'kenji.t@dcoine.network',
      phone: '+81 3 5555 0143',
      role: 'manager',
      department: 'Content, CMS & Community',
      avatarUrl: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=200&q=80',
      status: 'active',
      permissions: ['cms_publishing', 'announcements_management', 'news_editorial', 'community_broadcast'],
      assignedTicketsCount: 5,
      actionsCount: 247,
      lastActive: Date.now() - 1000 * 60 * 45,
      joinedAt: Date.now() - 86400000 * 90,
      notes: 'Manages official announcements, market research blogs, and homepage campaigns.',
    },
    {
      id: 'emp-004',
      name: 'Sophia Al-Mansoor',
      email: 'sophia.m@dcoine.network',
      phone: '+971 4 312 8900',
      role: 'moderator',
      department: 'P2P Escrow & Disputes',
      avatarUrl: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=200&q=80',
      status: 'active',
      permissions: ['p2p_disputes', 'suspicious_flagging'],
      assignedTicketsCount: 18,
      actionsCount: 429,
      lastActive: Date.now() - 1000 * 60 * 18,
      joinedAt: Date.now() - 86400000 * 60,
      notes: 'Handles high-volume Middle East & Asian fiat banking transfer receipts verification.',
    },
    {
      id: 'emp-005',
      name: "David O'Connor",
      email: 'david.oc@dcoine.network',
      phone: '+1 (555) 489-3321',
      role: 'moderator',
      department: 'Risk & Transaction Audit',
      avatarUrl: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&w=200&q=80',
      status: 'suspended',
      permissions: ['transaction_audit'],
      assignedTicketsCount: 0,
      actionsCount: 118,
      lastActive: Date.now() - 86400000 * 7,
      joinedAt: Date.now() - 86400000 * 200,
      notes: 'Temporary access restriction pending internal security review rotation.',
    },
  ];

  public static getEmployees(): Employee[] {
    return this.getItem<Employee[]>('admin_employees_list', this.DEFAULT_EMPLOYEES);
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

  private static DEFAULT_ACTIVITY_LOGS: EmployeeActivityLog[] = [
    {
      id: 'act-001',
      employeeId: 'emp-001',
      employeeName: 'Marcus Vance',
      employeeRole: 'manager',
      actionType: 'p2p_escrow_released',
      actionTitle: 'Released P2P Escrow',
      targetDetails: 'Order #P2P-10492 ($3,500 USDT) - Payment receipt confirmed by bank wire',
      ipAddress: '192.168.1.104',
      timestamp: Date.now() - 1000 * 60 * 15,
      status: 'success',
      notes: 'Seller confirmed fiat receipt after bank delay was resolved.',
    },
    {
      id: 'act-002',
      employeeId: 'emp-002',
      employeeName: 'Elena Rostova',
      employeeRole: 'moderator',
      actionType: 'kyc_approved',
      actionTitle: 'Approved KYC Level 2',
      targetDetails: 'User @oliver_queen (ID: u-88124) - Passport and live face biometric verified',
      ipAddress: '185.220.101.5',
      timestamp: Date.now() - 1000 * 60 * 32,
      status: 'success',
    },
    {
      id: 'act-003',
      employeeId: 'emp-003',
      employeeName: 'Kenji Takahashi',
      employeeRole: 'manager',
      actionType: 'cms_article_published',
      actionTitle: 'Published News Article',
      targetDetails: 'Article: "Bitcoin Surges Past $90K as Institutional Inflows Hit Record High"',
      ipAddress: '118.103.24.99',
      timestamp: Date.now() - 1000 * 60 * 55,
      status: 'success',
    },
    {
      id: 'act-004',
      employeeId: 'emp-004',
      employeeName: 'Sophia Al-Mansoor',
      employeeRole: 'moderator',
      actionType: 'dispute_resolved',
      actionTitle: 'Resolved Escrow Dispute',
      targetDetails: 'Dispute #DISP-9921 - Ruled in favor of Buyer (@dcoin_whale) with signed SWIFT advice',
      ipAddress: '94.200.45.12',
      timestamp: Date.now() - 1000 * 60 * 120,
      status: 'success',
    },
    {
      id: 'act-005',
      employeeId: 'emp-002',
      employeeName: 'Elena Rostova',
      employeeRole: 'moderator',
      actionType: 'kyc_rejected',
      actionTitle: 'Rejected Fraudulent KYC',
      targetDetails: 'User @crypto_ghost - Altered utility bill detected during automated optical check',
      ipAddress: '185.220.101.5',
      timestamp: Date.now() - 1000 * 60 * 180,
      status: 'flagged',
      notes: 'Fraud attempt flagged to Risk and IP blacklisted.',
    },
    {
      id: 'act-006',
      employeeId: 'emp-001',
      employeeName: 'Marcus Vance',
      employeeRole: 'manager',
      actionType: 'user_banned',
      actionTitle: 'Permanently Banned Malicious Account',
      targetDetails: 'User @scam_arbiter - Repeated chargeback attempts on P2P marketplace',
      ipAddress: '192.168.1.104',
      timestamp: Date.now() - 1000 * 60 * 240,
      status: 'success',
    },
    {
      id: 'act-007',
      employeeId: 'emp-003',
      employeeName: 'Kenji Takahashi',
      employeeRole: 'manager',
      actionType: 'ticker_updated',
      actionTitle: 'Updated Header Announcement Ticker',
      targetDetails: 'Added "🚀 Mainnet 2.0 Cloud Mining is live! Earn DC tokens every 24h"',
      ipAddress: '118.103.24.99',
      timestamp: Date.now() - 1000 * 60 * 360,
      status: 'success',
    },
  ];

  public static getEmployeeActivityLogs(employeeId?: string): EmployeeActivityLog[] {
    const list = this.getItem<EmployeeActivityLog[]>('admin_employee_activity_logs', this.DEFAULT_ACTIVITY_LOGS);
    if (employeeId) {
      return list.filter((a) => a.employeeId === employeeId);
    }
    return list;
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
      updatedAt: Date.now(),
    });
    const slots = this.DEFAULT_AD_SLOTS.map((def) => {
      const found = saved.slots?.find((s) => s.id === def.id);
      return found ? { ...def, ...found } : def;
    });
    return { headCode: '', bodyCode: '', ...saved, slots };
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
    circulatingSupply: 14520300,
    minedSupply: 1000000, // 1M DC Combined Mined baseline
    reserveSupply: 30000000, // 30M Platform Reserve
    presaleSupply: 14228810, // 14.2M Strategic Presale
    miningRewardPerBlock: 5.0,
    blockTimeSeconds: 15,
    nextHalvingBlock: 2100000,
    currentBlockHeight: 1489205,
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

  private static DEFAULT_MIGRATION_POLICIES: CoinMigrationPolicy[] = [
    {
      id: 'mig-phase-1',
      phaseName: 'Phase 1: Genesis Mainnet Migration (60% Unlocked)',
      globalReleasePercentage: 60,
      globalLockedPercentage: 40,
      maxTransferCapPerUser: 500000,
      minMinedThreshold: 10,
      requireKycVerification: true,
      isActive: true,
      totalEligibleUsers: 124,
      totalMinedAggregate: 41250890,
      totalAuthorizedForRelease: 24750534, // 60% of mined
      totalRetainedInLockup: 16500356, // 40% locked in custody
      totalKycAutoHeld: 5420100, // Non-KYC miners on hold
      updatedAt: Date.now() - 3600000,
    },
    {
      id: 'mig-phase-2',
      phaseName: 'Phase 2: Milestone 2 Expansion (80% Release)',
      globalReleasePercentage: 80,
      globalLockedPercentage: 20,
      maxTransferCapPerUser: 1000000,
      minMinedThreshold: 25,
      requireKycVerification: true,
      isActive: false,
      totalEligibleUsers: 124,
      totalMinedAggregate: 41250890,
      totalAuthorizedForRelease: 33000712,
      totalRetainedInLockup: 8250178,
      totalKycAutoHeld: 7226800,
      updatedAt: Date.now() - 86400000,
    },
  ];

  private static DEFAULT_USER_MIGRATIONS: UserMigrationStatus[] = [
    {
      userId: 'usr_alex_v',
      walletAddress: '0x71C...4e8B',
      userName: 'Alex Vance',
      userEmail: 'alex.vance@cryptomail.org',
      kycStatus: 'verified',
      totalMined: 382400,
      unlockedMigratableAmount: 229440, // 60%
      lockedReserveAmount: 152960, // 40%
      migrationHoldState: 'active_unlocked',
      alreadyTransferredAmount: 0,
      lastUpdated: Date.now() - 86400000,
    },
    {
      userId: 'usr_liam_o',
      walletAddress: '0x94B...2F19',
      userName: 'Liam O Connor',
      userEmail: 'liam.oc@dublinledger.ie',
      kycStatus: 'pending',
      totalMined: 450000,
      unlockedMigratableAmount: 270000,
      lockedReserveAmount: 180000,
      migrationHoldState: 'auto_hold_kyc_required', // Auto-hold because non-KYC!
      alreadyTransferredAmount: 0,
      lastUpdated: Date.now() - 43200000,
    },
    {
      userId: 'usr_priya_p',
      walletAddress: '0x32A...8E72',
      userName: 'Priya Patel',
      userEmail: 'priya.patel@mumbaitech.in',
      kycStatus: 'verified',
      totalMined: 125000,
      unlockedMigratableAmount: 75000, // 60%
      lockedReserveAmount: 50000, // 40%
      migrationHoldState: 'active_unlocked',
      alreadyTransferredAmount: 0,
      lastUpdated: Date.now() - 12000000,
    },
    {
      userId: 'usr_sarah_c',
      walletAddress: '0x55C...1D90',
      userName: 'Sarah Chen',
      userEmail: 'sarah.chen@pacificdecentral.io',
      kycStatus: 'unverified',
      totalMined: 920000,
      unlockedMigratableAmount: 552000,
      lockedReserveAmount: 368000,
      migrationHoldState: 'auto_hold_kyc_required', // Auto-hold!
      alreadyTransferredAmount: 0,
      lastUpdated: Date.now() - 5000000,
    },
    {
      userId: 'usr_elena_r',
      walletAddress: '0x18B...3F44',
      userName: 'Elena Rostova',
      userEmail: 'elena.rostova@dcoin.internal',
      kycStatus: 'verified',
      totalMined: 640000,
      unlockedMigratableAmount: 384000,
      lockedReserveAmount: 256000,
      migrationHoldState: 'active_unlocked',
      alreadyTransferredAmount: 45000,
      lastUpdated: Date.now() - 1000000,
    },
    {
      userId: 'usr_dcoin_whale',
      walletAddress: '0x88A...99FF',
      userName: 'Crypto Sovereign',
      userEmail: 'whale@genesisnodes.org',
      kycStatus: 'verified',
      totalMined: 1850000,
      unlockedMigratableAmount: 1110000,
      lockedReserveAmount: 740000,
      migrationHoldState: 'active_unlocked',
      alreadyTransferredAmount: 0,
      lastUpdated: Date.now() - 600000,
    },
  ];

  private static DEFAULT_RESERVES: CoinReserveAllocation[] = [
    {
      id: 'res-001',
      category: 'treasury',
      beneficiaryName: 'Platform Reserve Multi-Sig Vault',
      walletAddress: '0x10A981dE8c2B52B7eFeC62c6d48f7d983411a001',
      allocatedAmount: 15000000,
      releasedAmount: 0,
      releaseDate: '2027-01-01',
      status: 'locked',
      notes: 'Strategic long-term platform backing reserve. Immutable time-lock.',
      vestingMonths: 36,
      cliffMonths: 12,
      createdAt: Date.now() - 90 * 86400000,
    },
    {
      id: 'res-002',
      category: 'team',
      beneficiaryName: 'Core Protocol Engineers & Security Team',
      walletAddress: '0x71Fb29B851cC138374e2079234f9a0F98722b4E8',
      allocatedAmount: 8000000,
      releasedAmount: 1000000,
      releaseDate: '2026-12-31',
      status: 'partially_unlocked',
      notes: '4-year linear vesting schedule with quarterly disbursement milestone verification.',
      vestingMonths: 48,
      cliffMonths: 6,
      createdAt: Date.now() - 180 * 86400000,
    },
    {
      id: 'res-003',
      category: 'liquidity',
      beneficiaryName: 'Automated Market Maker & CEX Liquidity Pool',
      walletAddress: '0x32Ab994F8812cE78129Fa0231924519924599A02',
      allocatedAmount: 5000000,
      releasedAmount: 2500000,
      releaseDate: '2026-08-30',
      status: 'partially_unlocked',
      notes: 'Initial decentralized pool depth paired against USDT and ETH.',
      vestingMonths: 12,
      cliffMonths: 0,
      createdAt: Date.now() - 120 * 86400000,
    },
    {
      id: 'res-004',
      category: 'presale',
      beneficiaryName: 'Early Strategic Institutional Angels & Backers',
      walletAddress: '0x991Fe89A2140a7bE3120Fa98103F61314B819441',
      allocatedAmount: 14228810,
      releasedAmount: 4200000,
      releaseDate: '2026-09-15',
      status: 'partially_unlocked',
      notes: 'Private presale round allocations. Subject to 12-month cliff and strict monthly tranche releases.',
      vestingMonths: 18,
      cliffMonths: 6,
      createdAt: Date.now() - 150 * 86400000,
    },
    {
      id: 'res-005',
      category: 'ecosystem',
      beneficiaryName: 'Decentralized Community Grants & Security Bounties',
      walletAddress: '0x62C10a489Fe77c61B9245180Fa441A9b9104A108',
      allocatedAmount: 2000000,
      releasedAmount: 250000,
      releaseDate: '2026-11-01',
      status: 'partially_unlocked',
      notes: 'Funding developer integrations, open-source SDK contributions, and protocol audits.',
      vestingMonths: 24,
      cliffMonths: 0,
      createdAt: Date.now() - 60 * 86400000,
    },
  ];

  private static DEFAULT_ACCOUNT_LOCKS: AccountLockRule[] = [
    {
      id: 'lock-001',
      accountAddress: '0x94B73...2F19',
      accountName: 'Liam O Connor',
      accountEmail: 'liam.oc@dublinledger.ie',
      lockedAmount: 180000,
      isFullBalanceLock: false,
      lockReason: 'Phase 1 Migration 40% Custody Hold - Unverified KYC',
      autoUnlockDate: '2026-12-31',
      status: 'active',
      createdBy: 'System Migration Engine',
      createdAt: Date.now() - 86400000 * 2,
    },
    {
      id: 'lock-002',
      accountAddress: '0x55C19...1D90',
      accountName: 'Sarah Chen',
      accountEmail: 'sarah.chen@pacificdecentral.io',
      lockedAmount: 368000,
      isFullBalanceLock: false,
      lockReason: 'Non-KYC Auto-Hold Security Restriction',
      autoUnlockDate: 'indefinite',
      status: 'active',
      createdBy: 'Compliance Daemon',
      createdAt: Date.now() - 86400000 * 5,
    },
    {
      id: 'lock-003',
      accountAddress: '0x32A44...9F21',
      accountName: 'Elena Rostova',
      accountEmail: 'elena.rostova@dcoin.internal',
      lockedAmount: 50000,
      isFullBalanceLock: false,
      lockReason: 'Verified Merchant Escrow Collateral Security Pledge',
      autoUnlockDate: '2027-06-30',
      status: 'active',
      createdBy: 'Marcus Vance (Admin)',
      createdAt: Date.now() - 86400000 * 15,
    },
  ];

  private static DEFAULT_TRANSFER_REQUESTS: CoinTransferRequest[] = [
    {
      id: 'tx-req-001',
      senderAddress: '0x94B73...2F19',
      senderName: 'Liam O Connor',
      senderEmail: 'liam.oc@dublinledger.ie',
      recipientAddress: '0x112A...990B',
      amount: 25000,
      twoFactorVerified: false,
      kycVerified: false,
      migrationChecked: false,
      status: 'auto_rejected',
      rejectionReason: 'Auto-Rejected: Native DC Coin transfers paused by master administrator circuit breaker & user KYC unverified.',
      ledgerHash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      createdAt: Date.now() - 1000 * 60 * 18,
    },
    {
      id: 'tx-req-002',
      senderAddress: '0x55C19...1D90',
      senderName: 'Sarah Chen',
      senderEmail: 'sarah.chen@pacificdecentral.io',
      recipientAddress: '0x8891...33F1',
      amount: 150000,
      twoFactorVerified: true,
      kycVerified: false,
      migrationChecked: false,
      status: 'auto_rejected',
      rejectionReason: 'Auto-Hold Gated: Non-KYC account attempted DC coin migration withdrawal.',
      ledgerHash: '7f83b1657ff1fc53b92dc18148a1d65dfc2d4b1fa3d677284addd200126d9069',
      createdAt: Date.now() - 1000 * 60 * 45,
    },
    {
      id: 'tx-req-003',
      senderAddress: '0x71C82...4e8B',
      senderName: 'Alex Vance',
      senderEmail: 'alex.vance@cryptomail.org',
      recipientAddress: '0x32A44...9F21',
      amount: 40000,
      twoFactorVerified: true,
      kycVerified: true,
      migrationChecked: true, // within 60% quota
      status: 'pending_admin_review',
      ledgerHash: 'ca978112ca1bbdcafac231b39a23dc4da786eff8147c4e72b9807785afee48bb',
      createdAt: Date.now() - 1000 * 60 * 8,
    },
    {
      id: 'tx-req-004',
      senderAddress: '0x88A19...99FF',
      senderName: 'Crypto Sovereign',
      senderEmail: 'whale@genesisnodes.org',
      recipientAddress: '0x991Fe...9441',
      amount: 500000,
      twoFactorVerified: true,
      kycVerified: true,
      migrationChecked: true,
      status: 'approved',
      ledgerHash: 'b5a2c9b149dcd15b130e8c8b42a65e17d7456535cf7982fb244274c3e85eee49',
      createdAt: Date.now() - 1000 * 60 * 180,
      reviewedAt: Date.now() - 1000 * 60 * 150,
      reviewedBy: 'Marcus Vance (Super Admin)',
      adminNotes: 'Cryptographic identity and source of funds verified against genesis node mining telemetry.',
    },
  ];

  private static DEFAULT_LIVE_MINERS: LiveMinerTelemetry[] = [
    {
      minerId: 'miner-node-01',
      userAddress: '0x88A19...99FF',
      userName: 'Crypto Sovereign (Genesis Farm)',
      hashRateMHs: 485.4,
      validShares: 142890,
      activeWorkers: 16,
      lastHeartbeat: Date.now() - 3000,
      estDailyYieldDC: 320.5,
      status: 'mining',
    },
    {
      minerId: 'miner-node-02',
      userAddress: '0x71C82...4e8B',
      userName: 'Alex Vance (Node Rig 1)',
      hashRateMHs: 142.8,
      validShares: 48120,
      activeWorkers: 4,
      lastHeartbeat: Date.now() - 5000,
      estDailyYieldDC: 94.2,
      status: 'mining',
    },
    {
      minerId: 'miner-node-03',
      userAddress: '0x32A44...9F21',
      userName: 'Elena Rostova (Validator Cluster)',
      hashRateMHs: 218.6,
      validShares: 67910,
      activeWorkers: 8,
      lastHeartbeat: Date.now() - 2000,
      estDailyYieldDC: 144.0,
      status: 'mining',
    },
    {
      minerId: 'miner-node-04',
      userAddress: '0x55C19...1D90',
      userName: 'Sarah Chen (Mobile ASIC)',
      hashRateMHs: 88.2,
      validShares: 24100,
      activeWorkers: 2,
      lastHeartbeat: Date.now() - 8000,
      estDailyYieldDC: 58.1,
      status: 'mining',
    },
    {
      minerId: 'miner-node-05',
      userAddress: '0x94B73...2F19',
      userName: 'Liam O Connor (Dublin Rig)',
      hashRateMHs: 64.0,
      validShares: 18450,
      activeWorkers: 2,
      lastHeartbeat: Date.now() - 12000,
      estDailyYieldDC: 42.2,
      status: 'mining',
    },
    {
      minerId: 'miner-node-06',
      userAddress: '0x32A...8E72',
      userName: 'Priya Patel (Cloud Instance)',
      hashRateMHs: 112.5,
      validShares: 33400,
      activeWorkers: 3,
      lastHeartbeat: Date.now() - 4000,
      estDailyYieldDC: 74.8,
      status: 'mining',
    },
  ];

  public static getCoinTokenomicsConfig(): CoinTokenomicsConfig {
    const saved = this.getItem<CoinTokenomicsConfig>('admin_coin_tokenomics_config', this.DEFAULT_COIN_TOKENOMICS);
    // If saved config still holds legacy 6 and 46 mock values, reset to dynamic DB defaults
    if (saved && (saved.activeMinersCount === 6 || saved.activeReferralsCount === 46)) {
      saved.activeMinersCount = 0;
      saved.activeReferralsCount = 0;
      saved.mining24hMined = 0.0;
      this.setItem('admin_coin_tokenomics_config', saved);
    }
    return saved || this.DEFAULT_COIN_TOKENOMICS;
  }

  public static saveCoinTokenomicsConfig(config: CoinTokenomicsConfig): void {
    this.setItem('admin_coin_tokenomics_config', config);
  }

  public static getMigrationPolicies(): CoinMigrationPolicy[] {
    return this.getItem<CoinMigrationPolicy[]>('admin_coin_migration_policies', this.DEFAULT_MIGRATION_POLICIES);
  }

  public static saveMigrationPolicies(policies: CoinMigrationPolicy[]): void {
    this.setItem('admin_coin_migration_policies', policies);
  }

  public static getActiveMigrationPolicy(): CoinMigrationPolicy {
    const list = this.getMigrationPolicies();
    return list.find((p) => p.isActive) || list[0] || this.DEFAULT_MIGRATION_POLICIES[0];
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
    return this.getItem<CoinReserveAllocation[]>('admin_coin_reserves', this.DEFAULT_RESERVES);
  }

  public static saveReserveAllocations(allocations: CoinReserveAllocation[]): void {
    this.setItem('admin_coin_reserves', allocations);
  }

  public static getAccountLockRules(): AccountLockRule[] {
    return this.getItem<AccountLockRule[]>('admin_coin_account_locks', this.DEFAULT_ACCOUNT_LOCKS);
  }

  public static saveAccountLockRules(rules: AccountLockRule[]): void {
    this.setItem('admin_coin_account_locks', rules);
  }

  public static getCoinTransferRequests(): CoinTransferRequest[] {
    return this.getItem<CoinTransferRequest[]>('admin_coin_transfer_requests', this.DEFAULT_TRANSFER_REQUESTS);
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
