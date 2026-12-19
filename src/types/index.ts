export type NetworkId =
  | 'dcoine'
  | 'ethereum'
  | 'bsc'
  | 'solana'
  | 'polygon'
  | 'arbitrum'
  | 'base'
  | 'sidra'
  | 'tron'
  | (string & {});

export interface BlockchainNetwork {
  id: NetworkId;
  name: string;
  symbol: string;
  rpcUrl: string;
  chainId: number;
  explorerUrl: string;
  iconBg: string;
  badgeColor: string;
  iconUrl?: string;
  isCustom?: boolean;
  evm?: boolean;
}

export type TokenListingStatus = 'active' | 'coming_soon' | 'delisted';

export interface TokenItem {
  id: string;
  symbol: string;
  name: string;
  network: NetworkId;
  contractAddress?: string;
  decimals: number;
  balance: number;
  priceUsd: number;
  change24h: number;
  iconUrl?: string;
  isCustom?: boolean;
  enabledInSwap?: boolean;
  lockedBalance?: number; // Mined DC locked in native platform wallet
  /** Admin listing lifecycle. Delisted/coming-soon tokens can only swap against platform prices. */
  listingStatus?: TokenListingStatus;
  /** Price the platform charges when a user buys this token from the platform (USD per token). */
  platformSellPriceUsd?: number;
  /** Price the platform pays when a user sells this token to the platform (USD per token). */
  platformBuyPriceUsd?: number;
  /** Maximum USD volume users may buy from the platform. 0 / blank = unlimited. */
  purchaseLimitUsd?: number;
}

export interface KycApplication {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  fullName: string;
  dateOfBirth?: string;
  country: string;
  documentType: 'passport' | 'national_id' | 'drivers_license' | 'residence_permit';
  documentNumber: string;
  frontImageUrl: string;
  selfieImageUrl: string;
  status: 'pending' | 'approved' | 'rejected';
  submittedAt: number;
  reviewedAt?: number;
  reviewedBy?: string;
  rejectionReason?: string;
  adminNotes?: string;
}

export interface PlatformTokenStat {
  tokenId: string;
  soldUsd: number;
  boughtUsd: number;
  lastUpdated: number;
}

export interface PlatformSwapLedgerEntry {
  id: string;
  tokenId: string;
  tokenSymbol: string;
  direction: 'user_buy' | 'user_sell';
  usdAmount: number;
  receivedSymbol: string;
  receivedAmount: number;
  userId?: string;
  userEmail?: string;
  txHash: string;
  createdAt: number;
}

export interface UserWallet {
  id: string;
  name: string;
  address: string;
  mnemonicPhrase?: string; // 12-word seed
  privateKey?: string;
  network: NetworkId;
  isExternal?: boolean;
  provider?: string;
  createdAt: number;
  isNative?: boolean; // Platform native DC wallet
  lockedBalance?: number; // Mined DC locked permanently in native wallet
  isAuthorized?: boolean; // Real Web3 provider authorized
  /** Separate wallet transaction password (never the account password). */
  passwordHash?: string;
  passwordSalt?: string;
  passwordSetAt?: number;
  /** 'pin' = six-digit transaction PIN; 'password' = legacy free-form secret. */
  passwordKind?: 'pin' | 'password';
  /**
   * One wallet supports every chain. EVM chains share `address`; non-EVM
   * families store their derived receiving address here (solana, tron).
   */
  chainAddresses?: Record<string, string>;
}

export interface MiningSession {
  isActive: boolean;
  startTime: number | null; // ms
  endTime: number | null; // ms (24h after start)
  baseRatePerHour: number; // 1/24 = 0.041667 DC/hr (24h = 1 DC)
  boostMultiplier: number; // Multiplier from active referrals
  boostClicks?: number; // Manual boost clicks (0-5), 5 clicks = +1 DC / 24h
  lastBoostClickAt?: number | null; // ms epoch of last boost click (15s cooldown gate)
  currentSessionMined: number;
  totalMinedLifetime: number;
  lastClaimTime: number | null;
  consecutiveDays: number;
  referralRatePerActiveRef?: number; // 0.1/24 = 0.004167 DC/hr (10 active refs = 1 DC/24h)
  lockedMinedBalance?: number;
}

export interface Referee {
  id: string;
  /** Profile id of the downline member (for notified-state updates). */
  memberId?: string;
  name: string;
  email: string;
  joinedAt: number;
  status: 'active' | 'idle';
  dcoinEarnedBonus: number;
  /** True when the signed-in referrer already nudged this member. */
  notified?: boolean;
  notifiedAt?: number | null;
}

/** A downline account with its live mining status. */
export interface ReferralTeamMember {
  id: string;
  name: string;
  email: string;
  joinedAt: number;
  depth: number;
  mining: boolean;
  dcoinEarnedBonus: number;
  notified?: boolean;
  notifiedAt?: string | null;
}

/** One member of the chain that invited the signed-in user (nearest first). */
export interface ReferralUplineMember {
  id: string;
  username: string;
  referralCode: string;
  mining: boolean;
}

export interface UserProfile {
  id: string;
  username: string;
  email: string;
  password?: string;
  referralCode: string;
  referredBy?: string;
  role: 'user' | 'admin' | 'merchant';
  twoFactorEnabled: boolean;
  twoFactorSecret?: string;
  isMerchant: boolean;
  merchantSecurityPledge: number;
  /** Lifecycle of the merchant application (separate from the approved flag). */
  merchantStatus?: 'none' | 'pending' | 'approved' | 'rejected';
  merchantApplicationId?: string;
  merchantBusinessName?: string;
  merchantFeeDiscountPercent?: number;
  kycStatus: 'unverified' | 'pending' | 'verified' | 'rejected';
  avatarUrl: string;
  country?: string;
  preferredCurrency?: string;
  createdAt: number;
  lockedMinedBalance?: number; // Mined DC locked in native platform wallet
  referees?: Referee[];
  phone?: string;
  status?: 'active' | 'suspended';
  isLoggedIn?: boolean;
  lastLogin?: number;
  walletBalance?: number;
  /** Database-backed membership badge (free / vip / platinum / gold / custom). */
  membershipBadge?: string;
  membershipStartedAt?: number | null;
  membershipExpiresAt?: number | null;
}

export interface P2POrder {
  id: string;
  userId: string;
  type: 'buy' | 'sell';
  merchantName: string;
  merchantRating: number; // 0-100%
  completedOrdersCount: number;
  cryptoSymbol: string;
  fiatCurrency: string;
  price: number;
  minLimit: number;
  maxLimit: number;
  availableAmount: number;
  paymentMethods: string[];
  terms: string;
  status: 'active' | 'paused' | 'completed' | 'cancelled';
  avgReleaseTimeMinutes: number;
  createdAt: number;
  merchantEmail?: string;
  merchantPhone?: string;
  location?: string;
  country?: string;
  ipAddress?: string;
  buyerName?: string;
  buyerEmail?: string;
  buyerPhone?: string;
  sellerName?: string;
  sellerEmail?: string;
  sellerPhone?: string;
  /** Settlement chain of the advertised asset when it exists on multiple chains. */
  network?: NetworkId;
}

export type MerchantApplicationStatus = 'pending' | 'approved' | 'rejected';

/** Real merchant onboarding request reviewed by an administrator. */
export interface MerchantApplication {
  id: string;
  userId: string;
  username: string;
  email: string;
  businessName: string;
  country: string;
  contactPhone: string;
  telegram?: string;
  paymentMethods: string[];
  monthlyVolumeUsd: number;
  securityPledgeUsdt: number;
  experience: string;
  status: MerchantApplicationStatus;
  adminNotes?: string;
  reviewedBy?: string;
  reviewedAt?: number;
  submittedAt: number;
}

export interface P2PTrade {
  id: string;
  orderId: string;
  type: 'buy' | 'sell';
  buyerId: string;
  buyerName: string;
  sellerId: string;
  sellerName: string;
  cryptoSymbol: string;
  cryptoAmount: number;
  fiatCurrency: string;
  fiatAmount: number;
  paymentMethod: string;
  status: 'waiting_payment' | 'paid_escrow_locked' | 'released' | 'disputed' | 'cancelled';
  escrowLockedAt: number;
  expiresAt: number;
  escrowTxHash: string;
  /** Settlement chain of the traded asset when it exists on multiple chains. */
  network?: NetworkId;
  /** Exact token id that was locked (chain-specific variants stay distinct). */
  escrowTokenId?: string;
  /** Gross amount the seller locked before platform commission. */
  grossAmount?: number;
  /** Platform commission retained from the trade. */
  feeAmount?: number;
  /** Net amount released to the buyer. */
  netAmount?: number;
  /** Delisted coins settle through the platform treasury vault. */
  settlement?: 'onchain_escrow' | 'platform_vault';
  messages: Array<{
    id: string;
    sender: string;
    text: string;
    timestamp: number;
    isSystem?: boolean;
  }>;
}

export interface TransactionRecord {
  id: string;
  type:
    | 'mine'
    | 'deposit'
    | 'withdraw'
    | 'swap'
    | 'p2p_buy'
    | 'p2p_sell'
    | 'referral'
    | 'send'
    | 'receive'
    | 'transfer'
    | 'pool_join'
    | 'pool_exit'
    | 'pool_earning';
  symbol: string;
  amount: number;
  fiatValue?: number;
  network: NetworkId | string;
  hash: string;
  from?: string;
  to?: string;
  status: 'completed' | 'pending' | 'failed';
  timestamp: number;
  fee?: number;
  /** 'in' when funds arrived, 'out' when they left the account. */
  direction?: 'in' | 'out';
  /** Dcoine account id the funds moved to/from (user-to-user transfers). */
  counterpartyId?: string;
  counterpartyName?: string;
  counterpartyAddress?: string;
  /** Admin-selected fee type used for the transfer (normal/express/vip/...). */
  feeTier?: string;
  gasFee?: number;
  poolId?: string;
  fromUserName?: string;
  fromUserEmail?: string;
  toUserName?: string;
  toUserEmail?: string;
  blockNumber?: number;
  gasUsed?: string;
  chain?: string;
  memo?: string;
  note?: string;
}

/** Immutable product activity trail (signup, login, mining, deposits, swaps, P2P...). */
export interface UserActivityLog {
  id: string;
  userId: string;
  actionType:
    | 'signup'
    | 'login'
    | 'logout'
    | 'referral'
    | 'mining_start'
    | 'mining_claim'
    | 'deposit'
    | 'withdraw'
    | 'swap'
    | 'p2p_ad'
    | 'p2p_trade'
    | 'wallet_add_chain'
    | 'wallet_add_token'
    | string;
  title: string;
  metadata?: Record<string, unknown>;
  createdAt: number;
}

export interface RevenueRecord {
  id: string;
  type: 'p2p_sell' | 'swap_sell' | 'ad_revenue';
  title: string;
  grossAmount: number;
  platformFeeAmount: number;
  feeRatePercent: number;
  currency: string;
  timestamp: number;
  status: 'credited' | 'settled' | 'pending';
  sourceDetails: {
    tradeId?: string;
    txHash?: string;
    network?: string;
    adNetwork?: string;
    userOrMerchant?: string;
    impressionCount?: number;
  };
}

/** Free-form key/value rows managed from Admin → Global Platform Settings. */
export interface AdminCustomSetting {
  id: string;
  key: string;
  value: string;
  updatedAt: number;
}

export interface FullSiteSettings {
  siteName: string;
  siteUrl: string;
  supportEmail: string;
  supportTelegram: string;
  supportPhone: string;
  maintenanceMode: boolean;
  maintenanceNotice: string;
  baseMiningRate: number;
  sessionDurationHours: number;
  minWithdrawalDcoin: number;
  referralMiningBonusPercent: number;
  minDepositUsd: number;
  maxDepositUsd: number;
  minWithdrawalUsd: number;
  dailyWithdrawalLimitUsd: number;
  gasMultiplier: number;
  swapFeePercent: number;
  p2pSellFeePercent: number;
  treasuryWalletAddress: string;
  enforce2FaWithdrawals: boolean;
  enforceKycP2P: boolean;
  autoFreezeSuspicious: boolean;
}

export interface IntegrationSettings {
  geminiApiKey: string;
  rpcDcoineEndpoint: string;
  etherscanApiKey: string;
  bscscanApiKey: string;
  polygonRpc: string;
  solanaRpc: string;
  coinGeckoApiKey: string;
  webhookUrl: string;
  webhookSecret: string;
  metaTitle: string;
  metaDescription: string;
  metaKeywords: string;
  ogImageUrl: string;
  twitterHandle: string;
  canonicalUrl: string;
  robotsTxt: string;
  googleAnalyticsId: string;
  metaPixelId: string;
  tikTokPixelId: string;
  googleTagManagerId: string;
  adSensePublisherId: string;
  enableHeaderBanner: boolean;
  enableSidebarBanner: boolean;
  enableMiningBanner: boolean;
  simulatedAdsRevenueUsd: number;
}

export interface AdminProfileSettings {
  name: string;
  username: string;
  email: string;
  phone: string;
  country: string;
  avatarUrl: string;
  roleTitle: string;
  twoFactorEnabled: boolean;
  twoFactorSecret: string;
}

export interface NewsComment {
  id: string;
  userId: string;
  userName: string;
  userAvatar?: string;
  text: string;
  timestamp: number;
  likes: number;
}

export interface NewsArticle {
  id: string;
  title: string;
  excerpt: string;
  content: string;
  source: string;
  sourceUrl: string;
  imageUrl: string;
  category: 'Bitcoin' | 'Ethereum' | 'DeFi' | 'Dcoine' | 'Regulation' | 'Markets' | 'Layer 2' | string;
  publishedAt: string;
  readTime: string;
  likes: number;
  comments: NewsComment[];
}

export interface DAppItem {
  id: string;
  name: string;
  category: 'DEX' | 'DeFi' | 'NFT' | 'Staking' | 'Bridge' | 'Gaming';
  description: string;
  url: string;
  iconBg: string;
  badge: string;
  rating: number;
  chain: string;
}

export interface SwapConfig {
  enabled: boolean;
  maintenanceMessage: string;
  announcementBanner: string;
  allowCustomTokens: boolean;
  defaultFromToken: string;
  defaultToToken: string;
  protocolFeePercent: number;
  feeCollectorAddress: string;
  routerName: string;
  routerContractAddress: string;
  factoryContractAddress: string;
  estimatedGasFee: string;
  gasLimit: number;
  defaultSlippage: number;
  slippagePresets: number[];
  minSwapAmountUsd: number;
  maxSwapAmountUsd: number;
  priceImpactWarningPercent: number;
  supportedNetworks: NetworkId[];
}

export interface AdminSettings {
  apiKeys: {
    rpcDcoineEndpoint: string;
    etherscanApiKey: string;
    coinGeckoApiKey: string;
    supabaseProjectUrl: string;
    supabaseAnonKey: string;
    bscscanApiKey: string;
    customWebhookSecret: string;
  };
  seo: {
    googleSearchConsoleTag: string;
    googleAnalyticsId: string;
    googleTagManagerId: string;
    facebookPixelId: string;
    googleDomainVerification: string;
    customMetaKeywords: string;
  };
  emails: Array<{
    id: string;
    subject: string;
    body: string;
    recipientGroup: 'all' | 'miners' | 'merchants';
    scheduledFor?: string;
    status: 'sent' | 'scheduled' | 'draft';
    sentAt?: number;
  }>;
  miningConfig: {
    baseRatePerHour: number;
    sessionDurationHours: number;
    referralBonusPercent: number;
    minWithdrawalDcoin: number;
  };
  pages: Array<{
    id: string;
    slug: string;
    title: string;
    content: string;
    isPublished: boolean;
    updatedAt: number;
  }>;
  swapConfig: SwapConfig;
  commissionConfig?: PlatformCommissionConfig;
}

export interface CommissionRule {
  id: string;
  name: string;
  category: 'all' | 'p2p' | 'swap';
  buyRatePercent: number;
  sellRatePercent: number;
  minFeeUsd: number;
  fixedFeeUsd: number;
  description: string;
  isActive: boolean;
  isDefault?: boolean;
  createdAt: number;
}

export interface PlatformCommissionConfig {
  isPublished: boolean; // Master toggle to publish or hide commission rates across pages
  p2pBuyRatePercent: number;
  p2pSellRatePercent: number;
  swapBuyRatePercent: number;
  swapSellRatePercent: number;
  treasuryWalletAddress: string;
  discountTokenSymbol: string;
  discountPercent: number;
  rules: CommissionRule[];
}

export interface AnnouncementItem {
  id: string;
  text: string;
  linkText?: string;
  linkUrl?: string;
  type: 'info' | 'urgent' | 'event' | 'reward' | 'update';
  isActive: boolean;
  priority: number;
  createdAt: number;
}

export interface AnnouncementSettings {
  isPublished: boolean; // Toggle to publish or hide ticker bar across all pages
  speedSeconds: number; // e.g. 25
  allowDismiss: boolean;
}

export interface AppNotification {
  id: string;
  recipientRole: 'all' | 'user' | 'admin';
  userId?: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'alert' | 'trade' | 'mining';
  linkTab?: string;
  isRead: boolean;
  isMarked?: boolean;
  createdAt: number;
}

export type EmployeeRole = 'manager' | 'moderator' | 'admin' | 'system';
export type EmployeeStatus = 'active' | 'suspended' | 'on_leave';

export interface Employee {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: EmployeeRole;
  department: string;
  avatarUrl: string;
  status: EmployeeStatus;
  permissions: string[];
  assignedTicketsCount: number;
  actionsCount: number;
  lastActive: number;
  joinedAt: number;
  notes?: string;
}

export interface EmployeeActivityLog {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeRole: EmployeeRole;
  actionType:
    | 'kyc_approved'
    | 'kyc_rejected'
    | 'p2p_escrow_released'
    | 'user_banned'
    | 'user_registered'
    | 'dispute_resolved'
    | 'cms_article_published'
    | 'ticker_updated'
    | 'suspicious_flagged'
    | 'refund_approved'
    | 'login';
  actionTitle: string;
  targetDetails: string;
  ipAddress: string;
  timestamp: number;
  status: 'success' | 'flagged' | 'pending_review';
  notes?: string;
}

export interface FAQItem {
  id: string;
  question: string;
  answer: string;
  category: 'general' | 'mining' | 'wallet' | 'p2p' | 'security';
  order: number;
  isPublished: boolean;
  updatedAt: number;
}

export interface CMSHeroContent {
  headline: string;
  highlightWord: string;
  subheadline: string;
  primaryCtaText: string;
  secondaryCtaText: string;
  badgeText: string;
  promoBannerText: string;
  isBannerActive: boolean;
  stats: Array<{ label: string; value: string }>;
  /** Optional hero artwork (uploaded data URL or remote URL). */
  heroImageUrl?: string;
  heroImageAlt?: string;
}

/** Site-wide brand assets managed from the CMS. */
export interface SiteBranding {
  siteName: string;
  tagline: string;
  logoUrl: string;
  faviconUrl: string;
  pwaIconUrl: string;
  /** Coin artwork shown on the mining reactor. */
  miningCoinImageUrl: string;
  /** Coin artwork shown on the login / signup modal. */
  authCoinImageUrl: string;
  /** Brand mark embedded in the centre of deposit QR codes. */
  qrCenterLogoUrl: string;
  /** DCOIN artwork used in deposit / withdrawal / send / swap / P2P coin selectors. */
  coinSelectorLogoUrl: string;
  /** Logo shown on secure-link pages (invite, email confirmation, password reset). */
  authPageLogoUrl: string;
  /** Logo embedded in transactional emails (served from /api/email-logo). */
  emailLogoUrl: string;
}

/** A single navigation / social link. */
export interface SiteNavLink {
  id: string;
  label: string;
  url: string;
  /** Lucide icon key (e.g. twitter, telegram, globe) or a custom image URL. */
  icon?: string;
  isPublished: boolean;
  openInNewTab?: boolean;
}

/** Footer column grouping a title with its links. */
export interface SiteFooterSection {
  id: string;
  title: string;
  body?: string;
  links: SiteNavLink[];
  isPublished: boolean;
}

/** Header, footer and social configuration shared by every page. */
export interface SiteChromeSettings {
  headerLinks: SiteNavLink[];
  footerSections: SiteFooterSection[];
  socialLinks: SiteNavLink[];
  footerNote: string;
}

export type PageBlockType = 'text' | 'hero' | 'image' | 'video' | 'feature_grid' | 'cta' | 'html';
export type PageAlignment = 'left' | 'center' | 'right';
export type PageContainerWidth = 'narrow' | 'medium' | 'wide' | 'full';
export type PagePadding = 'compact' | 'normal' | 'relaxed' | 'spacious';
export type PageBgTheme = 'slate_dark' | 'slate_card' | 'amber_subtle' | 'midnight_gradient' | 'transparent';
export type PageAccentColor = 'amber' | 'emerald' | 'blue' | 'purple';

export interface CMSPageBlock {
  id: string;
  type: PageBlockType;
  heading?: string;
  subheading?: string;
  text?: string;
  imageUrl?: string;
  imageAlt?: string;
  imageCaption?: string;
  videoUrl?: string; // YouTube, Vimeo, or MP4 URL
  ctaText?: string;
  ctaUrl?: string;
  alignment: PageAlignment;
  containerWidth: PageContainerWidth;
  paddingY: PagePadding;
  bgTheme: PageBgTheme;
  accentColor: PageAccentColor;
  hasBorder?: boolean;
}

export interface CMSPageSEO {
  metaTitle: string;
  metaDescription: string;
  tags: string[];
  ogTitle: string;
  ogDescription: string;
  ogImageUrl: string;
  canonicalUrl: string;
  robotsDirective: 'index, follow' | 'noindex, nofollow' | 'noindex, follow';
  schemaType: 'WebPage' | 'Article' | 'AboutPage' | 'FAQPage' | 'ContactPage';
}

export interface CMSPage {
  id: string;
  slug: string;
  title: string;
  subtitle?: string;
  isPublished: boolean;
  createdAt: number;
  updatedAt: number;
  author?: string;
  blocks: CMSPageBlock[];
  seo: CMSPageSEO;
  isSystemPage?: boolean;
}

/**
 * Admin-editable blocks shown inside the sign-in / create-account modal.
 * A block can be text, a link, a button, or any combination of the three.
 */
export type AuthContentKind = 'text' | 'link' | 'button' | 'both';
export type AuthContentPlacement = 'login' | 'signup' | 'both';

export interface AuthContentSection {
  id: string;
  title?: string;
  kind: AuthContentKind;
  text?: string;
  linkLabel?: string;
  linkUrl?: string;
  buttonLabel?: string;
  placement: AuthContentPlacement;
  isPublished: boolean;
  order: number;
  createdAt: number;
  updatedAt: number;
}

// ================= NATIVE DC COIN & TOKENOMICS MANAGEMENT =================

export interface CoinTokenomicsConfig {
  totalSupply: number; // e.g. 100,000,000 DC
  minablePoolCap?: number; // Total minable pool cap (e.g. 40,000,000 DC)
  circulatingSupply: number;
  minedSupply: number;
  reserveSupply: number;
  presaleSupply: number;
  miningRewardPerBlock: number; // e.g. 5 DC
  blockTimeSeconds: number; // e.g. 15s
  nextHalvingBlock: number;
  currentBlockHeight: number;
  baseMiningRatePerUser24h?: number; // Base DC mined per active user per 24 hours (default: 1.0 DC)
  referralMiningRatePerRef24h?: number; // Booster DC mined per active referral per 24 hours (default: 0.1 DC)
  activeMinersCount?: number; // Platform active users mining
  activeReferralsCount?: number; // Platform active referrals boosting mining
  mining24hMined?: number; // DC mined in last 24h
  previous24hMined?: number; // DC mined in previous 24h period
  transfersGloballyEnabled: boolean; // Master circuit breaker (default: false / Auto-Reject)
  require2FAForTransfers: boolean; // default: true
  requireAdminApprovalForTransfers: boolean; // default: true
  strictKycEnforcedForMigration: boolean; // default: true / Non-KYC auto-hold
  updatedAt: number;
}

export interface CoinMigrationPolicy {
  id: string;
  phaseName: string; // e.g. "Phase 1: Genesis Mainnet Migration"
  globalReleasePercentage: number; // e.g. 60 for 60%
  globalLockedPercentage: number; // 40 for 40%
  maxTransferCapPerUser: number; // Max DC per individual in this phase
  minMinedThreshold: number; // Min mined DC to participate
  requireKycVerification: boolean; // Strict KYC required
  isActive: boolean;
  totalEligibleUsers: number;
  totalMinedAggregate: number; // e.g. 40,000,000 DC
  totalAuthorizedForRelease: number; // e.g. 24,000,000 DC at 60%
  totalRetainedInLockup: number; // e.g. 16,000,000 DC at 40%
  totalKycAutoHeld: number; // DC belonging to unverified miners held in automatic compliance hold
  updatedAt: number;
}

export interface UserMigrationStatus {
  userId: string;
  walletAddress: string;
  userName: string;
  userEmail: string;
  kycStatus: 'verified' | 'pending' | 'unverified' | 'rejected';
  totalMined: number;
  unlockedMigratableAmount: number; // 60% of total mined (if KYC verified)
  lockedReserveAmount: number; // 40% retained in custody
  migrationHoldState: 'active_unlocked' | 'auto_hold_kyc_required' | 'admin_restricted';
  alreadyTransferredAmount: number;
  customOverridePercentage?: number; // Optional admin override
  lastUpdated: number;
}

export type ReserveCategory = 'treasury' | 'team' | 'ecosystem' | 'presale' | 'liquidity' | 'custom';

export interface CoinReserveAllocation {
  id: string;
  category: ReserveCategory;
  beneficiaryName: string;
  walletAddress: string;
  allocatedAmount: number;
  releasedAmount: number;
  releaseDate: string; // YYYY-MM-DD
  status: 'locked' | 'partially_unlocked' | 'fully_unlocked' | 'revoked';
  notes?: string;
  vestingMonths?: number;
  cliffMonths?: number;
  createdAt: number;
}

export interface CoinVestingSchedule {
  id: string;
  allocationId: string;
  beneficiaryName: string;
  cliffMonths: number;
  vestingDurationMonths: number;
  frequency: 'daily' | 'monthly' | 'quarterly';
  totalAmount: number;
  disbursedAmount: number;
  lastDisbursedAt: number | null;
  nextDisbursementAt: number;
  status: 'active' | 'completed' | 'paused';
}

export interface AccountLockRule {
  id: string;
  accountAddress: string;
  accountName: string;
  accountEmail: string;
  lockedAmount: number;
  isFullBalanceLock: boolean;
  lockReason: string;
  autoUnlockDate: string; // YYYY-MM-DD or 'indefinite'
  status: 'active' | 'unlocked' | 'overridden';
  createdBy: string;
  createdAt: number;
}

export type TransferReviewStatus = 'auto_rejected' | 'pending_admin_review' | 'approved' | 'rejected';

export interface CoinTransferRequest {
  id: string;
  senderAddress: string;
  senderName: string;
  senderEmail: string;
  recipientAddress: string;
  amount: number;
  twoFactorVerified: boolean;
  kycVerified: boolean;
  migrationChecked: boolean;
  status: TransferReviewStatus;
  rejectionReason?: string;
  ledgerHash: string; // Cryptographic SHA-256 verifiable hash
  createdAt: number;
  reviewedAt?: number;
  reviewedBy?: string;
  adminNotes?: string;
}

export interface LiveMinerTelemetry {
  minerId: string;
  userAddress: string;
  userName: string;
  hashRateMHs: number;
  validShares: number;
  activeWorkers: number;
  lastHeartbeat: number;
  estDailyYieldDC: number;
  status: 'online' | 'mining' | 'idle' | 'suspended';
}

// ================= ADS MANAGEMENT (Admin editable CTA ads) =================

export type AdSlotId = 'claim' | 'start_mining' | 'boost_mining';

export interface AdSlotConfig {
  id: AdSlotId;
  label: string;
  enabled: boolean;
  code: string; // Raw HTML / ad network snippet
  height: number; // iframe height in px
}

export interface AdsManagementConfig {
  isPublished: boolean;
  slots: AdSlotConfig[];
  /** Global ad/verification code injected into <head> on every frontend page (e.g. Monetag multitag). */
  headCode?: string;
  /** Global ad code injected at the end of <body> on every frontend page. */
  bodyCode?: string;
  /**
   * Rewarded-ad script injected into the top-level <head>. It must define
   * `window.dcoineShowRewardedAd(done)` and call done('rewarded') only after the
   * ad completes. Used by the Boost button.
   */
  rewardedCode?: string;
  /**
   * Interstitial script injected into the top-level <head>. It must define
   * `window.dcoineShowInterstitial(slot, done)` for the claim/start_mining
   * buttons.
   */
  interstitialCode?: string;
  updatedAt: number;
}

// ================= MINING ASSISTANT (paid auto-claim) =================

export interface MiningAssistantSettings {
  enabled: boolean;
  network: string;
  networkLabel: string;
  tokenSymbol: string;
  tokenContract: string;
  tokenDecimals: number;
  payAddress: string;
  minConfirmations: number;
  headline: string;
  tagline: string;
  ctaLabel: string;
  instructions: string;
  pageHeaderLabel: string;
  pageHeaderTitle: string;
  pageHeaderSubtitle: string;
  heroBadge: string;
  heroImageUrl: string;
  heroCtaLabel: string;
  heroCtaUrl: string;
  paymentCardTitle: string;
  paymentCardSubtitle: string;
  paymentCardImageUrl: string;
  paymentCardFooterNote: string;
  plansTitle: string;
  plansSubtitle: string;
  prizeSectionTitle: string;
  prizeSectionSubtitle: string;
  prizeRulesText: string;
  usageSectionTitle: string;
  usageSectionSubtitle: string;
  /** Ordered block keys: built-ins + `custom:<section id>`. */
  pageLayout: string[];
  updatedAt?: number;
}

export type MiningAssistantPrizeTierKey = 'weekly' | 'monthly' | 'annual';

export interface MiningAssistantSection {
  id: string;
  title: string;
  body: string;
  image_url: string;
  image_alt: string;
  link_label: string;
  link_url: string;
  is_published: boolean;
  sort_order: number;
  created_at: string;
  updated_at?: string;
}

export interface MiningAssistantPrizeTier {
  tier: MiningAssistantPrizeTierKey;
  label: string;
  required_cycles: number;
  period_unit: 'weeks' | 'months' | 'years';
  pool_amount: number;
  currency: string;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface MiningAssistantPrizeWinner {
  id: string;
  tier: MiningAssistantPrizeTierKey;
  user_id?: string | null;
  winner_name: string;
  avatar_url?: string | null;
  prize_amount: number;
  prize_currency: string;
  plan_name: string;
  round_label: string;
  note: string;
  is_published: boolean;
  awarded_at: string;
  created_at: string;
  updated_at?: string;
  user_username?: string | null;
  user_email?: string | null;
}

export interface MiningAssistantPrizeProgress {
  tier: MiningAssistantPrizeTierKey;
  label: string;
  required_cycles: number;
  period_unit: 'weeks' | 'months' | 'years';
  pool_amount: number;
  currency: string;
  is_active: boolean;
  streak: number;
  eligible: boolean;
  remaining: number;
}

export interface MiningAssistantPublicState {
  enabled: boolean;
  settings: Partial<MiningAssistantSettings>;
  plans: MiningAssistantPlan[];
  prize_tiers: MiningAssistantPrizeTier[];
  winners: MiningAssistantPrizeWinner[];
  sections: MiningAssistantSection[];
  usage: {
    active_users: number;
    active_subscriptions?: number;
  };
  eligibility: Record<string, MiningAssistantPrizeProgress> | null;
}

export interface MiningAssistantEligibleUser {
  user_id: string;
  username?: string | null;
  email?: string | null;
  tiers: Array<{
    tier: MiningAssistantPrizeTierKey;
    label: string;
    streak: number;
    required_cycles: number;
    eligible: boolean;
  }>;
}

export interface MiningAssistantMemberOption {
  id: string;
  username?: string | null;
  email?: string | null;
}

export interface MiningAssistantPlan {
  id: string;
  slug: string;
  name: string;
  description: string;
  duration_days: number;
  first_price_usdt: number;
  regular_price_usdt: number;
  /** Effective price for the signed-in user (first purchase vs regular). */
  price_usdt: number;
  is_trial: boolean;
  is_active?: boolean;
  badge: string;
  discount_percent: number;
  sort_order: number;
  /** Lottery prize tier this plan feeds (weekly / monthly / annual). */
  prize_tier?: string;
  /** False when a lifetime trial was already used. */
  available: boolean;
}

/** A browser/app instance the user marked as trusted (skips app-unlock PIN). */
export interface TrustedDevice {
  device_id: string;
  label: string;
  user_agent?: string;
  created_at: string;
  last_seen_at?: string;
}

/** Per-user device-lock preferences (DB-backed, cached locally). */
export interface UserSecuritySettings {
  device_lock_enabled: boolean;
  inactivity_minutes: number;
  require_pin_for_transactions: boolean;
  device_trusted: boolean;
  trusted_devices: TrustedDevice[];
}

export interface MiningAssistantSubscription {
  id: string;
  user_id?: string;
  plan_id?: string | null;
  plan_name: string;
  plan_slug?: string;
  duration_days: number;
  price_usdt: number;
  amount_received_usdt?: number | null;
  is_trial: boolean;
  is_first_purchase?: boolean;
  status:
    | 'awaiting_payment'
    | 'verifying'
    | 'active'
    | 'expired'
    | 'rejected'
    | 'cancelled';
  chain?: string;
  token_symbol?: string;
  token_contract?: string;
  prize_tier?: string;
  pay_address?: string;
  payer_address?: string | null;
  tx_hash?: string | null;
  block_number?: number | null;
  started_at?: string | null;
  expires_at?: string | null;
  verified_at?: string | null;
  verified_by?: string | null;
  rejection_reason?: string | null;
  last_auto_claim_at?: string | null;
  auto_claim_count?: number;
  auto_claimed_total?: number;
  created_at: string;
  updated_at?: string;
}

export interface MiningAssistantClaim {
  id: number;
  claimed_amount: number;
  status: string;
  detail?: string | null;
  created_at: string;
}

export interface MiningAssistantState {
  plans: MiningAssistantPlan[];
  active: MiningAssistantSubscription | null;
  history: MiningAssistantSubscription[];
  claims: MiningAssistantClaim[];
  trial_used: boolean;
  mining_active: boolean;
  mining_end_time: string | null;
  prize_progress?: Record<string, MiningAssistantPrizeProgress>;
}

export interface MiningAssistantPaymentRequest {
  success: boolean;
  error?: string;
  subscription_id: string;
  plan_id: string;
  plan_name: string;
  price_usdt: number;
  first_purchase: boolean;
  duration_days: number;
  network: string;
  network_label: string;
  token_symbol: string;
  token_contract: string;
  token_decimals: number;
  pay_address: string;
  min_confirmations: number;
  /** Present when resuming a pending request that already has a submitted hash. */
  existing_tx_hash?: string;
  status?: MiningAssistantSubscription['status'];
}

export interface MiningAssistantAdminSubscription extends MiningAssistantSubscription {
  username?: string | null;
  email?: string | null;
  referral_code?: string | null;
  referred_by?: string | null;
  kyc_status?: string | null;
  account_status?: string | null;
  country?: string | null;
  avatar_url?: string | null;
  member_since?: string | null;
  wallet_address?: string | null;
  wallet_network?: string | null;
  dcoin_balance?: number | null;
  dcoin_locked?: number | null;
  mining_active?: boolean | null;
  mining_end_time?: string | null;
  total_mined_lifetime?: number | null;
  claim_count?: number;
}

export interface MiningAssistantAdminOverview {
  plans: MiningAssistantPlan[];
  subscriptions: MiningAssistantAdminSubscription[];
  settings?: Partial<MiningAssistantSettings>;
  sections?: MiningAssistantSection[];
  prize_tiers?: MiningAssistantPrizeTier[];
  prize_winners?: MiningAssistantPrizeWinner[];
  eligible_users?: MiningAssistantEligibleUser[];
  members?: MiningAssistantMemberOption[];
  stats: {
    total_subscriptions: number;
    active_subscriptions: number;
    active_users?: number;
    pending_payments: number;
    trial_activations: number;
    revenue_usdt: number;
    auto_claims: number;
  };
}



/* ============================================================================
   MEMBERSHIP BADGES, PLANS & PURCHASES
   ========================================================================== */

export type MembershipBillingPeriod = 'monthly' | 'yearly';

export interface MembershipBadgeDefinition {
  id?: string;
  slug: string;
  name: string;
  description: string;
  color: string;
  icon: string;
  sort_order?: number;
  is_active?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface MembershipPlan {
  id: string;
  slug: string;
  name: string;
  description: string;
  badge_slug: string;
  badge_name: string;
  badge_color: string;
  badge_icon: string;
  billing_period: MembershipBillingPeriod;
  duration_days: number;
  price_usdt: number;
  compare_at_price_usdt?: number | null;
  assistant_days: number;
  badge_text: string;
  is_featured: boolean;
  is_active: boolean;
  sort_order: number;
  active_purchases?: number;
  total_purchases?: number;
  created_at?: string;
  updated_at?: string;
}

export interface MembershipStatus {
  badge_slug: string;
  name: string;
  description: string;
  color: string;
  icon: string;
  active: boolean;
  started_at: string | null;
  expires_at: string | null;
}

export type MembershipPurchaseStatus =
  | 'awaiting_payment'
  | 'verifying'
  | 'active'
  | 'expired'
  | 'rejected'
  | 'cancelled';

export interface MembershipPurchase {
  id: string;
  user_id?: string;
  plan_id?: string | null;
  plan_slug?: string;
  plan_name: string;
  badge_slug: string;
  badge_name?: string;
  badge_color?: string;
  badge_icon?: string;
  billing_period: MembershipBillingPeriod;
  duration_days: number;
  assistant_days: number;
  price_usdt: number;
  amount_received_usdt?: number | null;
  status: MembershipPurchaseStatus;
  chain?: string;
  token_symbol?: string;
  token_contract?: string;
  pay_address?: string;
  payer_address?: string | null;
  tx_hash?: string | null;
  block_number?: number | null;
  confirmations?: number;
  verified_at?: string | null;
  verified_by?: string | null;
  rejection_reason?: string | null;
  started_at?: string | null;
  expires_at?: string | null;
  assistant_until?: string | null;
  created_at: string;
  updated_at?: string;
  username?: string | null;
  email?: string | null;
  referral_code?: string | null;
}

export interface MembershipPaymentRequest {
  success: boolean;
  error?: string;
  purchase_id: string;
  plan_id: string;
  plan_slug?: string;
  plan_name: string;
  badge_slug: string;
  badge_name: string;
  badge_color: string;
  badge_icon: string;
  billing_period: MembershipBillingPeriod;
  duration_days: number;
  assistant_days: number;
  price_usdt: number;
  network: string;
  network_label: string;
  token_symbol: string;
  token_contract: string;
  token_decimals: number;
  pay_address: string;
  min_confirmations: number;
  existing_tx_hash?: string | null;
  status?: MembershipPurchaseStatus;
  /** True when a zero-cost plan (or already-paid plan) activated immediately. */
  activated?: boolean;
  /** Present on immediate activations / already-active responses. */
  started_at?: string | null;
  expires_at?: string | null;
  assistant_until?: string | null;
  already_active?: boolean;
}

export interface MembershipState {
  success?: boolean;
  badges: MembershipBadgeDefinition[];
  plans: MembershipPlan[];
  membership: MembershipStatus;
  history: MembershipPurchase[];
}

export interface AdminUserMembershipState {
  success: boolean;
  error?: string;
  user_id?: string;
  badge_slug?: string;
  stored_badge_slug?: string;
  badge_name?: string;
  badge_color?: string;
  badge_icon?: string;
  active?: boolean;
  started_at?: string | null;
  expires_at?: string | null;
  assistant_active?: boolean;
  assistant_plan_name?: string | null;
  assistant_expires_at?: string | null;
  badges?: MembershipBadgeDefinition[];
}

export interface MembershipAdminOverview {
  badges: MembershipBadgeDefinition[];
  plans: MembershipPlan[];
  purchases: MembershipPurchase[];
  stats: {
    total_purchases: number;
    active_members: number;
    pending_payments: number;
    revenue_usdt: number;
    assistant_days_active: number;
    members_by_badge: Record<string, number>;
  };
}

/* ============================================================================
   WALLET LEDGER, FEE TIERS AND LIQUIDITY POOLS
   ========================================================================== */

/** One row of the merged, database-authoritative wallet ledger. */
export interface WalletLedgerEntry {
  id: string;
  source: 'transaction' | 'p2p_wallet';
  type: TransactionRecord['type'];
  symbol: string;
  amount: number;
  fiatValue?: number | null;
  direction: 'in' | 'out';
  status: 'completed' | 'pending' | 'failed';
  hash?: string | null;
  network?: string | null;
  chain?: string | null;
  fee?: number | null;
  gasFee?: number | null;
  feeTier?: string | null;
  fromAddress?: string | null;
  toAddress?: string | null;
  counterpartyId?: string | null;
  counterpartyName?: string | null;
  blockNumber?: number | null;
  note?: string | null;
  memo?: string | null;
  poolId?: string | null;
  createdAt: string;
}

/** Admin-managed Express / VIP / Normal fee type. */
export type FeeScope = 'internal' | 'external';

export interface FeeTier {
  id: string;
  scope?: FeeScope;
  label: string;
  description: string;
  percent_fee: number;
  flat_fee_usd: number;
  min_fee_usd: number;
  max_fee_usd: number;
  speed_label: string;
  eta_label: string;
  requires_membership: boolean;
  membership_tier: 'any' | 'plus' | 'vip';
  chain_availability: string[];
  applies_to: string[];
  is_active: boolean;
  sort_order: number;
}

export interface FeeTierList {
  scope?: FeeScope;
  membership_tier: 'standard' | 'plus' | 'vip';
  tiers: FeeTier[];
}

/** Server-side fee quote for a send / transfer / withdrawal. */
export interface FeeQuote {
  available: boolean;
  fee_tier: string;
  scope?: FeeScope;
  label?: string;
  percent_fee?: number;
  flat_fee_usd?: number;
  min_fee_usd?: number;
  max_fee_usd?: number;
  fee_usd?: number | null;
  fee_amount?: number | null;
  amount_usd?: number;
  membership_tier?: string;
  chain_availability?: string[];
  reason?: string | null;
}

export type PoolStatus = 'active' | 'paused' | 'ended' | 'coming_soon';

export interface PoolConfig {
  id: string;
  name: string;
  pair_label: string;
  base_token_id: string;
  quote_token_id: string;
  base_symbol?: string;
  quote_symbol?: string;
  base_price_usd?: number | null;
  quote_price_usd?: number | null;
  status: PoolStatus;
  earning_rate_percent: number;
  earning_period: 'daily' | 'weekly' | 'monthly';
  min_stake_usd: number;
  max_stake_usd: number;
  min_duration_days: number;
  rules_text: string;
  benefits: string[];
  badge: string;
  sort_order: number;
  is_active?: boolean;
  joined_users?: number;
  running_positions?: number;
  total_staked_usd?: number;
  total_earnings_usd?: number;
}

export interface PoolPosition {
  id: string;
  pool_id: string;
  pool_name?: string;
  pair_label?: string;
  base_token_id?: string;
  quote_token_id?: string;
  base_symbol?: string;
  quote_symbol?: string;
  base_amount: number;
  quote_amount: number;
  usd_value: number;
  earning_rate_percent: number;
  earning_period: 'daily' | 'weekly' | 'monthly';
  status: 'running' | 'ended' | 'cancelled';
  started_at: string;
  ends_at: string;
  ended_at?: string | null;
  earnings_total: number;
  min_duration_days?: number;
  rules_text?: string;
  user_id?: string;
  user_name?: string;
  user_email?: string;
}

export interface PoolEarning {
  id: string;
  position_id: string;
  pool_id: string;
  token_id: string;
  symbol?: string;
  amount: number;
  usd_value: number;
  note: string;
  created_at: string;
}

export interface PoolBonusWinner {
  id: string;
  display_name: string;
  amount: number;
  currency: string;
  pool_id?: string | null;
  pool_name?: string | null;
  period_label: string;
  note: string;
  avatar_url: string;
  is_published?: boolean;
  sort_order: number;
}

export interface PoolSettings {
  enabled: boolean;
  pageHeaderLabel: string;
  pageHeaderTitle: string;
  pageHeaderSubtitle: string;
  heroBadge: string;
  heroTitle: string;
  heroImageUrl: string;
  heroCtaLabel: string;
  heroCtaUrl: string;
  howItWorksTitle: string;
  howItWorksText: string;
  bonusEnabled: boolean;
  bonusTitle: string;
  bonusAmount: string;
  bonusCurrency: string;
  bonusMinimumStakeUsd: number;
  bonusRulesText: string;
  rulesTitle: string;
  rulesText: string;
  pageLayout: string[];
  faq?: { question: string; answer: string }[];
  updatedAt?: number;
}

export interface PoolPublicState {
  settings: Partial<PoolSettings>;
  pools: PoolConfig[];
  winners: PoolBonusWinner[];
  stats: {
    joined_users: number;
    total_staked_usd: number;
    active_pools: number;
  };
}

export interface PoolUserState {
  positions: PoolPosition[];
  earnings: PoolEarning[];
  totals: {
    running_positions: number;
    joined_positions: number;
    staked_usd: number;
    earnings_usd: number;
  };
}

export interface PoolAdminOverview {
  pools: PoolConfig[];
  positions: PoolPosition[];
  bonusWinners: Array<PoolBonusWinner & { is_published?: boolean }>;
  settings: Partial<PoolSettings>;
}

export interface PlatformEarningsSummary {
  since: string;
  days: number;
  totals: Array<{ source_type: string; amount_usd: number; count: number }>;
  recent: Array<{
    id: string;
    source_type: string;
    reference_id?: string | null;
    amount_usd: number;
    asset_symbol?: string | null;
    asset_amount?: number | null;
    is_swept_to_treasury?: boolean;
    created_at: string;
  }>;
  lifetime: number;
  micro_earnings: number;
}

export interface FeeTierOverview {
  tiers: FeeTier[];
  scopes?: { internal: number; external: number };
  membership: { vip: number; plus: number; standard: number };
}

export interface FeeRecipientResolution {
  matched: boolean;
  scope: FeeScope | 'unknown';
  kind: 'user' | 'wallet' | 'address' | 'unknown';
  recipient_id?: string;
  username?: string;
  address?: string;
  wallet_id?: string;
  network?: string | null;
  detected_network?: string;
  reason?: string;
}
