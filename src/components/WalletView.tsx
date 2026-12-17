import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  WalletCards,
  Plus,
  ArrowDownLeft,
  ArrowUpRight,
  RefreshCw,
  Copy,
  Check,
  QrCode,
  Key,
  ShieldCheck,
  AlertTriangle,
  ChevronDown,
  Coins,
  ExternalLink,
  Lock,
  Layers,
  Sparkles,
  X,
  Eye,
  EyeOff,
  Search,
  Pencil,
  Trash2,
  Loader2,
  Send,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { BlockchainNetwork, FeeRecipientResolution, FeeTier, NetworkId, TokenItem, TransactionRecord, UserWallet, WalletLedgerEntry } from '../types';
import { StorageService } from '../services/storage';
import { BalanceService } from '../services/balanceService';
import { ServerSync } from '../services/serverSync';
import { WalletLedgerService } from '../services/walletLedger';
import { FeeService } from '../services/fees';
import { FeeTierSelect } from './FeeTierSelect';
import {
  generateAddress,
  generateTxHash,
  shortenAddress,
} from '../utils/crypto';
import { createEvmWallet, deriveEvmAddress } from '../utils/evm';
import { keccak256, getBytes } from 'ethers';
import {
  canWithdrawOnChain,
  formatUnits,
  getTokenOnChainBalance,
  hasInjectedEvm,
  hasTronLink,
  networkSupportsOnChainReads,
  parseUnits,
  sendEvmNative,
  sendEvmToken,
  sendTronTransfer,
  verifyEvmDeposit,
  verifyTronDeposit,
  waitForEvmReceipt,
} from '../services/chainWallet';
import { Web3WalletService, PROVIDER_DOWNLOAD_URLS, buildWalletDeepLink, isMobileWalletBrowser } from '../services/web3Wallet';
import { QRScannerModal } from './QRScannerModal';
import { WalletPasswordModal } from './WalletPasswordModal';
import { CoinIcon } from './CoinIcon';
import { IconSelect } from './IconSelect';
import { AddressQr } from './AddressQr';
import { TermsConsent } from './TermsConsent';
import { networkLabel } from '../utils/networks';
import { popularTokens, MAX_POPULAR_TOKENS } from '../utils/tokenPopularity';
import { getDcoinBalance, isDcoinToken } from '../services/balances';
import { resolveTokenIcon } from '../services/tokenIcons';
import { friendlyError } from '../utils/friendlyError';
import {
  MIN_SEND_USD,
  MIN_TRANSFER_USD,
  belowMinimumUsd,
  minimumMessage,
} from '../utils/minimums';

export interface WalletProviderDef {
  id: string;
  name: string;
  desc: string;
  icon: string;
  category: 'evm' | 'solana' | 'hardware' | 'multi';
  badge?: string;
}

export const WALLET_PROVIDERS: WalletProviderDef[] = [
  { id: 'metamask', name: 'MetaMask', desc: 'Popular EVM Browser & Mobile Extension', icon: '🦊', category: 'evm', badge: 'Popular' },
  { id: 'trust', name: 'Trust Wallet', desc: 'Multi-Asset Mobile & Extension', icon: '🛡️', category: 'multi', badge: 'Popular' },
  { id: 'phantom', name: 'Phantom', desc: 'Solana, BTC & Multi-Chain Wallet', icon: '👻', category: 'solana', badge: 'Popular' },
  { id: 'coinbase', name: 'Coinbase Wallet', desc: 'Self-Custody Mobile & Web3 SDK', icon: '🔵', category: 'multi', badge: 'Popular' },
  { id: 'rainbow', name: 'Rainbow', desc: 'Fun & Secure Ethereum / L2 Wallet', icon: '🌈', category: 'evm', badge: 'Top Pick' },
  { id: 'okx', name: 'OKX Wallet', desc: 'Universal Multi-Chain Gateway & DEX', icon: '⬛', category: 'multi', badge: 'Popular' },
  { id: 'rabby', name: 'Rabby Wallet', desc: 'Game-Changing Web3 EVM Extension', icon: '🐰', category: 'evm', badge: 'Top Pick' },
  { id: 'bitget', name: 'Bitget Wallet', desc: 'Multi-Chain Trading & Staking', icon: '🔷', category: 'multi' },
  { id: 'zerion', name: 'Zerion Wallet', desc: 'Smart Web3 & DeFi Portfolio Wallet', icon: '🧬', category: 'evm' },
  { id: 'ledger', name: 'Ledger', desc: 'Hardware Cold Storage via WebHID Bridge', icon: '🔐', category: 'hardware', badge: 'Hardware' },
  { id: 'trezor', name: 'Trezor', desc: 'Open-Source Cold Storage Hardware', icon: '🔒', category: 'hardware', badge: 'Hardware' },
  { id: 'safepal', name: 'SafePal S1', desc: 'Air-Gapped Hardware & App Ecosystem', icon: '🛡️', category: 'hardware', badge: 'Hardware' },
  { id: 'exodus', name: 'Exodus', desc: 'Multi-Currency Desktop & Mobile Vault', icon: '🪐', category: 'multi' },
  { id: 'argent', name: 'Argent', desc: 'Smart Contract & L2 Account Abstraction', icon: '⚡', category: 'evm' },
  { id: 'uniswap', name: 'Uniswap Wallet', desc: 'DeFi Native Mobile & Web3 Swapping', icon: '🦄', category: 'evm' },
  { id: 'backpack', name: 'Backpack', desc: 'Solana, EVM & xNFT Interactive Wallet', icon: '🎒', category: 'solana' },
  { id: 'solflare', name: 'Solflare', desc: 'Premier Solana Web3 Wallet & Staking', icon: '☀️', category: 'solana' },
  { id: 'keplr', name: 'Keplr', desc: 'The Interchain Cosmos & Web3 Gateway', icon: '🪐', category: 'multi' },
  { id: 'brave', name: 'Brave Wallet', desc: 'Built-in Native Privacy Browser Wallet', icon: '🦁', category: 'evm' },
  { id: '1inch', name: '1inch Wallet', desc: 'DeFi Aggregator & Protected Vault', icon: '🦄', category: 'evm' },
  { id: 'ronin', name: 'Ronin Wallet', desc: 'Web3 Gaming & Axie Infinity Ecosystem', icon: '⚔️', category: 'evm' },
  { id: 'tronlink', name: 'TronLink', desc: 'TRON Ecosystem TRC-20 & DApp Gateway', icon: '🔴', category: 'multi' },
  { id: 'sui', name: 'Sui / Petra Wallet', desc: 'Next-Gen Move & High-Throughput L1s', icon: '💧', category: 'multi' },
];

interface WalletViewProps {
  wallets: UserWallet[];
  activeWallet: UserWallet;
  activeNetwork: BlockchainNetwork;
  networks: BlockchainNetwork[];
  tokens: TokenItem[];
  onSelectWallet: (wallet: UserWallet) => void;
  onUpdateWallets: (wallets: UserWallet[]) => void;
  onUpdateTokens: (tokens: TokenItem[]) => void;
  onSelectNetwork: (network: BlockchainNetwork) => void;
  onNetworksChanged: () => void;
}

// Which settlement chains each asset can be deposited/withdrawn on.
const ASSET_CHAIN_MAP: Record<string, NetworkId[]> = {
  DCOIN: ['dcoine'],
  ETH: ['ethereum', 'arbitrum', 'base'],
  USDT: ['ethereum', 'bsc', 'tron', 'polygon', 'arbitrum', 'base'],
  USDC: ['ethereum', 'bsc', 'polygon', 'arbitrum', 'base'],
  BNB: ['bsc'],
  SOL: ['solana'],
  BTC: ['ethereum'],
  SDA: ['sidra'],
  POL: ['polygon'],
  ARB: ['arbitrum'],
  TRX: ['tron'],
};

const EVM_ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/;
const SOLANA_ADDRESS_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const TRON_ADDRESS_RE = /^T[1-9A-HJ-NP-Za-km-z]{33}$/;
const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

function generateBase58(length: number): string {
  const values = new Uint32Array(length);
  crypto.getRandomValues(values);
  let out = '';
  for (let i = 0; i < length; i += 1) out += BASE58_ALPHABET[values[i] % BASE58_ALPHABET.length];
  return out;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

async function sha256(bytes: Uint8Array): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest('SHA-256', toArrayBuffer(bytes));
  return new Uint8Array(digest);
}

function base58Encode(bytes: Uint8Array): string {
  let leadingZeros = 0;
  while (leadingZeros < bytes.length && bytes[leadingZeros] === 0) leadingZeros += 1;

  let value = 0n;
  for (const byte of bytes) value = (value << 8n) | BigInt(byte);

  let out = '';
  while (value > 0n) {
    out = BASE58_ALPHABET[Number(value % 58n)] + out;
    value /= 58n;
  }
  return '1'.repeat(leadingZeros) + out;
}

function base58Decode(input: string): Uint8Array | null {
  let value = 0n;
  for (const char of input) {
    const index = BASE58_ALPHABET.indexOf(char);
    if (index < 0) return null;
    value = value * 58n + BigInt(index);
  }

  const bytes: number[] = [];
  while (value > 0n) {
    bytes.unshift(Number(value % 256n));
    value /= 256n;
  }

  let leadingZeros = 0;
  while (leadingZeros < input.length && input[leadingZeros] === '1') leadingZeros += 1;
  return new Uint8Array([...new Array(leadingZeros).fill(0), ...bytes]);
}

/**
 * A TRON address is the wallet's 20-byte address prefixed with 0x41 and
 * protected by a double-SHA-256 base58check checksum. TRON reuses the same
 * 20-byte account id as EVM chains, so we derive the TRC20 address from the
 * wallet address instead of inventing random bytes. Both networks therefore
 * share the same key material and the TRON address is checksum-valid.
 */
async function deriveTronAddressFromEvm(evmAddress: string): Promise<string> {
  const clean = evmAddress.replace(/^0x/i, '').toLowerCase();
  if (!/^[0-9a-f]{40}$/.test(clean)) {
    // No usable 20-byte account id: fall back to a random base58 body.
    return `T${generateBase58(33)}`;
  }

  const payload = new Uint8Array(21);
  payload[0] = 0x41;
  for (let i = 0; i < 20; i += 1) {
    payload[i + 1] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }

  const checksum = (await sha256(await sha256(payload))).slice(0, 4);
  const full = new Uint8Array(25);
  full.set(payload, 0);
  full.set(checksum, 21);
  return base58Encode(full);
}

async function isValidTronAddress(address: string): Promise<boolean> {
  if (!TRON_ADDRESS_RE.test(address)) return false;
  const decoded = base58Decode(address);
  if (!decoded || decoded.length !== 25 || decoded[0] !== 0x41) return false;

  const payload = decoded.slice(0, 21);
  const checksum = decoded.slice(21);
  const expected = (await sha256(await sha256(payload))).slice(0, 4);
  return checksum.every((byte, index) => byte === expected[index]);
}

function detectAddressFamily(address: string): 'evm' | 'solana' | 'tron' | null {
  const value = address.trim();
  if (EVM_ADDRESS_RE.test(value)) return 'evm';
  if (TRON_ADDRESS_RE.test(value)) return 'tron';
  if (SOLANA_ADDRESS_RE.test(value)) return 'solana';
  return null;
}

function generateSolanaAddress(): string {
  return generateBase58(44);
}

/** Stable per-token key shared with the server checkpoint table. */
function tokenCheckpointKey(token: TokenItem): string {
  return `${(token.contractAddress || 'native').toLowerCase()}:${token.symbol.toUpperCase()}`;
}

/** Stable key for the last on-chain balance we credited/tracked. */
function depositCheckpointKey(walletId: string, networkId: string, token: TokenItem): string {
  return `${walletId}:${networkId}:${tokenCheckpointKey(token)}`;
}

type AddressFamily = 'evm' | 'solana' | 'tron';

function networkAddressFamily(network: BlockchainNetwork): AddressFamily {
  if (network.id === 'solana') return 'solana';
  if (network.id === 'tron') return 'tron';
  return 'evm';
}

/**
 * One wallet works on every chain. EVM chains share the wallet's EVM address;
 * Solana/TRON receiving addresses are stored in `chainAddresses`.
 */
function walletAddressForNetwork(wallet: UserWallet, network: BlockchainNetwork): string {
  const family = networkAddressFamily(network);
  if (family === 'evm' && EVM_ADDRESS_RE.test(wallet.address)) return wallet.address;
  if (family === 'solana' && SOLANA_ADDRESS_RE.test(wallet.address)) return wallet.address;
  if (family === 'tron' && TRON_ADDRESS_RE.test(wallet.address)) return wallet.address;
  return wallet.chainAddresses?.[family] || '';
}

/** Fill in any missing address families so every wallet supports every chain. */
async function withAllChainAddresses(
  wallet: UserWallet
): Promise<{ wallet: UserWallet; changed: boolean }> {
  const chainAddresses = { ...(wallet.chainAddresses || {}) };
  let changed = false;
  let address = wallet.address;

  // Legacy platform wallets were created with an address that did NOT belong to
  // their private key. Repair it so the exported key really controls the funds.
  if (!wallet.isExternal && wallet.privateKey) {
    const derived = deriveEvmAddress(wallet.privateKey);
    if (derived && derived.toLowerCase() !== address.toLowerCase()) {
      address = derived;
      changed = true;
    }
  }

  if (!EVM_ADDRESS_RE.test(address) && !chainAddresses.evm) {
    const derived = wallet.privateKey ? deriveEvmAddress(wallet.privateKey) : null;
    chainAddresses.evm = derived || generateAddress();
    changed = true;
  }

  // Platform wallets use one secp256k1 key for EVM and TRON (both derive the
  // same 20-byte account id), so the TRON address is genuinely signable when the
  // user imports the platform private key into TronLink.
  if (wallet.privateKey && !wallet.isExternal) {
    if (!TRON_ADDRESS_RE.test(address)) {
      const existingValid = chainAddresses.tron
        ? await isValidTronAddress(chainAddresses.tron)
        : false;
      const evmSource = EVM_ADDRESS_RE.test(address) ? address : chainAddresses.evm || address;
      const derivedTron = await deriveTronAddressFromEvm(evmSource);
      if (!existingValid || chainAddresses.tron.toLowerCase() !== derivedTron.toLowerCase()) {
        chainAddresses.tron = derivedTron;
        changed = true;
      }
    }
    // A fabricated Solana address would not be controllable by this key.
    if (chainAddresses.solana && !SOLANA_ADDRESS_RE.test(address)) {
      delete chainAddresses.solana;
      changed = true;
    }
  }

  return changed
    ? { wallet: { ...wallet, address, chainAddresses }, changed }
    : { wallet, changed };
}

function isEvmNetwork(network: BlockchainNetwork): boolean {
  return network.evm !== false && network.id !== 'solana' && network.id !== 'tron';
}

function isValidChainAddress(address: string, network: BlockchainNetwork): boolean {
  const value = address.trim();
  if (!value) return false;
  if (network.id === 'solana') return SOLANA_ADDRESS_RE.test(value);
  if (network.id === 'tron') return TRON_ADDRESS_RE.test(value);
  if (isEvmNetwork(network)) return EVM_ADDRESS_RE.test(value);
  return value.length >= 20;
}

function looksLikeWalletAddress(address: string): boolean {
  const value = address.trim();
  return (
    EVM_ADDRESS_RE.test(value) ||
    TRON_ADDRESS_RE.test(value) ||
    SOLANA_ADDRESS_RE.test(value)
  );
}

const LEDGER_FILTERS = [
  'all',
  'deposit',
  'withdraw',
  'mine',
  'swap',
  'send',
  'receive',
  'transfer',
  'pool',
] as const;

type LedgerFilter = (typeof LEDGER_FILTERS)[number];
type ActivityRow = WalletLedgerEntry & { isPoolType?: boolean };

/** Local storage rows (offline fallback / optimistic) shaped like the DB feed. */
function txToActivityRow(tx: TransactionRecord): ActivityRow {
  const outbound = ['withdraw', 'send', 'pool_join', 'admin_debit'].includes(tx.type);
  return {
    id: tx.id,
    source: 'transaction',
    type: tx.type,
    symbol: tx.symbol,
    amount: tx.amount,
    fiatValue: tx.fiatValue ?? null,
    direction: tx.direction ?? (outbound ? 'out' : 'in'),
    status: tx.status,
    hash: tx.hash ?? null,
    network: (tx.network as string) ?? null,
    chain: tx.chain ?? (tx.network as string) ?? null,
    fee: tx.fee ?? 0,
    gasFee: tx.gasFee ?? null,
    feeTier: tx.feeTier ?? null,
    fromAddress: tx.from ?? null,
    toAddress: tx.to ?? null,
    counterpartyId: tx.counterpartyId ?? null,
    counterpartyName: tx.counterpartyName ?? tx.toUserName ?? tx.fromUserName ?? null,
    blockNumber: tx.blockNumber ?? null,
    note: tx.note ?? tx.memo ?? null,
    memo: tx.memo ?? null,
    poolId: tx.poolId ?? null,
    createdAt: new Date(tx.timestamp).toISOString(),
    isPoolType: tx.type === 'pool_join' || tx.type === 'pool_exit' || tx.type === 'pool_earning',
  };
}

const activityLabel = (type: string): string => {
  switch (type) {
    case 'p2p_buy':
      return 'P2P buy';
    case 'p2p_sell':
      return 'P2P sell';
    case 'pool_join':
      return 'Pool deposit';
    case 'pool_exit':
      return 'Pool exit';
    case 'pool_earning':
      return 'Pool earnings';
    case 'admin_credit':
      return 'Admin credit';
    case 'admin_debit':
      return 'Admin debit';
    default:
      return type.replace('_', ' ');
  }
};

const activityMatchesFilter = (row: ActivityRow, filter: LedgerFilter): boolean => {
  if (filter === 'all') return true;
  if (filter === 'pool') return Boolean(row.isPoolType) || row.type.startsWith('pool_');
  return row.type === filter;
};

const formatLedgerAmount = (value: number | null | undefined): string => {
  if (value === null || value === undefined) return '—';
  if (value === 0) return '0';
  if (Math.abs(value) < 0.00000001) return value.toExponential(6);
  return value.toLocaleString('en-US', { maximumFractionDigits: 8 });
};

const formatUsd = (value: number | null | undefined): string => {
  if (value === null || value === undefined) return '—';
  if (value === 0) return '$0.00';
  if (Math.abs(value) < 0.01) return `$${value.toFixed(10).replace(/0+$/, '')}`;
  return `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 8 })}`;
};

export const WalletView: React.FC<WalletViewProps> = ({
  wallets,
  activeWallet,
  activeNetwork,
  networks,
  tokens,
  onSelectWallet,
  onUpdateWallets,
  onUpdateTokens,
  onSelectNetwork,
  onNetworksChanged,
}) => {
  const allNetworks = networks && networks.length > 0 ? networks : StorageService.getAllNetworks();
  // Modal states
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showConnectModal, setShowConnectModal] = useState(false);
  const [showSwitchModal, setShowSwitchModal] = useState(false);
  const [showDepositModal, setShowDepositModal] = useState(false);
  const [showWithdrawModal, setShowWithdrawModal] = useState(false);
  const [showSendModal, setShowSendModal] = useState(false);
  const [showAddTokenModal, setShowAddTokenModal] = useState(false);
  const [showAddChainModal, setShowAddChainModal] = useState(false);
  const [showKeyDetailsModal, setShowKeyDetailsModal] = useState(false);
  const [showQrScanner, setShowQrScanner] = useState(false);
  const [walletAuthAction, setWalletAuthAction] = useState<{ label: string; run: () => void } | null>(
    null
  );
  const [pinSetupWallet, setPinSetupWallet] = useState<UserWallet | null>(null);

  /** Every value-moving wallet action must pass through the wallet password. */
  const requireWalletAuth = (label: string, run: () => void) => {
    setWalletAuthAction({ label, run });
  };

  // Search & category filter for external wallets
  const [walletSearchQuery, setWalletSearchQuery] = useState('');
  const [walletCategoryFilter, setWalletCategoryFilter] = useState<'all' | 'popular' | 'evm' | 'solana' | 'hardware' | 'multi'>('all');

  // Real Web3 Wallet Authorization states
  const [isConnectingWallet, setIsConnectingWallet] = useState(false);
  const [connectingProviderName, setConnectingProviderName] = useState('');
  const [connectWalletError, setConnectWalletError] = useState<string | null>(null);
  const [installGuideModal, setInstallGuideModal] = useState<{ name: string; url: string; providerId: string } | null>(null);

  // Watch-only address import (real address the user already owns)
  const [watchAddress, setWatchAddress] = useState('');
  const [watchName, setWatchName] = useState('');
  const [watchError, setWatchError] = useState<string | null>(null);

  // Wallet edit & delete management states
  const [editingWalletId, setEditingWalletId] = useState<string | null>(null);
  const [editingWalletName, setEditingWalletName] = useState<string>('');
  const [deletingWalletId, setDeletingWalletId] = useState<string | null>(null);

  // Clipboard
  const [copied, setCopied] = useState(false);
  const [copiedMnemonic, setCopiedMnemonic] = useState(false);
  const [copiedPrivateKey, setCopiedPrivateKey] = useState(false);
  const [revealSecret, setRevealSecret] = useState(false);

  // New Wallet Form state
  const [newWalletName, setNewWalletName] = useState('');
  const [createdSeed, setCreatedSeed] = useState<{ phrase: string; privateKey: string; address: string } | null>(null);

  // Deposit Form state (multi-chain, coin + chain + standard fields)
  const [depositCoin, setDepositCoin] = useState<string>('DCOIN');
  const [depositChain, setDepositChain] = useState<NetworkId>('dcoine');
  const [depositAmount, setDepositAmount] = useState('');
  const [depositMemo, setDepositMemo] = useState('');
  const [depositNote, setDepositNote] = useState('');
  const [depositTxHash, setDepositTxHash] = useState('');
  const [depositSubmitted, setDepositSubmitted] = useState(false);
  const [depositError, setDepositError] = useState<string | null>(null);
  const [depositTermsChecked, setDepositTermsChecked] = useState(false);
  const [verifyingDeposit, setVerifyingDeposit] = useState(false);
  const [depositCredit, setDepositCredit] = useState<{
    amount: number;
    symbol: string;
    hash: string;
    explorerUrl?: string;
  } | null>(null);

  // Automatic on-chain deposit scanning / real balance display.
  const [onChainBalances, setOnChainBalances] = useState<Record<string, number>>(() =>
    StorageService.getOnChainBalances(activeWallet.id)
  );
  const [scanningOnChain, setScanningOnChain] = useState(false);
  const [lastOnChainScan, setLastOnChainScan] = useState<number | null>(null);
  const [depositScanNotice, setDepositScanNotice] = useState<string | null>(null);
  const scanInFlightRef = useRef(false);
  const remoteCheckpointsRef = useRef<Record<string, string> | null>(null);
  const scanContextRef = useRef({ activeWallet, allNetworks, tokens, onUpdateTokens });
  scanContextRef.current = { activeWallet, allNetworks, tokens, onUpdateTokens };

  // Withdraw Form state
  const [selectedWithdrawToken, setSelectedWithdrawToken] = useState<string>('USDT');
  const [withdrawChain, setWithdrawChain] = useState<NetworkId>('bsc');
  const [withdrawAddress, setWithdrawAddress] = useState('');
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawMemo, setWithdrawMemo] = useState('');
  const [withdrawNote, setWithdrawNote] = useState('');
  const [isSubmittingWithdraw, setIsSubmittingWithdraw] = useState(false);
  const [isPreparingWithdrawMax, setIsPreparingWithdrawMax] = useState(false);
  const [withdrawError, setWithdrawError] = useState<string | null>(null);
  const [showWithdrawConfirm, setShowWithdrawConfirm] = useState(false);
  const [withdrawAddressChecked, setWithdrawAddressChecked] = useState(false);
  const [withdrawRiskChecked, setWithdrawRiskChecked] = useState(false);
  const [withdrawTermsChecked, setWithdrawTermsChecked] = useState(false);

  // Send-to-another-user state
  const [sendChain, setSendChain] = useState<NetworkId>('bsc');
  const [sendTokenId, setSendTokenId] = useState<string>('usdt-bsc');
  const [sendRecipient, setSendRecipient] = useState('');
  const [sendAmount, setSendAmount] = useState('');
  const [sendNote, setSendNote] = useState('');
  const [sendError, setSendError] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [isPreparingSendMax, setIsPreparingSendMax] = useState(false);
  const [sendTermsChecked, setSendTermsChecked] = useState(false);
  const [sendSuccess, setSendSuccess] = useState<{
    recipient: string;
    amount: number;
    symbol: string;
    hash: string;
  } | null>(null);

  // Custom Token Form state
  const [customTokenNetwork, setCustomTokenNetwork] = useState<NetworkId>('dcoine');
  const [customTokenContract, setCustomTokenContract] = useState('');
  const [customTokenSymbol, setCustomTokenSymbol] = useState('');
  const [customTokenName, setCustomTokenName] = useState('');
  const [customTokenDecimals, setCustomTokenDecimals] = useState('18');

  // Add Chain form state
  const [customChainName, setCustomChainName] = useState('');
  const [customChainSymbol, setCustomChainSymbol] = useState('');
  const [customChainRpc, setCustomChainRpc] = useState('');
  const [customChainId, setCustomChainId] = useState('');
  const [customChainExplorer, setCustomChainExplorer] = useState('');
  const [customChainDecimals, setCustomChainDecimals] = useState('18');

  // Transaction ledger — database-authoritative, with the local list as fallback.
  const [txHistory, setTxHistory] = useState<TransactionRecord[]>(() => StorageService.getTransactions());
  const [historyFilter, setHistoryFilter] = useState<LedgerFilter>('all');
  const [dbLedger, setDbLedger] = useState<WalletLedgerEntry[] | null>(null);
  const [ledgerLoading, setLedgerLoading] = useState(true);
  const [selectedActivity, setSelectedActivity] = useState<ActivityRow | null>(null);

  // Fee types (Normal / Express / VIP) — default Normal, user switches via dropdown.
  // Two DB-backed structures: internal (Dcoine user -> Dcoine user) and external
  // (wallet / DEX / CEX withdrawal).
  const [internalFeeTiers, setInternalFeeTiers] = useState<FeeTier[]>([]);
  const [externalFeeTiers, setExternalFeeTiers] = useState<FeeTier[]>([]);
  const [feeMembership, setFeeMembership] = useState<string>('standard');
  const [sendFeeTier, setSendFeeTier] = useState('normal');
  const [sendRecipientScope, setSendRecipientScope] = useState<'internal' | 'external'>(
    'internal'
  );
  const [sendRecipientMatched, setSendRecipientMatched] = useState<boolean | null>(null);
  const [sendFeeQuote, setSendFeeQuote] = useState<{
    amount: number | null;
    usd: number | null;
    reason: string | null;
  }>({ amount: null, usd: null, reason: null });
  const [withdrawFeeTier, setWithdrawFeeTier] = useState('normal');
  // Address detection mirrors send: Dcoine platform wallet addresses use the
  // internal fee structure, other wallet/DEX/CEX addresses the external one.
  const [withdrawRecipientScope, setWithdrawRecipientScope] = useState<'internal' | 'external'>(
    'external'
  );
  const [withdrawResolution, setWithdrawResolution] = useState<
    FeeRecipientResolution | null | undefined
  >(undefined);
  const [withdrawFeeQuote, setWithdrawFeeQuote] = useState<{
    amount: number | null;
    usd: number | null;
    reason: string | null;
  }>({ amount: null, usd: null, reason: null });

  const refreshLedger = useCallback(async () => {
    setLedgerLoading(true);
    const rows = await WalletLedgerService.fetch(400);
    setDbLedger(rows);
    setLedgerLoading(false);
  }, []);

  useEffect(() => {
    void refreshLedger();
    void (async () => {
      const [internal, external] = await Promise.all([
        FeeService.getTiers('internal'),
        FeeService.getTiers('external'),
      ]);
      const membership = internal?.membership_tier || external?.membership_tier;
      if (membership) setFeeMembership(membership);
      if (internal) setInternalFeeTiers(internal.tiers || []);
      if (external) setExternalFeeTiers(external.tiers || []);
    })();
  }, [refreshLedger]);

  // Recipient-aware fee scope: Dcoine accounts use internal tiers, wallet
  // addresses / external withdrawals use the external commission tiers.
  const sendFeeTiers = sendRecipientScope === 'external' ? externalFeeTiers : internalFeeTiers;
  const withdrawFeeTiers =
    withdrawRecipientScope === 'internal' ? internalFeeTiers : externalFeeTiers;
  const sendNetwork = allNetworks.find((n) => n.id === sendChain) || allNetworks[0];

  useEffect(() => {
    if (!showSendModal) return;
    const value = sendRecipient.trim();
    if (!value) {
      setSendRecipientScope('internal');
      setSendRecipientMatched(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      void (async () => {
        const resolved = await FeeService.resolveRecipient(value, sendChain);
        if (cancelled) return;
        if (resolved?.scope === 'external') {
          setSendRecipientScope('external');
          setSendRecipientMatched(true);
        } else if (resolved?.scope === 'internal') {
          setSendRecipientScope('internal');
          setSendRecipientMatched(true);
        } else {
          const looksExternal =
            /^0x[a-fA-F0-9]{40}$/.test(value) ||
            /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(value) ||
            /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value);
          setSendRecipientScope(looksExternal ? 'external' : 'internal');
          setSendRecipientMatched(resolved ? false : null);
        }
      })();
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [showSendModal, sendRecipient, sendChain]);

  useEffect(() => {
    setSendFeeTier('normal');
    setSendFeeQuote({ amount: null, usd: null, reason: null });
    setSendError(null);
  }, [sendRecipientScope]);

  // The real on-chain balance is the primary balance whenever it is available;
  // the platform ledger is only a fallback until the first scan completes.
  const currentProfile = StorageService.getUser();
  const branding = StorageService.getSiteBranding();
  /** DCOIN picks up the admin-configured selector logo; other coins keep their official artwork. */
  const coinSelectorIcon = (token: TokenItem): string | undefined =>
    isDcoinToken(token) ? branding.coinSelectorLogoUrl || token.iconUrl : token.iconUrl;
  const effectiveBalance = (token: TokenItem): number => {
    // DCOIN is a platform asset: it is never read from an external chain, and
    // it stays visible even when an imported wallet is selected.
    if (isDcoinToken(token)) return Number(token.balance) || 0;
    const ledger = Number(token.balance) || 0;
    if (activeWallet.isExternal) {
      // Imported wallets only own what the chain scan found.
      return onChainBalances[token.id] ?? 0;
    }
    // Native vault: platform ledger and chain scan can differ (deposits are
    // credited to the ledger before the next scan). Show the larger real
    // holding instead of hiding a funded USDT/ETH balance behind a stale 0.
    return Math.max(onChainBalances[token.id] ?? 0, ledger);
  };

  const dcoinHolding = getDcoinBalance(tokens, currentProfile);
  const totalBalanceUsd = tokens.reduce((sum, token) => sum + effectiveBalance(token) * token.priceUsd, 0);
  const dcoinBalance = dcoinHolding.total;
  const nonDcTokens = tokens.filter((t) => t.id !== 'dcoin' && effectiveBalance(t) > 0);

  // Show every coin that was added to the wallet, including zero balances.
  // When the same coin exists on several chains, only the chains that actually
  // hold a balance are listed. If none of them hold anything, the coin appears
  // once using the currently selected wallet chain (or its first variant).
  const visibleTokens = (() => {
    const bySymbol = new Map<string, TokenItem[]>();
    for (const token of tokens) {
      const key = token.symbol.toUpperCase();
      const list = bySymbol.get(key);
      if (list) list.push(token);
      else bySymbol.set(key, [token]);
    }

    const rows: TokenItem[] = [];
    for (const variants of bySymbol.values()) {
      const held = variants.filter(
        (token) => effectiveBalance(token) > 0 || (token.lockedBalance || 0) > 0
      );
      if (held.length > 0) {
        rows.push(...held);
        continue;
      }
      // External wallets only show DCOIN when they actually hold some.
      rows.push(variants.find((token) => token.network === activeNetwork.id) || variants[0]);
    }

    const rank = (token: TokenItem) => {
      if (token.symbol.toUpperCase() === 'DCOIN') return 0;
      return effectiveBalance(token) > 0 || (token.lockedBalance || 0) > 0 ? 1 : 2;
    };
    return rows.sort((a, b) => rank(a) - rank(b) || a.symbol.localeCompare(b.symbol));
  })();

  const chainsForSymbol = (symbol: string): BlockchainNetwork[] => {
    const tokenChains = tokens
      .filter((t) => t.symbol.toUpperCase() === symbol.toUpperCase())
      .map((t) => t.network);
    const mapped = ASSET_CHAIN_MAP[symbol.toUpperCase()] || [];
    const ids = Array.from(new Set([...tokenChains, ...mapped]));
    return allNetworks.filter((n) => ids.includes(n.id));
  };

  const tokenForSymbolOnChain = (symbol: string, chainId: NetworkId): TokenItem | undefined =>
    tokens.find((t) => t.symbol === symbol && t.network === chainId) ||
    tokens.find((t) => t.symbol === symbol);

  /** Every chain that actually lists at least one token. */
  const chainOptionsForTokens = (): BlockchainNetwork[] => {
    const ids = new Set(tokens.map((t) => t.network));
    return allNetworks.filter((n) => ids.has(n.id));
  };

  /**
   * Chains that can move value out of the wallet. DCOIN (DC) is locked, so the
   * Dcoine mainnet is never offered for send or withdraw.
   */
  const transferChainOptions = (): BlockchainNetwork[] => {
    const ids = new Set(tokens.filter((t) => !isDcoinToken(t)).map((t) => t.network));
    return allNetworks.filter((n) => ids.has(n.id));
  };

  /**
   * Coins offered after a chain is selected: most popular first (USDT, native
   * assets, majors) with the currently selected coin kept visible even if it
   * falls outside the popular cut-off.
   */
  const popularOptionsForChain = (chainId: NetworkId, selectedSymbol?: string): TokenItem[] => {
    const list = tokens.filter((t) => t.network === chainId);
    const popular = popularTokens(list);
    const selected = selectedSymbol
      ? list.find((t) => t.symbol.toUpperCase() === selectedSymbol.toUpperCase())
      : undefined;
    if (selected && !popular.some((t) => t.id === selected.id)) {
      return [selected, ...popular.slice(0, MAX_POPULAR_TOKENS - 1)];
    }
    return popular;
  };

  /** Spendable balance for a coin symbol, using the real on-chain balance when known. */
  const availableForSymbol = (symbol: string): number =>
    tokens
      .filter((t) => t.symbol.toUpperCase() === symbol.toUpperCase())
      .reduce((sum, t) => sum + effectiveBalance(t), 0);

  const depositNetwork =
    allNetworks.find((n) => n.id === depositChain) || allNetworks[0];
  const depositChainTokens = popularOptionsForChain(depositNetwork.id, depositCoin);
  const depositToken =
    depositChainTokens.find((t) => t.symbol.toUpperCase() === depositCoin.toUpperCase()) ||
    depositChainTokens[0] ||
    tokens[0];
  const depositTokenChains = chainsForSymbol(depositToken?.symbol || depositCoin);
  const depositAddress = activeWallet
    ? walletAddressForNetwork(activeWallet, depositNetwork)
    : '';

  const withdrawNetwork =
    allNetworks.find((n) => n.id === withdrawChain) || allNetworks[0];
  // DCOIN (DC) is a locked platform coin: it can be mined, but never moved out
  // of the wallet through send, withdraw, swap, P2P or another account.
  const transferableTokens = tokens.filter((t) => !isDcoinToken(t));
  const withdrawChainTokens = popularOptionsForChain(withdrawNetwork.id, selectedWithdrawToken)
    .filter((t) => !isDcoinToken(t));
  const withdrawToken =
    withdrawChainTokens.find((t) => t.symbol.toUpperCase() === selectedWithdrawToken.toUpperCase()) ||
    withdrawChainTokens[0] ||
    transferableTokens[0] ||
    tokens[0];
  const withdrawSymbol = withdrawToken?.symbol || selectedWithdrawToken;
  const withdrawTokenChains = chainsForSymbol(withdrawSymbol);

  // Available balance shown in the withdrawal/chain section (locked mined DC excluded).
  const withdrawVariants = tokens.filter((t) => t.symbol === withdrawSymbol);
  const withdrawLocked =
    withdrawSymbol === 'DCOIN'
      ? withdrawVariants.reduce((sum, t) => sum + (Number(t.lockedBalance) || 0), 0)
      : 0;
  const withdrawAvailable = Math.max(
    0,
    withdrawVariants.reduce((sum, t) => sum + effectiveBalance(t), 0) - withdrawLocked
  );

  /** Coins offered in the Send dialog for the selected chain (popular first). */
  const sendChainTokens = (() => {
    const list = transferableTokens.filter((t) => t.network === sendChain);
    const popular = popularTokens(list);
    const selected = list.find((t) => t.id === sendTokenId);
    if (selected && !popular.some((t) => t.id === selected.id)) {
      return [selected, ...popular.slice(0, MAX_POPULAR_TOKENS - 1)];
    }
    return popular;
  })();
  const sendToken =
    sendChainTokens.find((t) => t.id === sendTokenId) ||
    sendChainTokens[0] ||
    transferableTokens[0] ||
    tokens[0];
  const sendAvailable = sendToken
    ? Math.max(
        0,
        effectiveBalance(sendToken) -
          (isDcoinToken(sendToken) ? Number(sendToken.lockedBalance) || 0 : 0)
      )
    : 0;

  useEffect(() => {
    if (!showWithdrawModal) return;
    const value = withdrawAddress.trim();
    if (!value) {
      setWithdrawRecipientScope('external');
      setWithdrawResolution(undefined);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      void (async () => {
        const resolved = await FeeService.resolveRecipient(value, withdrawChain);
        if (cancelled) return;
        setWithdrawResolution(resolved);
        if (resolved?.scope === 'internal') {
          setWithdrawRecipientScope('internal');
        } else {
          setWithdrawRecipientScope('external');
        }
      })();
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [showWithdrawModal, withdrawAddress, withdrawChain]);

  useEffect(() => {
    setWithdrawFeeTier('normal');
    setWithdrawFeeQuote({ amount: null, usd: null, reason: null });
  }, [withdrawRecipientScope]);

  // Server fee quotes for the selected fee type (defaults to Normal).
  useEffect(() => {
    const tokenId = sendToken?.id;
    const amount = Number(sendAmount);
    if (!showSendModal || !tokenId || !Number.isFinite(amount) || amount <= 0) {
      setSendFeeQuote({ amount: null, usd: null, reason: null });
      return;
    }
    let cancelled = false;
    void (async () => {
      const quote = await FeeService.quote(
        'send',
        tokenId,
        amount,
        sendFeeTier,
        sendRecipientScope
      );
      if (cancelled) return;
      setSendFeeQuote({
        amount: quote?.fee_amount ?? null,
        usd: quote?.fee_usd ?? null,
        reason:
          quote && quote.available === false
            ? quote.reason || 'That fee type is not available for this send.'
            : null,
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [showSendModal, sendToken?.id, sendAmount, sendFeeTier, sendRecipientScope]);

  useEffect(() => {
    const tokenId = withdrawToken?.id;
    const amount = Number(withdrawAmount);
    if (!showWithdrawModal || !tokenId || !Number.isFinite(amount) || amount <= 0) {
      setWithdrawFeeQuote({ amount: null, usd: null, reason: null });
      return;
    }
    let cancelled = false;
    void (async () => {
      const quote = await FeeService.quote(
        'withdraw',
        tokenId,
        amount,
        withdrawFeeTier,
        withdrawRecipientScope
      );
      if (cancelled) return;
      setWithdrawFeeQuote({
        amount: quote?.fee_amount ?? null,
        usd: quote?.fee_usd ?? null,
        reason:
          quote && quote.available === false
            ? quote.reason || 'That fee type is not available for this withdrawal.'
            : null,
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [
    showWithdrawModal,
    withdrawToken?.id,
    withdrawAmount,
    withdrawFeeTier,
    withdrawRecipientScope,
  ]);

  const openSendModal = () => {
    const first =      popularTokens(transferableTokens.filter((t) => t.network === sendChain))[0] ||
      transferableTokens[0] ||
      tokens[0];
    setSendChain(first?.network || 'bsc');
    setSendTokenId(first?.id || 'usdt-bsc');
    setSendRecipient('');
    setSendRecipientScope('internal');
    setSendRecipientMatched(null);
    setSendFeeTier('normal');
    setSendFeeQuote({ amount: null, usd: null, reason: null });
    setSendAmount('');
    setSendNote('');
    setSendError(null);
    setSendTermsChecked(false);
    setSendSuccess(null);
    setShowSendModal(true);
  };

  const handleSendChainChange = (next: NetworkId) => {
    setSendChain(next);
    const first = popularTokens(transferableTokens.filter((t) => t.network === next))[0];
    if (first) setSendTokenId(first.id);
    setSendError(null);
  };

  /** Pick the most popular coin when the user switches the deposit chain. */
  const handleDepositChainChange = (next: NetworkId) => {
    setDepositChain(next);
    setDepositError(null);
    const list = popularOptionsForChain(next);
    if (!list.some((t) => t.symbol.toUpperCase() === depositCoin.toUpperCase())) {
      setDepositCoin(list[0]?.symbol || 'DCOIN');
    }
  };

  /** Pick the most popular coin when the user switches the withdrawal chain. */
  const handleWithdrawChainChange = (next: NetworkId) => {
    setWithdrawChain(next);
    const list = popularOptionsForChain(next).filter((t) => !isDcoinToken(t));
    if (!list.some((t) => t.symbol.toUpperCase() === selectedWithdrawToken.toUpperCase())) {
      setSelectedWithdrawToken(list[0]?.symbol || 'USDT');
    }
  };

  // Every wallet supports every chain: make sure it has an address for each family.
  useEffect(() => {
    if (!activeWallet) return;
    let cancelled = false;
    (async () => {
      const { wallet: normalized, changed } = await withAllChainAddresses(activeWallet);
      if (cancelled || !changed) return;
      const updated = wallets.some((w) => w.id === normalized.id)
        ? wallets.map((w) => (w.id === normalized.id ? normalized : w))
        : [...wallets, normalized];
      onUpdateWallets(updated);
      StorageService.saveWallets(updated);
      onSelectWallet(normalized);
    })();
    return () => {
      cancelled = true;
    };
  }, [activeWallet?.id, activeWallet?.address, wallets.length]);

  /**
   * Scan every supported chain for balance increases on this wallet and credit
   * them to the platform ledger exactly once. Checkpoints are persisted both
   * locally and on the server, so the same deposit can never be credited twice
   * across browsers or devices.
   */
  const scanOnChainDeposits = useCallback(
    async (reason: 'auto' | 'manual' | 'deposit' = 'auto') => {
      const {
        activeWallet,
        allNetworks,
        tokens,
        onUpdateTokens,
      } = scanContextRef.current;
      if (scanInFlightRef.current || !activeWallet) return;

      const user = StorageService.getUser();
      const isPlatformWallet = !activeWallet.isExternal;
      scanInFlightRef.current = true;
      setScanningOnChain(true);

      try {
        if (user && remoteCheckpointsRef.current === null) {
          remoteCheckpointsRef.current =
            (await ServerSync.fetchChainCheckpoints(user.id)) || {};
        }
        const remote = remoteCheckpointsRef.current || {};
        const checkpoints: Record<string, string> = { ...StorageService.getChainCheckpoints() };
        for (const [key, raw] of Object.entries(remote)) {
          const existing = checkpoints[key];
          if (existing === undefined) {
            checkpoints[key] = raw;
            continue;
          }
          try {
            if (BigInt(raw) > BigInt(existing)) checkpoints[key] = raw;
          } catch {}
        }

        type DetectedCredit = {
          tokenId: string;
          symbol: string;
          decimals: number;
          priceUsd: number;
          amount: number;
          networkId: string;
          address: string;
        };

        const targets = allNetworks.filter(
          (network) =>
            network.id !== 'dcoine' &&
            network.id !== 'solana' &&
            networkSupportsOnChainReads(network) &&
            isValidChainAddress(walletAddressForNetwork(activeWallet, network), network)
        );

        const results = await Promise.all(
          targets.map(async (network) => {
            const address = walletAddressForNetwork(activeWallet, network);
            const networkTokens = tokens.filter(
              (token) => token.network === network.id && token.symbol.toUpperCase() !== 'DCOIN'
            );
            const balances: Record<string, number> = {};
            const credits: DetectedCredit[] = [];
            const updates: Record<string, string> = {};

            await Promise.all(
              networkTokens.map(async (token) => {
                try {
                  const onChain = await getTokenOnChainBalance(network, token, address);
                  balances[token.id] = onChain.formatted;

                  const key = depositCheckpointKey(activeWallet.id, network.id, token);
                  const previous = checkpoints[key];

                  // Connected / watch-only wallets are display-only: never move
                  // their on-chain holdings into the platform ledger.
                  if (!isPlatformWallet) {
                    if (previous === undefined || previous !== onChain.raw.toString()) {
                      updates[key] = onChain.raw.toString();
                    }
                    return;
                  }

                  // The platform ledger must mirror what the native vault really
                  // holds. Compare the live chain balance with the ledger (in raw
                  // units) instead of trusting a possibly stale checkpoint, so an
                  // on-chain amount that was never credited is still detected.
                  let baseline: bigint;
                  try {
                    const ledgerRaw = parseUnits(token.balance || 0, token.decimals || 18);
                    baseline = ledgerRaw < onChain.raw ? ledgerRaw : onChain.raw;
                  } catch {
                    if (previous === undefined) {
                      baseline = token.balance <= 0 ? BigInt(0) : onChain.raw;
                    } else {
                      try {
                        baseline = BigInt(previous);
                      } catch {
                        baseline = onChain.raw;
                      }
                      if (token.balance <= 0) baseline = BigInt(0);
                    }
                  }

                  if (onChain.raw > baseline) {
                    const amount = formatUnits(onChain.raw - baseline, token.decimals || 18);
                    if (amount > 0) {
                      credits.push({
                        tokenId: token.id,
                        symbol: token.symbol,
                        decimals: token.decimals || 18,
                        priceUsd: token.priceUsd,
                        amount,
                        networkId: network.id,
                        address,
                      });
                    }
                    updates[key] = onChain.raw.toString();
                  } else if (onChain.raw < baseline || previous === undefined) {
                    // Withdrawal / external spend, or a first-time zero balance:
                    // move the checkpoint without crediting anything.
                    updates[key] = onChain.raw.toString();
                  }
                } catch {
                  // RPC or token read failed — keep the checkpoint untouched and
                  // try again on the next scan.
                }
              })
            );

            return { balances, credits, updates };
          })
        );

        let checkpointChanged = false;
        let allCredits: DetectedCredit[] = [];
        const mergedBalances: Record<string, number> = {};
        for (const result of results) {
          Object.assign(mergedBalances, result.balances);
          Object.assign(checkpoints, result.updates);
          if (Object.keys(result.updates).length > 0) checkpointChanged = true;
          allCredits = allCredits.concat(result.credits);
        }

        setOnChainBalances((prev) => ({ ...prev, ...mergedBalances }));
        if (Object.keys(mergedBalances).length > 0) {
          StorageService.saveOnChainBalances(activeWallet.id, mergedBalances);
        }
        if (checkpointChanged) StorageService.saveChainCheckpoints(checkpoints);

        if (allCredits.length > 0) {
          let updatedTokens = tokens;
          for (const credit of allCredits) {
            const hash = `deposit:${credit.networkId}:${credit.tokenId}:${Date.now()}:${Math.random()
              .toString(36)
              .slice(2, 8)}`;
            let serverBalance: number | undefined;
            try {
              const credited = await BalanceService.creditDeposit(
                credit.tokenId,
                credit.amount,
                hash,
                credit.networkId
              );
              serverBalance = credited?.balance;
            } catch (err) {
              console.warn('[wallet] deposit credit rejected:', err);
            }

            updatedTokens = updatedTokens.map((token) =>
              token.id === credit.tokenId
                ? {
                    ...token,
                    balance:
                      serverBalance !== undefined
                        ? serverBalance
                        : parseFloat((token.balance + credit.amount).toFixed(8)),
                  }
                : token
            );

            // When the server settled the credit it also wrote the ledger
            // transaction; only mirror a local row in offline/demo mode.
            if (serverBalance === undefined) {
              const tx: TransactionRecord = {
                id: `tx-dp-${credit.networkId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                type: 'deposit',
                symbol: credit.symbol,
                amount: credit.amount,
                fiatValue:
                  credit.priceUsd > 0 ? credit.amount * credit.priceUsd : undefined,
                network: credit.networkId,
                hash,
                from: 'on-chain',
                to: credit.address,
                status: 'completed',
                timestamp: Date.now(),
                fee: 0,
                chain: credit.networkId,
                note: 'Auto-detected on-chain deposit',
              };
              StorageService.addTransaction(tx);
            }
          }
          onUpdateTokens(updatedTokens);
          StorageService.saveTokens(updatedTokens);
          setTxHistory(StorageService.getTransactions());

          const summary = allCredits
            .map((credit) => `${credit.amount} ${credit.symbol}`)
            .join(', ');
          setDepositScanNotice(`Detected and credited ${summary} from the blockchain.`);
          StorageService.logActivity(
            'deposit',
            `Auto-credited on-chain deposit: ${summary}`,
            { credits: allCredits, walletId: activeWallet.id }
          );
        } else if (reason === 'manual') {
          setDepositScanNotice('No new on-chain deposits found.');
        }

        if (user) {
          for (const [key, raw] of Object.entries(checkpoints)) {
            const [walletId, networkId, ...rest] = key.split(':');
            if (walletId !== activeWallet.id || rest.length === 0) continue;
            void ServerSync.pushChainCheckpoint(
              user.id,
              walletId,
              networkId,
              rest.join(':'),
              raw
            );
          }
        }

        setLastOnChainScan(Date.now());
      } finally {
        scanInFlightRef.current = false;
        setScanningOnChain(false);
      }
    },
    []
  );

  // Never show balances from a previously selected wallet while the new one scans.
  useEffect(() => {
    setOnChainBalances(activeWallet ? StorageService.getOnChainBalances(activeWallet.id) : {});
  }, [activeWallet?.id]);

  // Auto-scan shortly after the wallet loads and then periodically.
  useEffect(() => {
    if (!activeWallet) return;
    const timer = window.setTimeout(() => {
      void scanOnChainDeposits('auto');
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [activeWallet?.id, scanOnChainDeposits]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      void scanOnChainDeposits('auto');
    }, 120000);
    return () => window.clearInterval(interval);
  }, [scanOnChainDeposits]);

  // Opening the deposit modal must check the chain immediately: the user may
  // already have sent funds before a checkpoint existed.
  useEffect(() => {
    if (!showDepositModal) return;
    const timer = window.setTimeout(() => {
      void scanOnChainDeposits('deposit');
    }, 300);
    return () => window.clearTimeout(timer);
  }, [showDepositModal, scanOnChainDeposits]);

  const handleCopyAddress = (addr: string) => {
    navigator.clipboard.writeText(addr);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // 1. Create New Multi-Wallet
  const handleStartCreateWallet = () => {
    const { mnemonic, privateKey, address } = createEvmWallet();
    setCreatedSeed({ phrase: mnemonic, privateKey, address });
    setNewWalletName('Main Dcoine Vault');
    setShowCreateModal(true);
  };

  const handleConfirmCreateWallet = () => {
    if (!createdSeed) return;
    // A single non-custodial vault per account: never append a duplicate.
    if (wallets.some((w) => !w.isExternal && w.address)) {
      setShowCreateModal(false);
      return;
    }

    const newWallet: UserWallet = {
      id: StorageService.newWalletId(),
      name: newWalletName.trim() || 'Main Dcoine Vault',
      address: createdSeed.address,
      mnemonicPhrase: createdSeed.phrase,
      privateKey: createdSeed.privateKey,
      network: 'dcoine',
      isNative: true,
      lockedBalance: 0,
      createdAt: Date.now(),
    };

    const updated = [...wallets.filter((w) => w.isExternal), newWallet];
    onUpdateWallets(updated);
    StorageService.saveWallets(updated);
    onSelectWallet(newWallet);
    setShowCreateModal(false);
    setCreatedSeed(null);
    // The user must choose their own 6-digit PIN right after saving the seed.
    setPinSetupWallet(newWallet);

    confetti({
      particleCount: 60,
      spread: 70,
      origin: { y: 0.6 },
    });
  };

  // 2. Connect 3rd Party Wallet (Real Web3 Authorization)
  const handleConnectProvider = async (providerId: string, customDisplayName?: string) => {
    setConnectWalletError(null);
    const matchedProvider = WALLET_PROVIDERS.find((p) => p.id === providerId);
    const finalName =
      customDisplayName ||
      (matchedProvider
        ? `${matchedProvider.name} Wallet`
        : `${providerId.charAt(0).toUpperCase() + providerId.slice(1)} Wallet`);

    setIsConnectingWallet(true);
    setConnectingProviderName(finalName);

    try {
      const result = await Web3WalletService.connectWallet(providerId, finalName);
      setIsConnectingWallet(false);

      if (result.success && result.address) {
        const chainIdNum = result.chainId ? parseInt(result.chainId, 16) : NaN;
        const matchingNetwork = Number.isFinite(chainIdNum)
          ? allNetworks.find((n) => n.chainId === chainIdNum)
          : undefined;

        // Reconnecting the same address should restore the existing wallet
        // instead of creating a duplicate every time.
        const existing = wallets.find(
          (w) => w.isExternal && w.address.toLowerCase() === result.address!.toLowerCase()
        );

        const connectedWallet: UserWallet = existing
          ? {
              ...existing,
              provider: providerId,
              isAuthorized: true,
              network: matchingNetwork?.id || existing.network,
            }
          : {
              id: `w-${providerId.toLowerCase().replace(/[^a-z0-9]/g, '-')}-${Date.now()}`,
              name: `${finalName} (Authorized)`,
              address: result.address,
              isExternal: true,
              provider: providerId,
              network: matchingNetwork?.id || activeNetwork.id,
              isAuthorized: true,
              createdAt: Date.now(),
            };

        const updated = existing
          ? wallets.map((w) => (w.id === existing.id ? connectedWallet : w))
          : [...wallets, connectedWallet];
        onUpdateWallets(updated);
        StorageService.saveWallets(updated);
        onSelectWallet(connectedWallet);
        // Follow the wallet's active chain so its coins are visible right away.
        if (matchingNetwork) onSelectNetwork(matchingNetwork);
        setShowConnectModal(false);
        setWalletSearchQuery('');
        setWalletCategoryFilter('all');
        setDepositScanNotice(
          `${finalName} connected. Loading its on-chain coins…`
        );
        confetti({
          particleCount: 60,
          spread: 70,
          origin: { y: 0.6 },
        });
        return;
      }

      if (!result.isRealProvider) {
        // On phones, the wallet is usually installed as an app rather than an
        // extension. Open the wallet's dApp browser and auto-connect there
        // instead of sending the user to the download website.
        if (isMobileWalletBrowser()) {
          try {
            const target = new URL(window.location.href);
            target.searchParams.set('connect', providerId);
            const deepLink = buildWalletDeepLink(providerId, target.toString());
            if (deepLink) {
              try {
                sessionStorage.setItem('dcoine_pending_wallet_connect', providerId);
              } catch {}
              setConnectWalletError(`Opening ${finalName}… Approve the connection inside the app.`);
              window.location.href = deepLink;
              return;
            }
          } catch {}
        }
        setInstallGuideModal({
          name: finalName,
          url: result.installUrl || 'https://metamask.io/download/',
          providerId,
        });
      } else {
        setConnectWalletError(friendlyError(result.error, 'Connection authorization declined in wallet.'));
      }
    } catch (err: any) {
      setIsConnectingWallet(false);
      setConnectWalletError(friendlyError(err, 'Failed to connect that wallet. Please try again.'));
    }
  };

  // 2b. Auto-connect after returning from a wallet app deep link.
  useEffect(() => {
    let providerId: string | null = null;
    try {
      const params = new URLSearchParams(window.location.search);
      providerId = params.get('connect') || sessionStorage.getItem('dcoine_pending_wallet_connect');
      if (params.has('connect')) {
        params.delete('connect');
        const next = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}${window.location.hash}`;
        window.history.replaceState({}, '', next);
      }
      if (providerId) sessionStorage.removeItem('dcoine_pending_wallet_connect');
    } catch {}

    if (!providerId) return;
    const timer = window.setTimeout(() => {
      void handleConnectProvider(providerId as string);
    }, 900);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 2b. Add an address the user already owns (real watch-only, no fabricated keys).
  const handleAddWatchOnlyWallet = () => {
    const address = watchAddress.trim();
    const family = detectAddressFamily(address);
    if (!family) {
      setWatchError('Enter a valid EVM (0x…), Solana, or TRON (T…) address.');
      return;
    }
    if (wallets.some((w) => w.address.toLowerCase() === address.toLowerCase())) {
      setWatchError('That wallet address is already in your portfolio.');
      return;
    }

    const networkId: NetworkId =
      family === 'solana' ? 'solana' : family === 'tron' ? 'tron' : activeNetwork.id;

    const newWallet: UserWallet = {
      id: `w-watch-${Date.now()}`,
      name: watchName.trim() || `Watch-only ${family.toUpperCase()} Wallet`,
      address,
      isExternal: true,
      provider: 'watch-only',
      network: networkId,
      isAuthorized: false,
      createdAt: Date.now(),
    };
    const updated = [...wallets, newWallet];
    onUpdateWallets(updated);
    StorageService.saveWallets(updated);
    onSelectWallet(newWallet);
    setWatchAddress('');
    setWatchName('');
    setWatchError(null);
    setShowConnectModal(false);
    confetti({ particleCount: 35, spread: 50, origin: { y: 0.6 } });
  };

  // 2b. Wallet Edit & Delete Management
  const handleStartEditWallet = (w: UserWallet) => {
    setEditingWalletId(w.id);
    setEditingWalletName(w.name);
    setDeletingWalletId(null);
  };

  const handleSaveEditWallet = (walletId: string) => {
    if (!editingWalletName.trim()) return;
    const updated = wallets.map((w) =>
      w.id === walletId ? { ...w, name: editingWalletName.trim() } : w
    );
    onUpdateWallets(updated);
    StorageService.saveWallets(updated);
    if (activeWallet.id === walletId) {
      onSelectWallet({ ...activeWallet, name: editingWalletName.trim() });
    }
    setEditingWalletId(null);
    setEditingWalletName('');
  };

  const handleDeleteWallet = (walletId: string) => {
    if (wallets.length <= 1) {
      alert('You must have at least one wallet. Cannot delete your only wallet.');
      return;
    }
    const remaining = wallets.filter((w) => w.id !== walletId);
    onUpdateWallets(remaining);
    StorageService.saveWallets(remaining);
    // Delete from Supabase too, otherwise server hydration restores it on refresh.
    const currentUser = StorageService.getUser();
    if (currentUser) void ServerSync.deleteWallet(currentUser.id, walletId);
    if (activeWallet.id === walletId && remaining.length > 0) {
      onSelectWallet(remaining[0]);
    }
    setDeletingWalletId(null);
  };

  // 3. Withdrawals: validate, explicit review, then sign in the user's wallet.
  const handleWithdrawMax = async () => {
    const token = withdrawToken;
    if (!token || isSubmittingWithdraw) return;
    setWithdrawError(null);
    setIsPreparingWithdrawMax(true);
    try {
      let scope = withdrawRecipientScope;
      if (withdrawAddress.trim() && isValidChainAddress(withdrawAddress, withdrawNetwork)) {
        const resolved = await FeeService.resolveRecipient(withdrawAddress, withdrawNetwork.id);
        if (resolved?.scope === 'internal' || resolved?.scope === 'external') {
          scope = resolved.scope;
          if (scope !== withdrawRecipientScope) setWithdrawRecipientScope(scope);
        }
      }
      const quote = await FeeService.quote(
        'withdraw',
        token.id,
        withdrawAvailable,
        withdrawFeeTier,
        scope
      );
      if (!quote) {
        setWithdrawError('Could not calculate the withdrawal fee right now. Please try again.');
        return;
      }
      if (quote.available === false) {
        setWithdrawError(quote.reason || 'That fee type is not available for this withdrawal.');
        return;
      }
      const fee = Number(quote.fee_amount ?? 0) || 0;
      const maxAmount = Math.floor(Math.max(0, withdrawAvailable - fee) * 1e8) / 1e8;
      setWithdrawFeeQuote({ amount: fee, usd: quote.fee_usd ?? null, reason: null });
      const scopeTiers = scope === 'internal' ? internalFeeTiers : externalFeeTiers;
      const feeLabel = scopeTiers.find((tier) => tier.id === withdrawFeeTier)?.label || withdrawFeeTier;
      if (maxAmount <= 0) {
        setWithdrawAmount('');
        setWithdrawError(
          `Available ${token.symbol} balance (${withdrawAvailable.toLocaleString('en-US', {
            maximumFractionDigits: 8,
          })}) can't cover the ${feeLabel} fee (${fee.toLocaleString('en-US', {
            maximumFractionDigits: 8,
          })} ${token.symbol}). Choose another fee type or deposit more.`
        );
        return;
      }
      setWithdrawAmount(String(maxAmount));
      if (belowMinimumUsd(token, maxAmount, MIN_TRANSFER_USD)) {
        setWithdrawError(
          `After the ${feeLabel} fee, the maximum transferable amount is below the minimum withdrawal. Choose another fee type or deposit more.`
        );
      }
    } finally {
      setIsPreparingWithdrawMax(false);
    }
  };

  const handleWithdrawSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setWithdrawError(null);
    const token = withdrawToken;
    const amountNum = parseFloat(withdrawAmount);

    if (token && (isDcoinToken(token) || withdrawNetwork.id === 'dcoine')) {
      setWithdrawError(
        'DCOIN (DC) is locked. It can be mined and held, but never withdrawn or sent out.'
      );
      return;
    }

    if (!token || isNaN(amountNum) || amountNum <= 0) {
      setWithdrawError('Enter a valid amount.');
      return;
    }

    if (belowMinimumUsd(token, amountNum, MIN_TRANSFER_USD)) {
      setWithdrawError(minimumMessage('withdrawal', token, MIN_TRANSFER_USD));
      return;
    }

    if (!isValidChainAddress(withdrawAddress, withdrawNetwork)) {
      setWithdrawError(
        `Please enter a valid ${withdrawNetwork.name} (${withdrawNetwork.symbol}) destination address.`
      );
      return;
    }

    // Detect the destination exactly like send: a Dcoine platform wallet uses
    // the internal fee structure, every other address the external commission.
    const resolved = await FeeService.resolveRecipient(withdrawAddress, withdrawNetwork.id);
    const scope: 'internal' | 'external' =
      resolved?.scope === 'internal'
        ? 'internal'
        : resolved?.scope === 'external'
        ? 'external'
        : withdrawRecipientScope;
    if (scope !== withdrawRecipientScope) {
      setWithdrawRecipientScope(scope);
      setWithdrawFeeTier('normal');
      setWithdrawFeeQuote({ amount: null, usd: null, reason: null });
    }
    const scopeTiers = scope === 'internal' ? internalFeeTiers : externalFeeTiers;

    let feeAmount = withdrawFeeQuote.amount;
    let feeUsd = withdrawFeeQuote.usd;
    let quoteReason = withdrawFeeQuote.reason;
    if ((feeAmount === null && !quoteReason) || scope !== withdrawRecipientScope) {
      const quote = await FeeService.quote(
        'withdraw',
        token.id,
        amountNum,
        scope === withdrawRecipientScope ? withdrawFeeTier : 'normal',
        scope
      );
      if (!quote) {
        setWithdrawError('Could not calculate the withdrawal fee. Please try again.');
        return;
      }
      feeAmount = quote.fee_amount ?? 0;
      feeUsd = quote.fee_usd ?? null;
      quoteReason =
        quote.available === false
          ? quote.reason || 'That fee type is not available for this withdrawal.'
          : null;
      setWithdrawFeeQuote({ amount: feeAmount, usd: feeUsd, reason: quoteReason });
    }
    if (quoteReason) {
      setWithdrawError(quoteReason);
      return;
    }

    const feeAmountNum = Number(feeAmount ?? 0) || 0;
    const required = Number((amountNum + feeAmountNum).toFixed(8));
    if (required > token.balance + 1e-9) {
      const feeLabel = scopeTiers.find((tier) => tier.id === withdrawFeeTier)?.label || withdrawFeeTier;
      const feeDetail =
        feeAmountNum > 0
          ? ` + ${feeAmountNum.toLocaleString('en-US', {
              maximumFractionDigits: 8,
            })} ${token.symbol} platform fee (${feeLabel})`
          : '';
      setWithdrawError(
        `Insufficient ${token.symbol} balance: ${required.toLocaleString('en-US', {
          maximumFractionDigits: 8,
        })} ${token.symbol} required (${amountNum.toLocaleString('en-US', {
          maximumFractionDigits: 8,
        })}${feeDetail}), but only ${token.balance.toLocaleString('en-US', {
          maximumFractionDigits: 8,
        })} ${token.symbol} is available in this wallet.`
      );
      return;
    }

    setWithdrawAddressChecked(false);
    setWithdrawRiskChecked(false);
    setShowWithdrawConfirm(true);
  };

  // Runs only after the user ticks both confirmation boxes in the review modal.
  const executeWithdraw = async () => {
    setShowWithdrawConfirm(false);
    setWithdrawTermsChecked(false);
    const token = withdrawToken;
    const amountNum = parseFloat(withdrawAmount);
    if (!token || isNaN(amountNum) || amountNum <= 0) return;

    if (isDcoinToken(token) || withdrawNetwork.id === 'dcoine') {
      setWithdrawError(
        'DCOIN (DC) is locked. It can be mined and held, but never withdrawn or sent out.'
      );
      return;
    }

    if (belowMinimumUsd(token, amountNum, MIN_TRANSFER_USD)) {
      setWithdrawError(minimumMessage('withdrawal', token, MIN_TRANSFER_USD));
      return;
    }

    // Real on-chain withdrawal (non-custodial). DCOIN never reaches this point.
    const fromAddress = walletAddressForNetwork(activeWallet, withdrawNetwork);
    if (!fromAddress) {
      setWithdrawError(
        `This wallet has no ${withdrawNetwork.name} receiving address. Connect ${
          withdrawNetwork.id === 'tron' ? 'TronLink' : 'MetaMask/Trust'
        } or import a wallet you control.`
      );
      return;
    }

    if (withdrawNetwork.id === 'solana') {
      setWithdrawError(
        'Solana withdrawals are not enabled here yet. Send SOL/USDC directly from your Phantom Solana wallet.'
      );
      return;
    }

    if (withdrawNetwork.id === 'tron' && !hasTronLink()) {
      setWithdrawError(
        'TronLink is required to sign TRON withdrawals. Install TronLink or open Dcoine in the TronLink dApp browser.'
      );
      return;
    }
    if (withdrawNetwork.id !== 'tron' && !hasInjectedEvm()) {
      setWithdrawError(
        'MetaMask, Trust, or another Web3 wallet is required to sign this withdrawal. Connect one first.'
      );
      return;
    }
    if (!canWithdrawOnChain(withdrawNetwork, token)) {
      setWithdrawError('This network cannot sign withdrawals right now. Connect a compatible wallet.');
      return;
    }

    setIsSubmittingWithdraw(true);
    setWithdrawError(null);
    let withdrawFeeActual = withdrawFeeQuote.amount ?? 0;

    try {
      // 1. Only real on-chain funds can be withdrawn.
      const onChain = await getTokenOnChainBalance(withdrawNetwork, token, fromAddress);
      if (onChain.formatted + 1e-12 < amountNum) {
        throw new Error(
          `On-chain balance is only ${onChain.formatted} ${token.symbol} at ${shortenAddress(
            fromAddress
          )}. Deposits must be confirmed on-chain before they can be withdrawn.`
        );
      }
      if (!token.contractAddress && onChain.formatted <= amountNum) {
        throw new Error(
          `Leave a small amount of ${withdrawNetwork.symbol} for network gas. You can withdraw at most ${Math.max(
            0,
            onChain.formatted - 0.0001
          ).toFixed(6)}.`
        );
      }

      // 2. Sign in the user's own wallet and broadcast a real transaction.
      let hash = '';
      let explorerUrl = '';
      if (withdrawNetwork.id === 'tron') {
        const result = await sendTronTransfer(
          withdrawNetwork,
          fromAddress,
          withdrawAddress,
          token,
          amountNum
        );
        hash = result.hash;
        explorerUrl = result.explorerUrl || '';
      } else if (token.contractAddress) {
        const result = await sendEvmToken(
          withdrawNetwork,
          fromAddress,
          withdrawAddress,
          token,
          amountNum
        );
        hash = result.hash;
        explorerUrl = result.explorerUrl || '';
      } else {
        const result = await sendEvmNative(withdrawNetwork, fromAddress, withdrawAddress, amountNum);
        hash = result.hash;
        explorerUrl = result.explorerUrl || '';
      }
      if (!hash) throw new Error('The wallet did not return a transaction hash.');

      // 3. Wait for EVM confirmation before touching the internal ledger.
      if (withdrawNetwork.id !== 'tron') {
        await waitForEvmReceipt(withdrawNetwork, hash);
      }

      // 4. Debit the authoritative ledger only after a successful on-chain send.
      let serverBalance: number | undefined;
      try {
        const debited = await BalanceService.debitWithdrawal(
          token.id,
          amountNum,
          withdrawNetwork.id,
          withdrawAddress,
          hash,
          withdrawFeeTier
        );
        serverBalance = debited?.balance;
        withdrawFeeActual =
          debited?.fee_amount !== undefined ? Number(debited.fee_amount) : withdrawFeeQuote.amount ?? 0;
      } catch (err) {
        console.warn('[wallet] withdrawal debit rejected:', err);
      }

      const updatedTokens = tokens.map((t) =>
        t.id === token.id
          ? {
              ...t,
              balance:
                serverBalance !== undefined
                  ? serverBalance
                  : parseFloat(Math.max(0, t.balance - amountNum).toFixed(8)),
            }
          : t
      );
      onUpdateTokens(updatedTokens);
      StorageService.saveTokens(updatedTokens);

      const tx: TransactionRecord = {
        id: `tx-wd-${Date.now()}`,
        type: 'withdraw',
        symbol: token.symbol,
        amount: amountNum,
        fiatValue: amountNum * token.priceUsd,
        network: withdrawNetwork.id,
        hash,
        from: fromAddress,
        to: withdrawAddress,
        status: 'completed',
        timestamp: Date.now(),
        fee: withdrawFeeActual,
        feeTier: withdrawFeeTier,
        chain: withdrawNetwork.id,
        memo: withdrawMemo.trim() || undefined,
        note: [withdrawNote.trim(), explorerUrl].filter(Boolean).join(' · ') || undefined,
      };

      StorageService.addTransaction(tx);
      setTxHistory(StorageService.getTransactions());
      void refreshLedger();

      // 5. Re-baseline so this withdrawal cannot be counted as a later deposit.
      try {
        const after = await getTokenOnChainBalance(withdrawNetwork, token, fromAddress);
        const checkpoints = StorageService.getChainCheckpoints();
        checkpoints[depositCheckpointKey(activeWallet.id, withdrawNetwork.id, token)] =
          after.raw.toString();
        StorageService.saveChainCheckpoints(checkpoints);
      } catch {}

      StorageService.logActivity(
        'withdraw',
        `Withdrew ${amountNum} ${token.symbol} on ${withdrawNetwork.name}`,
        { hash, network: withdrawNetwork.id, amount: amountNum, symbol: token.symbol }
      );

      setIsSubmittingWithdraw(false);
      setShowWithdrawModal(false);
      setWithdrawAmount('');
      setWithdrawAddress('');
      setWithdrawMemo('');
      setWithdrawNote('');

      confetti({ particleCount: 50, spread: 60 });
      alert(
        `✓ WITHDRAWAL BROADCAST\n\n${amountNum} ${token.symbol} sent on ${withdrawNetwork.name}.\nTransaction: ${hash}`
      );
    } catch (err) {
      setIsSubmittingWithdraw(false);
      setWithdrawError(friendlyError(err, 'Could not complete this withdrawal. Please try again.'));
    }
  };

  // 4. Add Custom Token
  const handleAddCustomToken = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customTokenSymbol.trim() || !customTokenContract.trim()) {
      alert('Contract address and Token Symbol are required.');
      return;
    }

    const newToken: TokenItem = {
      id: `token-${customTokenSymbol.toLowerCase()}-${Date.now()}`,
      symbol: customTokenSymbol.trim().toUpperCase(),
      name: customTokenName.trim() || customTokenSymbol.trim().toUpperCase(),
      network: customTokenNetwork,
      contractAddress: customTokenContract.trim(),
      decimals: parseInt(customTokenDecimals, 10) || 18,
      balance: 0.0,
      priceUsd: 0,
      change24h: 0.0,
      isCustom: true,
    };

    const updatedTokens = StorageService.addToken(newToken);
    onUpdateTokens(updatedTokens);

    StorageService.logActivity('wallet_add_token', `Token added · ${newToken.symbol}`, {
      symbol: newToken.symbol,
      name: newToken.name,
      network: newToken.network,
      contractAddress: newToken.contractAddress,
    });

    setShowAddTokenModal(false);
    setCustomTokenContract('');
    setCustomTokenSymbol('');
    setCustomTokenName('');

    confetti({
      particleCount: 40,
      spread: 50,
    });
  };

  // 5. Deposit: credit only after a real on-chain transfer is verified.
  const handleDepositSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setDepositError(null);
    if (!depositToken) return;
    if (!depositAddress) {
      setDepositError(
        `Your ${depositNetwork.name} receiving address is still being prepared. Try again in a moment.`
      );
      return;
    }
    if (!depositTermsChecked) {
      setDepositError('Please accept the Terms of Service and Privacy Policy to continue.');
      return;
    }
    requireWalletAuth(
      `Enter your 6-digit wallet PIN to authorise this ${depositToken.symbol} deposit.`,
      () => {
        void performDeposit();
      }
    );
  };

  const performDeposit = async () => {
    setDepositError(null);
    if (!depositToken) return;
    if (!depositAddress) {
      setDepositError(
        `Your ${depositNetwork.name} receiving address is still being prepared. Try again in a moment.`
      );
      return;
    }

    const amountNum = parseFloat(depositAmount);

    if (belowMinimumUsd(depositToken, amountNum, MIN_TRANSFER_USD)) {
      setDepositError(minimumMessage('deposit', depositToken, MIN_TRANSFER_USD));
      return;
    }

    // DCOIN is the platform's internal, pre-launch coin (no public chain).
    if (depositToken.symbol === 'DCOIN' || depositNetwork.id === 'dcoine') {
      if (isNaN(amountNum) || amountNum <= 0) {
        setDepositError('Enter the amount you are depositing.');
        return;
      }
      const tx: TransactionRecord = {
        id: `tx-dp-${Date.now()}`,
        type: 'deposit',
        symbol: depositToken.symbol,
        amount: amountNum,
        fiatValue: undefined,
        network: depositNetwork.id,
        hash: generateTxHash(),
        from: 'external_wallet',
        to: depositAddress,
        status: 'pending',
        timestamp: Date.now(),
        fee: 0,
        chain: depositNetwork.id,
        memo: depositMemo.trim() || undefined,
        note: depositNote.trim() || undefined,
      };
      StorageService.addTransaction(tx);
      setTxHistory(StorageService.getTransactions());
      setDepositCredit({ amount: amountNum, symbol: depositToken.symbol, hash: tx.hash });
      setDepositSubmitted(true);
      setDepositTermsChecked(false);
      return;
    }

    if (depositNetwork.id === 'solana') {
      setDepositError(
        'Solana deposits are not verified in-app yet. Receive SOL/USDC directly in your Phantom wallet.'
      );
      return;
    }
    if (!activeWallet.privateKey && !activeWallet.isExternal) {
      setDepositError(
        'This vault has no on-chain key. Create a new wallet or connect your own wallet before depositing real tokens.'
      );
      return;
    }
    if (!networkSupportsOnChainReads(depositNetwork)) {
      setDepositError(`${depositNetwork.name} on-chain verification is not available.`);
      return;
    }

    setVerifyingDeposit(true);
    try {
      const hashInput = depositTxHash.trim();
      const credited = StorageService.getCreditedDeposits();
      let amount = 0;
      let hash = '';
      let explorerUrl: string | undefined;
      let verifiedByBalance = false;

      if (hashInput) {
        if (credited[hashInput.toLowerCase()]) {
          throw new Error('That transaction has already been credited to your balance.');
        }
        const verified =
          depositNetwork.id === 'tron'
            ? await verifyTronDeposit(depositNetwork, hashInput, depositAddress, depositToken)
            : await verifyEvmDeposit(depositNetwork, hashInput, depositAddress, depositToken);
        amount = verified.amount;
        hash = verified.hash;
        explorerUrl = verified.explorerUrl;
      } else {
        const onChain = await getTokenOnChainBalance(depositNetwork, depositToken, depositAddress);
        const checkpoints = StorageService.getChainCheckpoints();
        const key = depositCheckpointKey(activeWallet.id, depositNetwork.id, depositToken);
        const previous = checkpoints[key];

        if (previous === undefined) {
          checkpoints[key] = onChain.raw.toString();
          StorageService.saveChainCheckpoints(checkpoints);
          throw new Error(
            'Baseline recorded. Send your deposit, wait for confirmation, then press Verify again. You can also paste the transaction hash to verify instantly.'
          );
        }

        const delta = onChain.raw - BigInt(previous);
        if (delta <= BigInt(0)) {
          throw new Error(
            `No new on-chain ${depositToken.symbol} deposit detected at ${shortenAddress(
              depositAddress
            )}. Deposits are credited automatically within about a minute of confirmation — check your holdings above. You can also paste the transaction hash to verify instantly.`
          );
        }

        amount = formatUnits(delta, depositToken.decimals || 18);
        checkpoints[key] = onChain.raw.toString();
        StorageService.saveChainCheckpoints(checkpoints);
        hash = `deposit:${depositNetwork.id}:${Date.now()}`;
        verifiedByBalance = true;
      }

      if (!(amount > 0)) throw new Error('The verified deposit amount is zero.');

      // Credit exactly what the chain proved — never the typed amount.
      const updatedTokens = tokens.map((t) =>
        t.id === depositToken.id
          ? { ...t, balance: parseFloat((t.balance + amount).toFixed(8)) }
          : t
      );
      onUpdateTokens(updatedTokens);
      StorageService.saveTokens(updatedTokens);

      const tx: TransactionRecord = {
        id: `tx-dp-${Date.now()}`,
        type: 'deposit',
        symbol: depositToken.symbol,
        amount,
        fiatValue: depositToken.priceUsd > 0 ? amount * depositToken.priceUsd : undefined,
        network: depositNetwork.id,
        hash,
        from: 'on-chain',
        to: depositAddress,
        status: 'completed',
        timestamp: Date.now(),
        fee: 0,
        chain: depositNetwork.id,
        memo: depositMemo.trim() || undefined,
        note:
          [depositNote.trim(), explorerUrl].filter(Boolean).join(' · ') ||
          (verifiedByBalance ? 'Verified by on-chain balance change' : undefined),
      };

      StorageService.addTransaction(tx);
      if (hashInput) StorageService.markDepositCredited(hash);
      StorageService.logActivity(
        'deposit',
        `Deposited ${amount} ${depositToken.symbol} on ${depositNetwork.name}`,
        { hash, amount, symbol: depositToken.symbol, network: depositNetwork.id }
      );
      setTxHistory(StorageService.getTransactions());
      setDepositCredit({
        amount,
        symbol: depositToken.symbol,
        hash,
        explorerUrl,
      });
      setDepositSubmitted(true);
      setDepositTermsChecked(false);
    } catch (err) {
      setDepositError(friendlyError(err, 'Could not verify this deposit. Please try again.'));
    } finally {
      setVerifyingDeposit(false);
    }
  };

  // 5b. Send: internal Dcoine transfer, or external withdrawal when the
  // recipient is a wallet address. Fee structure follows recipient type.
  const handleSendMax = async () => {
    if (!sendToken || isSending) return;
    setSendError(null);
    setIsPreparingSendMax(true);
    try {
      const scope = sendRecipientScope;
      const quote = await FeeService.quote(
        'send',
        sendToken.id,
        sendAvailable,
        sendFeeTier,
        scope
      );
      if (!quote) {
        setSendError('Could not calculate the transfer fee right now. Please try again.');
        return;
      }
      if (quote.available === false) {
        setSendError(quote.reason || 'That fee type is not available for this transfer.');
        return;
      }
      const fee = Number(quote.fee_amount ?? 0) || 0;
      const maxAmount = Math.floor(Math.max(0, sendAvailable - fee) * 1e8) / 1e8;
      setSendFeeQuote({ amount: fee, usd: quote.fee_usd ?? null, reason: null });
      const feeLabel = sendFeeTiers.find((tier) => tier.id === sendFeeTier)?.label || sendFeeTier;
      if (maxAmount <= 0) {
        setSendAmount('');
        setSendError(
          `Available ${sendToken.symbol} balance (${sendAvailable.toLocaleString('en-US', {
            maximumFractionDigits: 8,
          })}) can't cover the ${feeLabel} fee (${fee.toLocaleString('en-US', {
            maximumFractionDigits: 8,
          })} ${sendToken.symbol}). Choose another fee type or deposit more.`
        );
        return;
      }
      setSendAmount(String(maxAmount));
      if (
        belowMinimumUsd(
          sendToken,
          maxAmount,
          scope === 'external' ? MIN_TRANSFER_USD : MIN_SEND_USD
        )
      ) {
        setSendError(
          scope === 'external'
            ? `After the ${feeLabel} fee, the maximum external withdrawal is below the minimum withdrawal (5 USDT equivalent). Choose another fee type or deposit more.`
            : `After the ${feeLabel} fee, the maximum sendable amount is below the minimum send. Choose another fee type or deposit more.`
        );
      }
    } finally {
      setIsPreparingSendMax(false);
    }
  };

  const handleSendSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendError(null);
    if (!sendToken) return;
    if (isDcoinToken(sendToken)) {
      setSendError(
        'DCOIN (DC) is locked. It can be mined and held, but never sent to another account, chain or wallet.'
      );
      return;
    }
    const recipient = sendRecipient.trim();
    const amountNum = parseFloat(sendAmount);
    if (!recipient) {
      setSendError(
        'Enter the recipient username, email, referral code, account ID or external wallet address.'
      );
      return;
    }
    const external =
      sendRecipientScope === 'external' ||
      (sendRecipientMatched !== true && looksLikeWalletAddress(recipient));
    const minUsd = external ? MIN_TRANSFER_USD : MIN_SEND_USD;

    if (external) {
      if (!isValidChainAddress(recipient, sendNetwork)) {
        setSendError(
          `Enter a valid ${sendNetwork.name} (${sendNetwork.symbol}) wallet address for this external withdrawal.`
        );
        return;
      }
    } else if (
      recipient.toLowerCase() === (StorageService.getUser()?.email || '').toLowerCase()
    ) {
      setSendError('You cannot send funds to your own account.');
      return;
    }

    if (isNaN(amountNum) || amountNum <= 0) {
      setSendError('Enter a valid amount.');
      return;
    }
    if (belowMinimumUsd(sendToken, amountNum, minUsd)) {
      setSendError(
        external
          ? minimumMessage('withdrawal', sendToken, MIN_TRANSFER_USD)
          : minimumMessage('send', sendToken, MIN_SEND_USD)
      );
      return;
    }

    const scope = external ? 'external' : 'internal';
    let feeAmount = sendFeeQuote.amount;
    let feeUsd = sendFeeQuote.usd;
    let quoteReason = sendFeeQuote.reason;
    if (feeAmount === null && !quoteReason) {
      const quote = await FeeService.quote(
        'send',
        sendToken.id,
        amountNum,
        sendFeeTier,
        scope
      );
      if (!quote) {
        setSendError('Could not calculate the platform fee. Please try again.');
        return;
      }
      feeAmount = quote.fee_amount ?? 0;
      feeUsd = quote.fee_usd ?? null;
      quoteReason =
        quote.available === false
          ? quote.reason || 'That fee type is not available for this transfer.'
          : null;
      setSendFeeQuote({ amount: feeAmount, usd: feeUsd, reason: quoteReason });
    }
    if (quoteReason) {
      setSendError(quoteReason);
      return;
    }

    const feeAmountNum = Number(feeAmount ?? 0) || 0;
    const required = Number((amountNum + feeAmountNum).toFixed(8));
    if (required > sendAvailable + 1e-9) {
      const feeLabel = sendFeeTiers.find((tier) => tier.id === sendFeeTier)?.label || sendFeeTier;
      const feeDetail =
        feeAmountNum > 0
          ? ` + ${feeAmountNum.toLocaleString('en-US', {
              maximumFractionDigits: 8,
            })} ${sendToken.symbol} platform fee (${feeLabel})`
          : '';
      setSendError(
        `Insufficient ${sendToken.symbol} balance: ${required.toLocaleString('en-US', {
          maximumFractionDigits: 8,
        })} ${sendToken.symbol} required (${amountNum.toLocaleString('en-US', {
          maximumFractionDigits: 8,
        })}${feeDetail}), but only ${sendAvailable.toLocaleString('en-US', {
          maximumFractionDigits: 8,
        })} ${sendToken.symbol} is available.`
      );
      return;
    }
    if (!sendTermsChecked) {
      setSendError('Please accept the Terms of Service and Privacy Policy to continue.');
      return;
    }
    if (external) {
      // Route external recipients through the withdrawal confirmation so the
      // user signs the on-chain transaction and the external fee is debited
      // by debit_withdrawal.
      setWithdrawChain(sendChain);
      setSelectedWithdrawToken(sendToken.symbol);
      setWithdrawAddress(recipient);
      setWithdrawAmount(String(amountNum));
      setWithdrawMemo('');
      setWithdrawNote(sendNote);
      setWithdrawFeeTier(sendFeeTier);
      setWithdrawFeeQuote({ amount: feeAmountNum, usd: feeUsd, reason: null });
      setWithdrawRecipientScope('external');
      setWithdrawResolution(undefined);
      setWithdrawAddressChecked(false);
      setWithdrawRiskChecked(false);
      setWithdrawTermsChecked(false);
      setWithdrawError(null);
      setShowSendModal(false);
      setShowWithdrawConfirm(true);
      return;
    }
    requireWalletAuth(
      `Enter your 6-digit wallet PIN to send ${amountNum} ${sendToken.symbol} to ${recipient}.`,
      () => {
        void executeSend(recipient, amountNum);
      }
    );
  };

  const executeSend = async (recipient: string, amountNum: number) => {
    if (!sendToken) return;
    setIsSending(true);
    setSendError(null);
    const token = sendToken;
    try {
      const idempotencyKey = `send-${activeWallet.id}-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)}`;
      const result = await BalanceService.sendToUser(
        recipient,
        token.id,
        amountNum,
        sendNote.trim(),
        idempotencyKey,
        sendFeeTier
      );

      const feeAmount =
        result?.fee_amount !== undefined
          ? Number(result.fee_amount)
          : sendFeeQuote.amount ?? 0;
      const nextBalance =
        result?.balance !== undefined
          ? Number(result.balance)
          : parseFloat(Math.max(0, effectiveBalance(token) - amountNum - feeAmount).toFixed(8));

      const updatedTokens = tokens.map((t) =>
        t.id === token.id ? { ...t, balance: nextBalance } : t
      );
      onUpdateTokens(updatedTokens);
      StorageService.saveTokens(updatedTokens);

      // When Supabase is not configured the RPC returns null; keep a local row
      // so demo mode still shows a receipt. Online transfers are written by SQL.
      if (!result) {
        StorageService.addTransaction({
          id: `tx-send-${Date.now()}`,
          type: 'send',
          symbol: token.symbol,
          amount: amountNum,
          network: token.network,
          hash: `send_${Date.now()}`,
          from: activeWallet.address,
          to: recipient,
          toUserName: recipient,
          status: 'completed',
          timestamp: Date.now(),
          fee: feeAmount,
          feeTier: sendFeeTier,
          chain: token.network,
          note: sendNote.trim() || undefined,
        });
      }

      void refreshLedger();

      StorageService.logActivity('send', `Sent ${amountNum} ${token.symbol} to ${recipient}`, {
        recipient,
        amount: amountNum,
        symbol: token.symbol,
        network: token.network,
        hash: result?.tx_hash,
      });

      setTxHistory(StorageService.getTransactions());
      setSendSuccess({
        recipient: result?.recipient_username || recipient,
        amount: amountNum,
        symbol: token.symbol,
        hash: result?.tx_hash || `send_${Date.now()}`,
      });
      setSendTermsChecked(false);
      setSendAmount('');
      confetti({ particleCount: 45, spread: 60 });
      void ServerSync.pushActivity(StorageService.getUser()?.id || activeWallet.id, {
        actionType: 'send',
        title: `Sent ${amountNum} ${token.symbol} to ${recipient}`,
        metadata: { recipient, amount: amountNum, symbol: token.symbol },
      });
    } catch (err) {
      setSendError(friendlyError(err, 'Could not send these funds. Please try again.'));
    } finally {
      setIsSending(false);
    }
  };

  // 6. Add Chain: enable a custom EVM network for the SAME wallet (no new wallet)
  const handleAddCustomChain = (e: React.FormEvent) => {
    e.preventDefault();
    const name = customChainName.trim();
    const symbol = customChainSymbol.trim().toUpperCase();
    const rpcUrl = customChainRpc.trim();
    const chainId = parseInt(customChainId, 10);

    if (!name || !symbol || !rpcUrl || !Number.isFinite(chainId)) {
      alert('Chain name, native symbol, RPC URL and numeric Chain ID are required.');
      return;
    }
    if (StorageService.getAllNetworks().some((n) => n.chainId === chainId && n.name.toLowerCase() === name.toLowerCase())) {
      alert('This chain is already in your wallet.');
      return;
    }

    const network: BlockchainNetwork = {
      id: `${symbol.toLowerCase()}-${chainId}`,
      name,
      symbol,
      rpcUrl,
      chainId,
      explorerUrl: customChainExplorer.trim(),
      iconBg: 'bg-teal-500/20 text-teal-400 border-teal-500/40',
      badgeColor: 'text-teal-400 bg-teal-500/10 border-teal-500/30',
      isCustom: true,
      evm: true,
    };

    StorageService.addCustomNetwork(network);
    const nativeToken: TokenItem = {
      id: `native-${network.id}`,
      symbol,
      name: `${name} Native`,
      network: network.id,
      decimals: parseInt(customChainDecimals, 10) || 18,
      balance: 0,
      priceUsd: 0,
      change24h: 0,
      isCustom: true,
    };
    const updatedTokens = StorageService.addToken(nativeToken);
    onUpdateTokens(updatedTokens);

    StorageService.logActivity('wallet_add_chain', `Chain added · ${name} (${symbol})`, {
      chainId,
      symbol,
      rpcUrl,
      explorerUrl: network.explorerUrl,
      walletAddress: walletAddressForNetwork(activeWallet, network) || activeWallet.address,
    });

    onNetworksChanged();
    onSelectNetwork(network);
    setShowAddChainModal(false);
    setCustomChainName('');
    setCustomChainSymbol('');
    setCustomChainRpc('');
    setCustomChainId('');
    setCustomChainExplorer('');
    setCustomChainDecimals('18');
    setDepositChain(network.id);
    setWithdrawChain(network.id);

    confetti({ particleCount: 45, spread: 55 });
  };

  // Enable a built-in chain + its native token on the existing single wallet.
  const handleAddBuiltInChain = (network: BlockchainNetwork) => {
    const nativeSymbol = network.symbol;
    const tokenId = `native-${network.id}`;
    const hasToken = tokens.some((t) => t.network === network.id && t.symbol === nativeSymbol)
      || tokens.some((t) => t.id === tokenId);
    if (!hasToken) {
      const updatedTokens = StorageService.addToken({
        id: tokenId,
        symbol: nativeSymbol,
        name: `${network.name} Native`,
        network: network.id,
        decimals: 18,
        balance: 0,
        priceUsd: 0,
        change24h: 0,
        isCustom: true,
      });
      onUpdateTokens(updatedTokens);
    }

    StorageService.logActivity('wallet_add_chain', `Chain enabled · ${network.name} (${network.symbol})`, {
      chainId: network.chainId,
      symbol: network.symbol,
      walletAddress: walletAddressForNetwork(activeWallet, network) || activeWallet.address,
      singleWallet: true,
    });

    onSelectNetwork(network);
    setShowAddChainModal(false);
    setDepositChain(network.id);
    setWithdrawChain(network.id);
  };

  // Transaction ledger: DB rows when available, local rows as fallback.
  const activityRows: ActivityRow[] = dbLedger
    ? dbLedger.map((row) => ({
        ...row,
        isPoolType: row.type === 'pool_join' || row.type === 'pool_exit' || row.type === 'pool_earning',
      }))
    : txHistory.map(txToActivityRow);
  const filteredActivity = activityRows.filter((row) => activityMatchesFilter(row, historyFilter));

  // Filtered third-party / external wallets
  const filteredWallets = WALLET_PROVIDERS.filter((provider) => {
    const query = walletSearchQuery.toLowerCase().trim();
    const matchesQuery =
      !query ||
      provider.name.toLowerCase().includes(query) ||
      provider.desc.toLowerCase().includes(query) ||
      provider.id.toLowerCase().includes(query) ||
      provider.category.toLowerCase().includes(query);

    if (!matchesQuery) return false;

    if (walletCategoryFilter === 'all') return true;
    if (walletCategoryFilter === 'popular') return provider.badge === 'Popular' || provider.badge === 'Top Pick';
    return provider.category === walletCategoryFilter;
  });

  const hasNativeWallet = wallets.some((w) => !w.isExternal && Boolean(w.address));

  const createWalletModal =
    showCreateModal && createdSeed ? (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
        <div className="w-full max-w-md rounded-3xl bg-slate-900 border border-slate-800 p-6 shadow-2xl space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-amber-400" />
              <h3 className="text-base font-bold text-white">Create Your Dcoine Wallet</h3>
            </div>
            <button
              onClick={() => {
                setShowCreateModal(false);
                setCreatedSeed(null);
              }}
              className="text-slate-400 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div>
            <label className="text-xs font-medium text-slate-300 block mb-1.5">Wallet Label</label>
            <input
              type="text"
              value={newWalletName}
              onChange={(e) => setNewWalletName(e.target.value)}
              placeholder="e.g. Main Dcoine Vault"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 flex-shrink-0 text-amber-400 mt-0.5" />
            <div>
              <strong>Save these 12 words now:</strong> they are the only way to recover this wallet.
              Write them down in order and keep them offline. Dcoine support will NEVER ask for your
              seed phrase.
            </div>
          </div>

          {/* 12-Word Seed Grid */}
          <div className="grid grid-cols-3 gap-2 p-3 rounded-2xl bg-slate-950 border border-slate-800">
            {createdSeed.phrase.split(' ').map((word, idx) => (
              <div key={idx} className="flex items-center gap-1.5 p-1.5 rounded-lg bg-slate-900 text-xs">
                <span className="text-[10px] text-slate-500 font-mono w-4">{idx + 1}.</span>
                <span className="font-mono text-amber-300 font-medium">{word}</span>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between text-xs">
            <button
              onClick={() => {
                navigator.clipboard.writeText(createdSeed.phrase);
                setCopiedMnemonic(true);
                setTimeout(() => setCopiedMnemonic(false), 2000);
              }}
              className="flex items-center gap-1 text-slate-300 hover:text-amber-400"
            >
              {copiedMnemonic ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedMnemonic ? 'Mnemonic Copied!' : 'Copy 12 Words'}</span>
            </button>

            <span className="text-slate-500 text-[11px]">BIP-39 Standard 128-bit</span>
          </div>

          <button
            onClick={handleConfirmCreateWallet}
            className="w-full py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 font-bold text-sm shadow-lg shadow-amber-500/20 hover:from-amber-400 hover:to-yellow-300 transition"
          >
            I Have Saved My Seed Phrase
          </button>
        </div>
      </div>
    ) : null;

  const pinSetupModal = pinSetupWallet ? (
    <WalletPasswordModal
      isOpen
      wallet={pinSetupWallet}
      actionLabel="Choose a 6-digit PIN to secure your new wallet."
      onClose={() => setPinSetupWallet(null)}
      onVerified={() => {
        const fresh = StorageService.getWalletById(pinSetupWallet.id) || pinSetupWallet;
        onUpdateWallets(StorageService.getWallets());
        onSelectWallet(fresh);
        setPinSetupWallet(null);
      }}
    />
  ) : null;

  // No wallet yet: the user must save a seed phrase and set a PIN themselves.
  if (!hasNativeWallet) {
    return (
      <div className="space-y-5 pb-24 max-w-3xl mx-auto px-3 sm:px-4">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900 to-amber-950/40 border border-slate-800 p-6 sm:p-8 shadow-2xl">
          <div className="absolute top-0 right-0 -mt-10 -mr-10 w-48 h-48 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
          <div className="relative text-center space-y-4">
            <div className="w-16 h-16 mx-auto rounded-3xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center text-amber-400">
              <WalletCards className="w-8 h-8" />
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-white">Create your wallet first</h1>
            <p className="text-sm text-slate-300 max-w-lg mx-auto leading-relaxed">
              You do not have a Dcoine wallet yet. Deposits, withdrawals, sending, swaps and P2P
              transfers unlock after you create one.
            </p>
            <button
              onClick={handleStartCreateWallet}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 font-bold text-sm shadow-lg shadow-amber-500/20 hover:from-amber-400 hover:to-yellow-300 transition"
            >
              <Plus className="w-4 h-4" />
              <span>Create my wallet</span>
            </button>
          </div>

          <div className="relative mt-7 grid grid-cols-1 sm:grid-cols-3 gap-3 text-left">
            {[
              {
                step: '1',
                title: 'Save your 12 words',
                body: 'Your recovery phrase is shown once. Keep it offline — it is the only way to restore the wallet.',
              },
              {
                step: '2',
                title: 'Set a 6-digit PIN',
                body: 'Choose your own PIN. It confirms every deposit, send, withdrawal, swap and P2P transfer.',
              },
              {
                step: '3',
                title: 'Start using Dcoine',
                body: 'One wallet per account. Deposit DC, mine, swap, or trade on P2P once it is created.',
              },
            ].map((item) => (
              <div key={item.step} className="p-3.5 rounded-2xl bg-slate-950/80 border border-slate-800">
                <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-400 text-xs font-bold mb-2">
                  {item.step}
                </span>
                <h3 className="text-xs font-bold text-white">{item.title}</h3>
                <p className="text-[11px] text-slate-400 leading-relaxed mt-1">{item.body}</p>
              </div>
            ))}
          </div>

          <p className="relative mt-5 text-[11px] text-slate-500 text-center">
            Dcoine is non-custodial: only you hold the seed phrase and PIN. Support can never recover
            them.
          </p>
        </div>

        {createWalletModal}
        {pinSetupModal}
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-24 max-w-3xl mx-auto px-3 sm:px-4">
      {/* Wallet Balance Card */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900 to-amber-950/40 border border-slate-800 p-6 shadow-2xl">
        <div className="absolute top-0 right-0 -mt-8 -mr-8 w-44 h-44 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-800/80 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
              <WalletCards className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold text-white tracking-tight">{activeWallet.name}</h1>
                {activeWallet.isExternal && (
                  <>
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                      {activeWallet.provider?.toUpperCase()}
                    </span>
                    {activeWallet.isAuthorized ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                        Connected
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-800 text-slate-400 border border-slate-700">
                        Watch-only
                      </span>
                    )}
                  </>
                )}
              </div>
              <div className="flex items-center gap-1.5 text-xs text-slate-400 font-mono mt-0.5">
                <span>{shortenAddress(activeWallet.address, 6)}</span>
                <button
                  onClick={() => handleCopyAddress(activeWallet.address)}
                  className="hover:text-amber-400 p-0.5 transition"
                  title="Copy full address"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <button
              onClick={() => void scanOnChainDeposits('manual')}
              disabled={scanningOnChain}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-emerald-500/40 text-xs text-slate-200 transition cursor-pointer disabled:opacity-60"
              title={
                lastOnChainScan
                  ? `Last scanned ${new Date(lastOnChainScan).toLocaleTimeString()}`
                  : 'Scan chains for deposits'
              }
            >
              {scanningOnChain ? (
                <Loader2 className="w-3.5 h-3.5 text-emerald-400 animate-spin flex-shrink-0" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
              )}
              <span className="hidden sm:inline">{scanningOnChain ? 'Scanning' : 'Scan'}</span>
            </button>
            <button
              onClick={() => setShowSwitchModal(true)}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 text-xs text-slate-200 transition cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
              <span>Switch ({wallets.length})</span>
            </button>

            {!activeWallet.isExternal && (
              <>
                <button
                  onClick={() =>
                    requireWalletAuth('Enter your 6-digit wallet PIN to open recovery keys.', () =>
                      setShowKeyDetailsModal(true)
                    )
                  }
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-amber-500/40 text-xs text-amber-400 font-medium transition cursor-pointer"
                  title={
                    activeWallet.passwordHash
                      ? 'Wallet PIN is active — view seed phrase and keys'
                      : 'Set a 6-digit wallet PIN and view seed phrase'
                  }
                >
                  <Key className="w-3.5 h-3.5 flex-shrink-0" />
                  <span className="hidden sm:inline">{activeWallet.passwordHash ? 'Keys' : 'Set PIN'}</span>
                </button>
                {activeWallet.passwordHash && (
                  <span
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-[10px] font-semibold text-emerald-300"
                    title="6-digit wallet PIN is set and required for every transaction"
                  >
                    <Lock className="w-3 h-3" />
                    Locked
                  </span>
                )}
              </>
            )}
          </div>
        </div>

        {/* Balance Display */}
        <div className="mt-5">
          {activeWallet.isExternal ? (
            <>
              <span className="text-xs text-slate-400 font-medium block">On-chain Value</span>
              <div className="flex items-baseline gap-2 mt-1 flex-wrap">
                <span className="text-3xl sm:text-4xl font-extrabold text-amber-300 font-mono tracking-tight">
                  ${totalBalanceUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  <span className="text-base font-bold text-amber-400/80 ml-1.5">USD</span>
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                {visibleTokens.length} {visibleTokens.length === 1 ? 'asset' : 'assets'} detected on this wallet
              </p>
              <p className="text-xs text-amber-300 mt-1 flex items-center gap-1">
                <Coins className="w-3 h-3" />
                Platform DCOIN: {dcoinBalance.toFixed(2)} DC
                {dcoinHolding.locked > 0 ? ` (${dcoinHolding.locked.toFixed(2)} mined locked)` : ''}
              </p>
            </>
          ) : (
            <>
              <span className="text-xs text-slate-400 font-medium block">DCOIN Balance</span>
              <div className="flex items-baseline gap-2 mt-1 flex-wrap">
                <span className="text-3xl sm:text-4xl font-extrabold text-amber-300 font-mono tracking-tight">
                  {dcoinBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  <span className="text-base font-bold text-amber-400/80 ml-1.5">DC</span>
                </span>
                {nonDcTokens.length > 0 && (
                  <span className="text-xs font-semibold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                    ≈ ${totalBalanceUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} in coins
                  </span>
                )}
              </div>
              {dcoinHolding.locked > 0 && (
                <p className="text-xs text-amber-300 mt-1 flex items-center gap-1">
                  <Lock className="w-3 h-3" />
                  {dcoinHolding.locked.toFixed(2)} DC Mined Locked in native wallet
                </p>
              )}
            </>
          )}
        </div>

        {/* Action Buttons Row */}
        <div className="grid grid-cols-4 gap-2 mt-6">
          <button
            onClick={() => {
              setDepositTermsChecked(false);
              setDepositSubmitted(false);
              setDepositError(null);
              setShowDepositModal(true);
            }}
            className="flex flex-col items-center justify-center p-2.5 rounded-2xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-400 transition transform active:scale-95"
          >
            <ArrowDownLeft className="w-5 h-5 mb-1" />
            <span className="text-[11px] font-semibold">Deposit</span>
          </button>

          <button
            onClick={() => {
              setWithdrawTermsChecked(false);
              setWithdrawAddressChecked(false);
              setWithdrawRiskChecked(false);
              setWithdrawFeeTier('normal');
              setWithdrawFeeQuote({ amount: null, usd: null, reason: null });
              setWithdrawRecipientScope('external');
              setWithdrawResolution(undefined);
              setWithdrawError(null);
              setShowWithdrawModal(true);
            }}
            className="flex flex-col items-center justify-center p-2.5 rounded-2xl bg-slate-950/80 hover:bg-slate-800 border border-slate-800 text-slate-200 transition transform active:scale-95"
          >
            <ArrowUpRight className="w-5 h-5 mb-1 text-slate-300" />
            <span className="text-[11px] font-semibold">Withdraw</span>
          </button>

          <button
            onClick={openSendModal}
            className="flex flex-col items-center justify-center p-2.5 rounded-2xl bg-teal-500/10 hover:bg-teal-500/20 border border-teal-500/30 text-teal-300 transition transform active:scale-95"
          >
            <Send className="w-5 h-5 mb-1" />
            <span className="text-[11px] font-semibold">Send</span>
          </button>

          <button
            onClick={() => setShowConnectModal(true)}
            className="flex flex-col items-center justify-center p-2.5 rounded-2xl bg-slate-950/80 hover:bg-slate-800 border border-slate-800 text-slate-200 transition transform active:scale-95"
          >
            <Layers className="w-5 h-5 mb-1 text-indigo-400" />
            <span className="text-[11px] font-semibold">Connect 3P</span>
          </button>
        </div>

        {depositScanNotice && (
          <div className="mt-4 flex items-start gap-2 p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs">
            <Check className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <span className="flex-1">{depositScanNotice}</span>
            <button
              onClick={() => setDepositScanNotice(null)}
              className="text-emerald-400/70 hover:text-emerald-300"
              aria-label="Dismiss"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Asset List & Coin Management */}
      <div className="rounded-3xl bg-slate-900 border border-slate-800 p-5 shadow-xl space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-white">Cryptocurrency Holdings</h2>
            <p className="text-xs text-slate-400">Tokens on your multi-chain address</p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setShowAddChainModal(true)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-200 hover:border-teal-500/40 hover:text-teal-300 text-xs font-semibold transition cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5 flex-shrink-0" />
              <span>+ Add Chain</span>
            </button>
            <button
              onClick={() => setShowAddTokenModal(true)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 hover:bg-amber-500/20 text-xs font-semibold transition cursor-pointer"
            >
              <Coins className="w-3.5 h-3.5 flex-shrink-0" />
              <span>+ Add Token</span>
            </button>
          </div>
        </div>

        {/* Token Table / Cards */}
        <div className="space-y-2">
          {visibleTokens.length === 0 ? (
            <p className="text-center py-6 text-xs text-slate-500">No assets found in this wallet yet.</p>
          ) : (
            visibleTokens.map((token) => {
              const balance = effectiveBalance(token);
              const tokenValueUsd = balance * token.priceUsd;
              const chainName =
                allNetworks.find((network) => network.id === token.network)?.name || token.network;
              return (
                <div
                  key={token.id}
                  className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800/80 hover:border-slate-700 transition"
                >
                  <div className="flex items-center gap-3">
                    <CoinIcon
                      symbol={token.symbol}
                      network={token.network}
                      iconUrl={token.iconUrl}
                      contractAddress={token.contractAddress}
                    />

                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-bold text-white">{token.symbol}</span>
                        {token.isCustom && (
                          <span className="px-1.5 py-0.2 rounded text-[9px] bg-slate-800 text-slate-400">Custom</span>
                        )}
                        {token.listingStatus === 'coming_soon' && (
                          <span className="px-1.5 py-0.2 rounded text-[9px] bg-amber-500/15 text-amber-400 border border-amber-500/30">Coming soon</span>
                        )}
                        {token.listingStatus === 'delisted' && (
                          <span className="px-1.5 py-0.2 rounded text-[9px] bg-slate-800 text-slate-400 border border-slate-700">Delisted</span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <Layers className="w-3 h-3 flex-shrink-0" />
                          {chainName}
                        </span>
                        {token.id !== 'dcoin' && token.priceUsd > 0 && (
                          <>
                            <span className="text-slate-300">
                              ${token.priceUsd.toLocaleString('en-US', { maximumFractionDigits: 6 })}
                            </span>
                            <span className={token.change24h >= 0 ? 'text-emerald-400 font-medium' : 'text-rose-400 font-medium'}>
                              {token.change24h >= 0 ? '+' : ''}{token.change24h.toFixed(2)}%
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="text-sm font-mono font-bold text-white">
                      {balance.toLocaleString('en-US', { maximumFractionDigits: 6 })}
                    </div>
                    {token.id === 'dcoin' ? (
                      <div className="text-[11px] text-slate-500 font-mono">DC</div>
                    ) : token.priceUsd > 0 ? (
                      <div className="text-xs text-slate-400 font-mono">
                        ≈ ${tokenValueUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </div>
                    ) : null}
                    {(token.lockedBalance || 0) > 0 && (
                      <div className="text-[10px] text-amber-400 font-mono flex items-center justify-end gap-1 mt-0.5" title="Mined DCOIN locked in native platform wallet">
                        <Lock className="w-2.5 h-2.5" />
                        <span>{(token.lockedBalance || 0).toFixed(2)} Locked Mined</span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Transaction History & Filter */}
      <div className="rounded-3xl bg-slate-900 border border-slate-800 p-5 shadow-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-white">Transaction Activity</h2>
            <p className="text-xs text-slate-400">
              Every deposit, withdrawal, swap, send and transfer in one ledger. Tap a row for the full receipt.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void refreshLedger()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-950 border border-slate-800 text-slate-300 hover:text-white text-xs transition cursor-pointer"
              title="Refresh ledger"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${ledgerLoading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1 overflow-x-auto pb-1">
          {LEDGER_FILTERS.map((tab) => (
            <button
              key={tab}
              onClick={() => setHistoryFilter(tab)}
              className={`px-2.5 py-1 rounded-xl text-xs capitalize whitespace-nowrap transition ${
                historyFilter === tab
                  ? 'bg-amber-500 text-slate-950 font-bold'
                  : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
              }`}
            >
              {tab === 'pool' ? 'Pool' : tab}
            </button>
          ))}
        </div>

        <div className="space-y-2">
          {filteredActivity.length === 0 ? (
            <p className="text-center py-6 text-xs text-slate-500">
              {ledgerLoading ? 'Loading ledger…' : 'No transactions found for this filter.'}
            </p>
          ) : (
            filteredActivity.map((row) => (
              <button
                key={`${row.source}-${row.id}`}
                type="button"
                onClick={() => setSelectedActivity(row)}
                className="w-full text-left flex items-center justify-between gap-3 p-3 rounded-2xl bg-slate-950/50 border border-slate-800/70 hover:border-amber-500/40 transition text-xs cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="p-2 rounded-xl bg-slate-800 text-amber-400 shrink-0">
                    {row.type === 'deposit' && <ArrowDownLeft className="w-4 h-4 text-emerald-400" />}
                    {row.type === 'withdraw' && <ArrowUpRight className="w-4 h-4 text-rose-400" />}
                    {row.type === 'send' && <ArrowUpRight className="w-4 h-4 text-teal-300" />}
                    {row.type === 'receive' && <ArrowDownLeft className="w-4 h-4 text-teal-300" />}
                    {row.type === 'transfer' && <RefreshCw className="w-4 h-4 text-teal-300" />}
                    {row.type === 'mine' && <Sparkles className="w-4 h-4 text-amber-400" />}
                    {row.type === 'swap' && <RefreshCw className="w-4 h-4 text-blue-400" />}
                    {(row.type === 'p2p_buy' || row.type === 'p2p_sell') && (
                      <WalletCards className="w-4 h-4 text-purple-400" />
                    )}
                    {row.type === 'referral' && <Coins className="w-4 h-4 text-amber-400" />}
                    {row.isPoolType && <Layers className="w-4 h-4 text-purple-300" />}
                  </div>
                  <div className="min-w-0">
                    <span className="font-semibold text-white capitalize block truncate">
                      {activityLabel(row.type)}
                      {row.counterpartyName ? (
                        <span className="text-slate-400 font-normal normal-case">
                          {' '}
                          · {row.counterpartyName}
                        </span>
                      ) : null}
                    </span>
                    <span className="block text-[10px] text-slate-400 font-mono truncate">
                      {row.hash ? shortenAddress(row.hash, 6) : row.source === 'p2p_wallet' ? 'P2P wallet' : '—'}
                    </span>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <span
                    className={`font-mono font-bold ${row.direction === 'out' ? 'text-rose-300' : 'text-emerald-300'}`}
                  >
                    {row.direction === 'out' ? '-' : '+'}
                    {formatLedgerAmount(row.amount)} {row.symbol}
                  </span>
                  <span className="block text-[10px] text-slate-500">
                    {new Date(row.createdAt).toLocaleDateString()}
                  </span>
                </div>
              </button>
            ))
          )}
        </div>
      </div>

      {/* MODAL: Transaction receipt */}
      {selectedActivity && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md max-h-[88vh] overflow-y-auto rounded-3xl bg-slate-900 border border-slate-800 p-5 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-white capitalize">
                  {activityLabel(selectedActivity.type)}
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {selectedActivity.status === 'completed'
                    ? 'Completed'
                    : selectedActivity.status === 'pending'
                    ? 'Pending'
                    : 'Failed'}{' '}
                  · {new Date(selectedActivity.createdAt).toLocaleString()}
                </p>
              </div>
              <button
                onClick={() => setSelectedActivity(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition shrink-0 cursor-pointer"
                aria-label="Close receipt"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="text-center py-1">
              <div
                className={`text-2xl font-mono font-bold ${
                  selectedActivity.direction === 'out' ? 'text-rose-300' : 'text-emerald-300'
                }`}
              >
                {selectedActivity.direction === 'out' ? '-' : '+'}
                {formatLedgerAmount(selectedActivity.amount)} {selectedActivity.symbol}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                {formatUsd(selectedActivity.fiatValue)}
              </div>
            </div>

            <div className="rounded-2xl bg-slate-950/70 border border-slate-800 divide-y divide-slate-800/70 text-[11px]">
              {[
                {
                  label: 'Sender',
                  value:
                    selectedActivity.direction === 'out'
                      ? 'You'
                      : selectedActivity.counterpartyName ||
                        selectedActivity.fromAddress ||
                        'Dcoine',
                },
                {
                  label: 'Recipient',
                  value:
                    selectedActivity.direction === 'out'
                      ? selectedActivity.counterpartyName ||
                        selectedActivity.toAddress ||
                        'External'
                      : 'You',
                },
                { label: 'Network', value: selectedActivity.chain || selectedActivity.network || 'Dcoine' },
                {
                  label: 'Block',
                  value:
                    selectedActivity.blockNumber !== null && selectedActivity.blockNumber !== undefined
                      ? String(selectedActivity.blockNumber)
                      : '—',
                },
                {
                  label: 'Amount',
                  value: `${formatLedgerAmount(selectedActivity.amount)} ${selectedActivity.symbol}`,
                },
                {
                  label: 'Gas fee',
                  value:
                    selectedActivity.gasFee !== null && selectedActivity.gasFee !== undefined
                      ? `${formatLedgerAmount(selectedActivity.gasFee)} ${selectedActivity.symbol}`
                      : '—',
                },
                {
                  label: 'Platform fee',
                  value:
                    selectedActivity.fee !== null && selectedActivity.fee !== undefined && Number(selectedActivity.fee) > 0
                      ? `${formatLedgerAmount(selectedActivity.fee)} ${selectedActivity.symbol}${
                          selectedActivity.feeTier ? ` (${selectedActivity.feeTier})` : ''
                        }`
                      : 'None',
                },
              ].map((item) => (
                <div key={item.label} className="flex items-start justify-between gap-3 px-3 py-2">
                  <span className="text-slate-400 shrink-0">{item.label}</span>
                  <span className="font-mono text-slate-100 text-right break-all">{item.value}</span>
                </div>
              ))}
            </div>

            {selectedActivity.note && (
              <p className="text-[11px] text-slate-300 bg-slate-950/60 border border-slate-800 rounded-2xl px-3 py-2">
                {selectedActivity.note}
              </p>
            )}

            {selectedActivity.hash && (
              <div className="space-y-1">
                <span className="text-[10px] uppercase tracking-wide text-slate-500">Reference</span>
                <div className="flex items-center gap-2">
                  <code className="flex-1 min-w-0 text-[10px] font-mono text-slate-300 bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2 truncate">
                    {selectedActivity.hash}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(String(selectedActivity.hash));
                    }}
                    className="p-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-300 hover:text-white transition cursor-pointer"
                    title="Copy reference"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 1. MODAL: Create New Multi-Wallet with Mnemonic Phrase */}
      {createWalletModal}

      {/* 2. MODAL: Connect 3rd Party Wallet with Search */}
      {showConnectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md max-h-[88vh] flex flex-col rounded-3xl bg-slate-900 border border-slate-800 p-5 sm:p-6 shadow-2xl space-y-3.5 overflow-hidden">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-3 flex-shrink-0">
              <div className="min-w-0 pr-2">
                <h3 className="text-base font-bold text-white flex flex-wrap items-center gap-2 leading-snug">
                  <span>Connect External Wallet</span>
                  <span className="inline-flex items-center justify-center text-[10px] font-semibold text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded-full leading-normal text-center whitespace-nowrap tracking-wide align-middle">
                    {WALLET_PROVIDERS.length}+ Supported
                  </span>
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Search & connect your preferred Web3 or hardware wallet
                </p>
              </div>
              <button
                onClick={() => {
                  setShowConnectModal(false);
                  setWalletSearchQuery('');
                  setWalletCategoryFilter('all');
                  setConnectWalletError(null);
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition flex-shrink-0"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Awaiting Real Web3 Authorization Status */}
            {isConnectingWallet && (
              <div className="p-3 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center gap-3 text-xs text-amber-300 animate-pulse">
                <Loader2 className="w-5 h-5 animate-spin text-amber-400 shrink-0" />
                <div>
                  <span className="font-bold block">Awaiting Wallet Authorization...</span>
                  <span className="text-[11px] text-slate-300">
                    Please approve the connection prompt in your {connectingProviderName} popup window.
                  </span>
                </div>
              </div>
            )}

            {/* Connection Error Notification */}
            {connectWalletError && (
              <div className="p-3 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{connectWalletError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setConnectWalletError(null)}
                  className="p-1 hover:text-white text-slate-400 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Wallet Search Box */}
            <div className="relative flex-shrink-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={walletSearchQuery}
                onChange={(e) => setWalletSearchQuery(e.target.value)}
                placeholder="Search wallet (e.g. Rainbow, OKX, Ledger, Rabby...)"
                className="w-full bg-slate-950 border border-slate-800 rounded-2xl pl-10 pr-9 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500/40 transition"
                autoFocus
              />
              {walletSearchQuery && (
                <button
                  type="button"
                  onClick={() => setWalletSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-0.5 rounded-full hover:bg-slate-800"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Watch-only address import (works on mobile too) */}
            <div className="p-3 rounded-2xl bg-slate-950 border border-dashed border-amber-500/30 space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-300">
                <Plus className="w-3.5 h-3.5" />
                Add an address you own (watch-only)
              </div>
              <input
                type="text"
                value={watchName}
                onChange={(e) => setWatchName(e.target.value)}
                placeholder="Wallet name (optional)"
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
              />
              <input
                type="text"
                value={watchAddress}
                onChange={(e) => {
                  setWatchAddress(e.target.value);
                  setWatchError(null);
                }}
                placeholder="0x… EVM, Solana, or T… TRON address"
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
              />
              {watchError && (
                <p className="text-[11px] text-rose-300">{watchError}</p>
              )}
              <button
                type="button"
                onClick={handleAddWatchOnlyWallet}
                disabled={!watchAddress.trim()}
                className="w-full py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition disabled:opacity-50"
              >
                Add Address
              </button>
            </div>

            {/* Category Filter Pills */}
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] w-full py-0.5">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'popular', label: '🔥 Popular' },
                  { id: 'evm', label: 'EVM' },
                  { id: 'solana', label: 'Solana' },
                  { id: 'hardware', label: 'Hardware' },
                  { id: 'multi', label: 'Multi-Chain' },
                ] as const
              ).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setWalletCategoryFilter(cat.id)}
                  className={`inline-flex items-center justify-center px-3 py-1.5 rounded-xl font-medium whitespace-nowrap transition text-xs leading-none text-center ${
                    walletCategoryFilter === cat.id
                      ? 'bg-amber-500 text-slate-950 font-bold shadow-sm shadow-amber-500/30'
                      : 'bg-slate-950 text-slate-400 hover:text-slate-200 hover:bg-slate-800 border border-slate-800/80'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {/* Wallets List (Scrollable) */}
            <div className="space-y-2 overflow-y-auto pr-1 max-h-64 sm:max-h-72">
              {filteredWallets.length === 0 ? (
                <div className="p-5 rounded-2xl bg-slate-950 border border-slate-800/80 text-center space-y-3">
                  <div className="w-10 h-10 mx-auto rounded-full bg-amber-500/10 flex items-center justify-center text-amber-400">
                    <Search className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-white">No listed wallet for "{walletSearchQuery}"</p>
                    <p className="text-[11px] text-slate-400 mt-1">
                      You can connect and add this as a custom Web3 provider to your Dcoine portfolio!
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleConnectProvider(walletSearchQuery.trim(), `${walletSearchQuery.trim()} Wallet`)}
                    className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 text-xs font-bold hover:from-amber-400 hover:to-yellow-300 transition flex items-center justify-center gap-1.5 shadow-lg shadow-amber-500/20"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Connect & Add "{walletSearchQuery.trim()}"</span>
                  </button>
                </div>
              ) : (
                <>
                  {filteredWallets.map((provider) => (
                    <button
                      key={provider.id}
                      onClick={() => handleConnectProvider(provider.id, `${provider.name} Wallet`)}
                      className="w-full flex items-center justify-between p-3 rounded-2xl bg-slate-950 border border-slate-800/90 hover:border-amber-500/50 hover:bg-slate-900 transition group text-left"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-2xl flex-shrink-0">{provider.icon}</span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-white group-hover:text-amber-300 transition truncate">
                              {provider.name}
                            </span>
                            {provider.badge && (
                              <span className="text-[9px] px-1.5 py-0.2 rounded-md bg-amber-500/15 text-amber-400 font-semibold border border-amber-500/30 flex-shrink-0">
                                {provider.badge}
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] text-slate-400 truncate">{provider.desc}</p>
                        </div>
                      </div>
                      <ChevronDown className="w-4 h-4 text-slate-500 -rotate-90 group-hover:text-amber-400 flex-shrink-0 transition" />
                    </button>
                  ))}

                  {/* Quick option to connect as custom wallet if user searches */}
                  {walletSearchQuery.trim().length > 0 &&
                    !filteredWallets.some((w) => w.name.toLowerCase() === walletSearchQuery.trim().toLowerCase()) && (
                      <button
                        type="button"
                        onClick={() => handleConnectProvider(walletSearchQuery.trim(), `${walletSearchQuery.trim()} Wallet`)}
                        className="w-full flex items-center justify-between p-2.5 rounded-2xl bg-amber-500/5 border border-dashed border-amber-500/30 hover:bg-amber-500/10 text-left transition"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="text-lg">✨</span>
                          <div>
                            <span className="text-xs font-bold text-amber-400">
                              Connect as custom: "{walletSearchQuery.trim()}"
                            </span>
                            <p className="text-[10px] text-slate-400">Add custom Web3 wallet to Dcoine</p>
                          </div>
                        </div>
                        <Plus className="w-4 h-4 text-amber-400" />
                      </button>
                    )}
                </>
              )}
            </div>

            {/* Non-custodial security note & count */}
            <div className="flex items-center justify-between pt-2 border-t border-slate-800/80 text-[11px] text-slate-500 flex-shrink-0">
              <span className="flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>Non-Custodial & Encrypted</span>
              </span>
              <span>Showing {filteredWallets.length} of {WALLET_PROVIDERS.length}</span>
            </div>
          </div>
        </div>
      )}

      {/* 3. MODAL: Switch & Manage Wallets */}
      {showSwitchModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md max-h-[88vh] flex flex-col rounded-3xl bg-slate-900 border border-slate-800 p-5 sm:p-6 shadow-2xl space-y-3.5 overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-3 flex-shrink-0">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <span>Manage Wallets</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 font-semibold border border-amber-500/20">
                    {wallets.length} Connected
                  </span>
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Select active wallet, edit details, or remove wallets
                </p>
              </div>
              <button
                onClick={() => {
                  setShowSwitchModal(false);
                  setEditingWalletId(null);
                  setDeletingWalletId(null);
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Wallets List */}
            <div className="space-y-2.5 overflow-y-auto pr-1 max-h-72 sm:max-h-80">
              {wallets.map((w) => {
                const isCurrent = w.id === activeWallet.id;
                const isEditing = editingWalletId === w.id;
                const isDeleting = deletingWalletId === w.id;

                return (
                  <div
                    key={w.id}
                    className={`p-3.5 rounded-2xl border transition space-y-2.5 ${
                      isCurrent
                        ? 'bg-amber-500/10 border-amber-500/40 text-white'
                        : 'bg-slate-950 border-slate-800/90 text-slate-300'
                    }`}
                  >
                    {/* Wallet Details / Editing Input */}
                    {isEditing ? (
                      <div className="space-y-2">
                        <label className="text-[10px] font-semibold text-slate-400 block">Edit Wallet Name</label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={editingWalletName}
                            onChange={(e) => setEditingWalletName(e.target.value)}
                            placeholder="Wallet name..."
                            className="w-full bg-slate-900 border border-amber-500/60 rounded-xl px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
                            autoFocus
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSaveEditWallet(w.id);
                              if (e.key === 'Escape') setEditingWalletId(null);
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveEditWallet(w.id)}
                            className="px-2.5 py-1.5 rounded-xl bg-amber-500 text-slate-950 font-bold hover:bg-amber-400 transition flex items-center gap-1 text-xs"
                            title="Save name"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Save</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingWalletId(null)}
                            className="px-2 py-1.5 rounded-xl bg-slate-800 text-slate-300 hover:text-white transition"
                            title="Cancel"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <p className="text-[10px] text-slate-500 font-mono truncate">{w.address}</p>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-sm font-bold text-white truncate">{w.name}</span>
                            {isCurrent && (
                              <span className="inline-flex items-center gap-1 text-[9px] px-1.5 py-0.5 rounded-md bg-amber-500 text-slate-950 font-bold leading-none">
                                <Check className="w-2.5 h-2.5 stroke-[3]" />
                                Active
                              </span>
                            )}
                            {w.isExternal ? (
                              <span className="text-[9px] px-1.5 py-0.5 rounded-md bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 leading-none capitalize">
                                {w.provider || 'External'}
                              </span>
                            ) : (
                              <span className="text-[9px] px-1.5 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 leading-none">
                                Vault
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 mt-1">
                            <span className="text-xs font-mono text-slate-400">{shortenAddress(w.address, 6)}</span>
                            <button
                              type="button"
                              onClick={() => handleCopyAddress(w.address)}
                              className="text-slate-500 hover:text-amber-400 p-0.5 transition"
                              title="Copy full address"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Delete Confirmation Box */}
                    {isDeleting && (
                      <div className="p-2.5 rounded-xl bg-red-950/60 border border-red-500/40 space-y-2 animate-in fade-in">
                        <div className="flex items-center gap-1.5 text-xs text-red-300 font-medium">
                          <AlertTriangle className="w-3.5 h-3.5 text-red-400 flex-shrink-0" />
                          <span>Delete "{w.name}"? Back up private keys first!</span>
                        </div>
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setDeletingWalletId(null)}
                            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 transition"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteWallet(w.id)}
                            className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-bold text-white transition flex items-center gap-1"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Confirm Delete</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Action Row: SELECT | EDIT | DELETE */}
                    {!isDeleting && !isEditing && (
                      <div className="flex items-center justify-between pt-2 border-t border-slate-800/80 gap-1.5">
                        {/* 1. SELECT BUTTON */}
                        <button
                          type="button"
                          onClick={() => {
                            onSelectWallet(w);
                            setShowSwitchModal(false);
                          }}
                          disabled={isCurrent}
                          className={`flex-1 flex items-center justify-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                            isCurrent
                              ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40 cursor-default'
                              : 'bg-slate-900 hover:bg-amber-500 hover:text-slate-950 text-slate-200 border border-slate-800'
                          }`}
                        >
                          <Check className="w-3 h-3" />
                          <span>{isCurrent ? 'Active' : 'Select'}</span>
                        </button>

                        {/* 2. EDIT BUTTON */}
                        <button
                          type="button"
                          onClick={() => handleStartEditWallet(w)}
                          className="flex items-center justify-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-amber-400 border border-slate-800 transition"
                          title="Edit wallet details"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Edit</span>
                        </button>

                        {/* 3. DELETE BUTTON */}
                        <button
                          type="button"
                          onClick={() => setDeletingWalletId(w.id)}
                          disabled={wallets.length <= 1}
                          className={`flex items-center justify-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                            wallets.length <= 1
                              ? 'opacity-40 cursor-not-allowed bg-slate-900 border-slate-800 text-slate-500'
                              : 'bg-slate-900 hover:bg-red-950/60 hover:text-red-400 hover:border-red-500/40 text-slate-400 border-slate-800'
                          }`}
                          title={wallets.length <= 1 ? 'Cannot delete your only wallet' : 'Delete wallet'}
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Delete</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Bottom Actions */}
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800/80 flex-shrink-0">
              <div className="py-2.5 px-3 rounded-2xl bg-slate-950 border border-slate-800 text-[11px] text-slate-400 flex items-center justify-center gap-1.5 text-center">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>One vault per account</span>
              </div>

              <button
                onClick={() => {
                  setShowSwitchModal(false);
                  setShowConnectModal(true);
                }}
                className="py-2.5 px-3 rounded-2xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-xs font-semibold text-amber-400 transition flex items-center justify-center gap-1.5"
              >
                <Layers className="w-4 h-4" />
                <span>+ Connect 3P</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. MODAL: Multi-chain Deposit */}
      {showDepositModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl bg-slate-900 border border-slate-800 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-bold text-white">Deposit Crypto</h3>
                <p className="text-[11px] text-slate-400 mt-0.5">Choose chain, coin and the standard exchange fields.</p>
              </div>
              <button
                onClick={() => {
                  setShowDepositModal(false);
                  setDepositSubmitted(false);
                  setDepositCredit(null);
                  setDepositError(null);
                  setDepositTxHash('');
                }}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {depositSubmitted ? (
              <div className="space-y-4 text-center py-3">
                <div className="w-14 h-14 mx-auto rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
                  <Check className="w-7 h-7 text-emerald-400" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-white">
                    {depositToken?.symbol === 'DCOIN' ? 'Deposit request recorded' : 'Deposit verified & credited'}
                  </h4>
                  <p className="text-xs text-slate-400 mt-1">
                    {depositCredit
                      ? `${depositCredit.amount} ${depositCredit.symbol} on ${depositNetwork.name}`
                      : `${depositAmount} ${depositToken?.symbol} on ${depositNetwork.name}`}
                    {depositToken?.symbol === 'DCOIN'
                      ? ' is pending ledger confirmation.'
                      : ' was verified on-chain and added to your balance.'}
                  </p>
                  {depositCredit?.explorerUrl && (
                    <a
                      href={depositCredit.explorerUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-amber-400 hover:underline mt-2"
                    >
                      View transaction <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-left">
                  <span className="text-[10px] uppercase tracking-wide text-slate-500">Deposit address</span>
                  <div className="mt-1 flex items-center justify-between gap-2 text-xs font-mono text-amber-300 break-all">
                    <span>{depositAddress}</span>
                    <button onClick={() => handleCopyAddress(depositAddress)} className="p-1 hover:text-white">
                      {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <button
                  onClick={() => {
                    setShowDepositModal(false);
                    setDepositSubmitted(false);
                    setDepositCredit(null);
                    setDepositError(null);
                    setDepositTxHash('');
                    setDepositAmount('');
                    setDepositMemo('');
                    setDepositNote('');
                  }}
                  className="w-full py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleDepositSubmit} className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1">Chain / Network *</label>
                    <IconSelect
                      ariaLabel="Select deposit network"
                      value={depositNetwork.id}
                      onChange={(next) => handleDepositChainChange(next as NetworkId)}
                      options={chainOptionsForTokens().map((n) => ({
                        value: n.id,
                        label: networkLabel(n),
                      }))}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm font-semibold text-white hover:border-slate-700 focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1">Coin *</label>
                    <IconSelect
                      ariaLabel="Select deposit coin"
                      value={depositToken?.symbol || depositCoin}
                      onChange={(symbol) => setDepositCoin(symbol)}
                      options={depositChainTokens.map((t) => ({
                        value: t.symbol,
                        label: t.symbol,
                        hint: effectiveBalance(t).toFixed(4),
                        icon: (
                          <CoinIcon
                            symbol={t.symbol}
                            network={t.network}
                            iconUrl={coinSelectorIcon(t)}
                            contractAddress={t.contractAddress}
                            className="h-6 w-6 rounded-full object-contain"
                            fallbackClassName="h-6 w-6 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center font-bold text-[10px] text-amber-400"
                          />
                        ),
                      }))}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm font-semibold text-white hover:border-slate-700 focus:border-amber-500"
                    />
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300">
                  Selected: <span className="text-amber-400 font-bold">{depositToken?.symbol}</span> on{' '}
                  <span className="text-amber-400 font-bold">{depositNetwork.name}</span>
                </div>

                {depositToken?.symbol === 'USDT' && (
                  <div className="p-2.5 rounded-xl bg-teal-500/10 border border-teal-500/25 text-[11px] text-teal-300">
                    USDT is supported on {depositTokenChains.map((n) => n.name).join(', ')}. Your
                    receiving address is the same wallet address for every EVM chain; send USDT only on
                    the chain selected above.
                  </div>
                )}

                {/* QR Code Container */}
                {depositAddress ? (
                  <div className="flex justify-center">
                    <div className="p-3 bg-white rounded-2xl inline-block shadow-lg">
                      <AddressQr
                        value={depositAddress}
                        iconUrl={
                          branding.qrCenterLogoUrl ||
                          (depositToken
                            ? resolveTokenIcon(depositToken) || depositNetwork.iconUrl || undefined
                            : depositNetwork.iconUrl || undefined)
                        }
                        alt={`${depositNetwork.name} ${depositToken?.symbol || ''} deposit address`}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 text-center text-[11px] text-slate-500">
                    Add or generate a receiving address to show the deposit QR code.
                  </div>
                )}

                <div>
                  <span className="text-[11px] text-slate-400 block mb-1">
                    Your {depositNetwork.name} receiving address
                  </span>
                  {depositAddress ? (
                    <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-amber-300 break-all">
                      <span>{depositAddress}</span>
                      <button
                        type="button"
                        onClick={() => handleCopyAddress(depositAddress)}
                        className="p-1 hover:text-white ml-2 flex-shrink-0"
                      >
                        {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                      </button>
                    </div>
                  ) : (
                    <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-300 space-y-2">
                      <p>
                        {depositNetwork.id === 'tron'
                          ? 'This wallet has no TRON address. Connect TronLink with a TRON account, or add a TRON wallet address you control.'
                          : depositNetwork.id === 'solana'
                          ? 'This wallet has no Solana address. Connect Phantom or add your Solana wallet address.'
                          : 'This wallet has no receiving address for this chain yet.'}
                      </p>
                    </div>
                  )}
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-300 block mb-1">Deposit Amount ({depositToken?.symbol})</label>
                  <input
                    type="number"
                    step="any"
                    value={depositAmount}
                    onChange={(e) => setDepositAmount(e.target.value)}
                    placeholder="0.00 (verified on-chain, optional)"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm font-mono text-white focus:outline-none focus:border-amber-500"
                  />
                  <p className="text-[10px] text-slate-500 mt-1">
                    Minimum deposit: 5 USDT or equivalent value.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1">Memo / Tag (if required)</label>
                    <input
                      type="text"
                      value={depositMemo}
                      onChange={(e) => setDepositMemo(e.target.value)}
                      placeholder="Destination tag, memo, reference"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1">Note (optional)</label>
                    <input
                      type="text"
                      value={depositNote}
                      onChange={(e) => setDepositNote(e.target.value)}
                      placeholder="e.g. sender name or exchange"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-300 block mb-1">
                    Transaction Hash (recommended)
                  </label>
                  <input
                    type="text"
                    value={depositTxHash}
                    onChange={(e) => {
                      setDepositTxHash(e.target.value);
                      setDepositError(null);
                    }}
                    placeholder={
                      depositNetwork.id === 'tron'
                        ? 'TRON tx id (64 hex characters)'
                        : '0x… transaction hash'
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-white focus:outline-none focus:border-amber-500"
                  />
                  <p className="text-[10px] text-slate-500 mt-1">
                    Paste the hash from the sending wallet for instant, exact verification. Leave blank
                    to verify from the on-chain balance change instead.
                  </p>
                </div>

                {activeWallet.privateKey && !activeWallet.isExternal && (
                  <p className="text-[11px] text-slate-500">
                    This address is controlled by your platform wallet key. Import that private key into
                    MetaMask/TronLink (Key Details) to sign withdrawals. Never share the key with anyone.
                  </p>
                )}

                {depositError && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-300 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{depositError}</span>
                  </div>
                )}

                <p className="text-[11px] text-slate-500">
                  Send only {depositToken?.symbol} on {depositNetwork.name}. Wrong-chain or wrong-token
                  deposits can be permanently lost. Your balance is credited only after the transaction is
                  verified on-chain.
                </p>

                <TermsConsent
                  checked={depositTermsChecked}
                  onChange={setDepositTermsChecked}
                  action="deposit"
                />

                <button
                  type="submit"
                  disabled={
                    !depositTermsChecked ||
                    verifyingDeposit ||
                    !depositAddress ||
                    (!activeWallet.privateKey &&
                      !activeWallet.isExternal &&
                      depositNetwork.id !== 'dcoine')
                  }
                  className="w-full py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm shadow-lg shadow-amber-500/20 disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2"
                >
                  {verifyingDeposit && <Loader2 className="w-4 h-4 animate-spin" />}
                  {verifyingDeposit ? 'Verifying on-chain…' : 'I Have Sent the Deposit — Verify'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* 5. MODAL: Multi-chain Withdrawal */}
      {showWithdrawModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl bg-slate-900 border border-slate-800 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-bold text-white">Withdraw Crypto</h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Same address detection and fee structures as Send: Dcoine wallets use internal
                  fees, other addresses use external commission.
                </p>
              </div>
              <button onClick={() => setShowWithdrawModal(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleWithdrawSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="text-xs font-medium text-slate-300 block mb-1">Chain / Network *</label>
                  <IconSelect
                    ariaLabel="Select withdrawal network"
                    value={withdrawNetwork.id}
                    onChange={(next) => handleWithdrawChainChange(next as NetworkId)}
                    options={transferChainOptions().map((n) => ({
                      value: n.id,
                      label: networkLabel(n),
                    }))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm font-semibold text-white hover:border-slate-700 focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-300 block mb-1">Coin *</label>
                  <IconSelect
                    ariaLabel="Select withdrawal coin"
                    value={withdrawToken?.symbol || selectedWithdrawToken}
                    onChange={(symbol) => setSelectedWithdrawToken(symbol)}
                    options={withdrawChainTokens.map((t) => ({
                      value: t.symbol,
                      label: t.symbol,
                      hint: availableForSymbol(t.symbol).toFixed(4),
                      icon: (
                        <CoinIcon
                          symbol={t.symbol}
                          network={t.network}
                          iconUrl={coinSelectorIcon(t)}
                          contractAddress={t.contractAddress}
                          className="h-6 w-6 rounded-full object-contain"
                          fallbackClassName="h-6 w-6 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center font-bold text-[10px] text-amber-400"
                        />
                      ),
                    }))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm font-semibold text-white hover:border-slate-700 focus:border-amber-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-950 border border-slate-800 text-xs">
                <span className="text-slate-400">
                  Available balance in this wallet
                </span>
                <span className="font-mono font-bold text-emerald-400">
                  {withdrawAvailable.toLocaleString(undefined, {
                    minimumFractionDigits: 0,
                    maximumFractionDigits: 8,
                  })}{' '}
                  {withdrawSymbol}
                </span>
              </div>

              {withdrawToken?.symbol === 'USDT' && (
                <div className="p-2.5 rounded-xl bg-teal-500/10 border border-teal-500/25 text-[11px] text-teal-300">
                  USDT withdrawal is available on {withdrawTokenChains.map((n) => n.name).join(', ')}.
                  Confirm the destination address matches the selected network.
                </div>
              )}

              {withdrawSymbol === 'DCOIN' && (
                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-300 leading-relaxed">
                  {withdrawLocked > 0
                    ? `${withdrawLocked.toFixed(2)} DC of mined balance is locked in the native vault and cannot be withdrawn yet.`
                    : 'Mined DC stays locked in the native vault until a withdrawal policy is enabled.'}
                </div>
              )}

              <div>
                <label className="text-xs font-medium text-slate-300 block mb-1">
                  {withdrawNetwork.name} Destination Address *
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    required
                    value={withdrawAddress}
                    onChange={(e) => setWithdrawAddress(e.target.value)}
                    placeholder={
                      withdrawNetwork.id === 'solana'
                        ? 'Base58 Solana address'
                        : withdrawNetwork.id === 'tron'
                        ? 'T... TRON (TRC20) address'
                        : '0x... recipient address'
                    }
                    className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-white focus:outline-none focus:border-amber-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowQrScanner(true)}
                    className="flex items-center gap-1 px-3 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-semibold hover:bg-amber-500/20 whitespace-nowrap"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    Scan QR
                  </button>
                </div>
                <p className="text-[10px] text-slate-500 mt-1">
                  {!withdrawAddress.trim() ? (
                    'Dcoine platform wallet addresses use internal platform fees. Other wallet / DEX / CEX addresses use the external withdrawal commission.'
                  ) : withdrawRecipientScope === 'internal' ? (
                    <span className="text-teal-300">
                      Dcoine platform wallet detected — internal platform fee structure applies.
                    </span>
                  ) : withdrawResolution === undefined ? (
                    'Checking address…'
                  ) : withdrawResolution?.matched === false ? (
                    withdrawResolution.reason ||
                    'No Dcoine platform wallet matches this address — external withdrawal commission applies.'
                  ) : (
                    'External wallet address detected — external withdrawal commission applies.'
                  )}
                </p>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-300 block mb-1">Memo / Tag / Reference (if required)</label>
                <input
                  type="text"
                  value={withdrawMemo}
                  onChange={(e) => setWithdrawMemo(e.target.value)}
                  placeholder="Destination tag or exchange memo"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-medium text-slate-300">Amount ({withdrawToken?.symbol}) *</span>
                  <button
                    type="button"
                    onClick={() => void handleWithdrawMax()}
                    disabled={isSubmittingWithdraw || isPreparingWithdrawMax}
                    className="text-amber-400 hover:underline font-semibold disabled:opacity-50"
                  >
                    {isPreparingWithdrawMax ? 'Calculating…' : 'Max Transferable'}
                  </button>
                </div>
                {withdrawSymbol === 'DCOIN' && (
                  <div className="mb-2 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-300 flex items-start gap-2">
                    <Lock className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
                    <div>
                      <strong>DCOIN (DC) is locked:</strong> it can be mined and held, but it
                      cannot be withdrawn, sent or transferred anywhere.
                    </div>
                  </div>
                )}
                <input
                  type="number"
                  step="any"
                  required
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm font-mono text-white focus:outline-none focus:border-amber-500"
                />
                <p className="text-[10px] text-slate-500 mt-1">
                  Minimum withdrawal: 5 USDT or equivalent value.
                </p>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-300 block mb-1">Note (optional)</label>
                <input
                  type="text"
                  value={withdrawNote}
                  onChange={(e) => setWithdrawNote(e.target.value)}
                  placeholder="e.g. withdrawal purpose or sender note"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <FeeTierSelect
                tiers={withdrawFeeTiers}
                membership={feeMembership}
                value={withdrawFeeTier}
                onChange={(next) => {
                  setWithdrawFeeTier(next);
                  setWithdrawFeeQuote({ amount: null, usd: null, reason: null });
                  setWithdrawError(null);
                }}
                kind={withdrawRecipientScope === 'internal' ? 'send' : 'withdrawal'}
                scopeLabel={
                  withdrawRecipientScope === 'internal'
                    ? 'Internal platform transfer fees'
                    : 'External withdrawal commission'
                }
                feeAmount={withdrawFeeQuote.amount}
                feeUsd={withdrawFeeQuote.usd}
                symbol={withdrawToken?.symbol}
                quoteReason={withdrawFeeQuote.reason}
                disabled={isSubmittingWithdraw}
              />

              <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800 text-xs space-y-1">
                <div className="flex justify-between text-slate-400">
                  <span>Network</span>
                  <span className="text-slate-200 font-mono">{withdrawNetwork.name}</span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Fee structure</span>
                  <span className="text-slate-200">
                    {withdrawRecipientScope === 'internal'
                      ? 'Internal platform transfer'
                      : 'External withdrawal commission'}
                  </span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Fee type</span>
                  <span className="text-slate-200 font-mono capitalize">{withdrawFeeTier}</span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Platform fee</span>
                  <span className="text-slate-200 font-mono">
                    {withdrawFeeQuote.amount !== null
                      ? `${withdrawFeeQuote.amount} ${withdrawToken?.symbol || ''}`
                      : '—'}
                  </span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Network gas</span>
                  <span className="text-slate-200 font-mono">paid by your wallet</span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Signing</span>
                  <span className="text-emerald-400">
                    {withdrawNetwork.id === 'tron' ? 'TronLink' : 'MetaMask / Web3 wallet'}
                  </span>
                </div>
              </div>

              {withdrawNetwork.id !== 'dcoine' &&
                (withdrawNetwork.id === 'tron' ? !hasTronLink() : !hasInjectedEvm()) && (
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-300 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      {withdrawNetwork.id === 'tron'
                        ? 'TronLink was not detected. Install TronLink or open Dcoine in the TronLink dApp browser to sign this TRON withdrawal.'
                        : 'No Web3 wallet detected. Install MetaMask/Trust or open Dcoine inside your wallet browser to sign this withdrawal.'}
                    </span>
                  </div>
                )}

              {withdrawError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-300 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{withdrawError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmittingWithdraw}
                className="w-full py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm shadow-lg shadow-amber-500/20 transition disabled:opacity-50 inline-flex items-center justify-center gap-2"
              >
                {isSubmittingWithdraw && <Loader2 className="w-4 h-4 animate-spin" />}
                {isSubmittingWithdraw ? 'Signing & broadcasting…' : 'Review Withdrawal'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 5b. MODAL: Withdrawal security confirmation */}
      {showWithdrawConfirm && (
        <div className="fixed inset-0 z-[55] flex items-center justify-center bg-black/85 backdrop-blur-sm p-4">
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl bg-slate-900 border border-slate-800 p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-400" />
                <div>
                  <h3 className="text-base font-bold text-white">Confirm Withdrawal</h3>
                  <p className="text-[11px] text-slate-400">
                    {withdrawToken?.symbol === 'DCOIN'
                      ? 'Submit this transfer to the platform review queue.'
                      : 'You will sign this transaction in your own wallet.'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowWithdrawConfirm(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-400">Amount</span>
                <span className="font-mono font-bold text-white">
                  {withdrawAmount} {withdrawToken?.symbol}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Network</span>
                <span className="text-slate-200">{withdrawNetwork.name}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-400 shrink-0">Destination</span>
                <span className="font-mono text-slate-200 break-all text-right">
                  {withdrawAddress}
                </span>
              </div>
              {withdrawMemo.trim() && (
                <div className="flex justify-between gap-4">
                  <span className="text-slate-400 shrink-0">Memo / Tag</span>
                  <span className="text-slate-200 break-all text-right">{withdrawMemo}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-400">Network gas</span>
                <span className="text-slate-200">
                  {withdrawToken?.symbol === 'DCOIN' ? 'None (platform ledger)' : 'Paid by your wallet'}
                </span>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-[11px] text-rose-300 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Withdrawals are irreversible. If the destination address or network is wrong, the funds
                cannot be recovered.
              </span>
            </div>

            <label className="flex items-start gap-2 text-[11px] text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={withdrawAddressChecked}
                onChange={(e) => setWithdrawAddressChecked(e.target.checked)}
                className="mt-0.5 accent-amber-500"
              />
              <span>
                I checked the destination address and the {withdrawNetwork.name} network. I understand
                that sending on the wrong network can lose the funds.
              </span>
            </label>
            <label className="flex items-start gap-2 text-[11px] text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={withdrawRiskChecked}
                onChange={(e) => setWithdrawRiskChecked(e.target.checked)}
                className="mt-0.5 accent-amber-500"
              />
              <span>
                I authorise this withdrawal
                {withdrawToken?.symbol === 'DCOIN' ? ' for platform review' : ' to be signed in my wallet'}.
              </span>
            </label>

            <TermsConsent
              checked={withdrawTermsChecked}
              onChange={setWithdrawTermsChecked}
              action="withdrawal"
            />

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowWithdrawConfirm(false)}
                className="flex-1 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs font-semibold text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() =>
                  requireWalletAuth('Enter your 6-digit wallet PIN to authorize this withdrawal.', () =>
                    void executeWithdraw()
                  )
                }
                disabled={!withdrawAddressChecked || !withdrawRiskChecked || !withdrawTermsChecked}
                className="flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {withdrawToken?.symbol === 'DCOIN' ? 'Submit for Review' : 'Sign & Send'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. MODAL: Add Chain */}
      {showAddChainModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl bg-slate-900 border border-slate-800 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-bold text-white">Add Chain</h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Enable a network on your existing wallet. No new wallet is created.
                </p>
              </div>
              <button onClick={() => setShowAddChainModal(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Supported chains</span>
              <div className="max-h-52 overflow-y-auto space-y-2 pr-1">
                {allNetworks.map((network) => {
                  const enabled = tokens.some(
                    (t) => t.network === network.id && t.symbol.toUpperCase() === network.symbol.toUpperCase()
                  );
                  return (
                    <div
                      key={network.id}
                      className="flex items-center justify-between gap-3 p-2.5 rounded-2xl bg-slate-950 border border-slate-800"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {network.iconUrl ? (
                          <img src={network.iconUrl} alt={network.symbol} className="w-7 h-7 rounded-full object-contain" />
                        ) : (
                          <div className="w-7 h-7 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-[10px] font-bold text-amber-400">
                            {network.symbol.slice(0, 3)}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">{network.name}</div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            {network.symbol} · Chain ID {network.chainId}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAddBuiltInChain(network)}
                        className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition ${
                          enabled && activeNetwork.id === network.id
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                            : enabled
                            ? 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                            : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                        }`}
                      >
                        {enabled && activeNetwork.id === network.id ? 'Active' : enabled ? 'Switch' : 'Enable'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-slate-800 pt-3">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Add a custom EVM chain</span>
              <form onSubmit={handleAddCustomChain} className="space-y-3 mt-2">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] font-medium text-slate-300 block mb-1">Chain Name *</label>
                    <input
                      type="text"
                      value={customChainName}
                      onChange={(e) => setCustomChainName(e.target.value)}
                      placeholder="e.g. Sidra Chain"
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-300 block mb-1">Native Symbol *</label>
                    <input
                      type="text"
                      value={customChainSymbol}
                      onChange={(e) => setCustomChainSymbol(e.target.value.toUpperCase())}
                      placeholder="e.g. SDA"
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white uppercase focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-[11px] font-medium text-slate-300 block mb-1">RPC URL *</label>
                  <input
                    type="url"
                    value={customChainRpc}
                    onChange={(e) => setCustomChainRpc(e.target.value)}
                    placeholder="https://rpc.example.com"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] font-medium text-slate-300 block mb-1">Chain ID *</label>
                    <input
                      type="number"
                      value={customChainId}
                      onChange={(e) => setCustomChainId(e.target.value)}
                      placeholder="e.g. 97453"
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-300 block mb-1">Decimals</label>
                    <input
                      type="number"
                      value={customChainDecimals}
                      onChange={(e) => setCustomChainDecimals(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-[11px] font-medium text-slate-300 block mb-1">Block Explorer URL</label>
                  <input
                    type="url"
                    value={customChainExplorer}
                    onChange={(e) => setCustomChainExplorer(e.target.value)}
                    placeholder="https://scan.example.com"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-white focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div className="p-3 rounded-xl bg-teal-500/10 border border-teal-500/20 text-[11px] text-teal-300 flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>Only add EVM-compatible chains with a public RPC you trust. Test with a small amount first.</span>
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-xs shadow-md transition"
                >
                  Enable Chain on This Wallet
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* 7. MODAL: Add Custom Token */}
      {showAddTokenModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-3xl bg-slate-900 border border-slate-800 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold text-white">Import Custom Token</h3>
              <button onClick={() => setShowAddTokenModal(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddCustomToken} className="space-y-3.5">
              <div>
                <label className="text-xs font-medium text-slate-300 block mb-1">Network</label>
                <select
                  value={customTokenNetwork}
                  onChange={(e) => setCustomTokenNetwork(e.target.value as NetworkId)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none"
                >
                  {allNetworks.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-300 block mb-1">Contract Address</label>
                <input
                  type="text"
                  required
                  value={customTokenContract}
                  onChange={(e) => setCustomTokenContract(e.target.value)}
                  placeholder="0x..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-medium text-slate-300 block mb-1">Token Symbol</label>
                  <input
                    type="text"
                    required
                    value={customTokenSymbol}
                    onChange={(e) => setCustomTokenSymbol(e.target.value)}
                    placeholder="e.g. PEPE"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-300 block mb-1">Decimals</label>
                  <input
                    type="number"
                    value={customTokenDecimals}
                    onChange={(e) => setCustomTokenDecimals(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-300 block mb-1">Token Name (Optional)</label>
                <input
                  type="text"
                  value={customTokenName}
                  onChange={(e) => setCustomTokenName(e.target.value)}
                  placeholder="e.g. Pepe Coin"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm shadow-lg shadow-amber-500/20 transition"
              >
                Import Token
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 7. MODAL: View Seed Phrase and Private Keys */}
      {showKeyDetailsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-3xl bg-slate-900 border border-slate-800 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Lock className="w-5 h-5 text-amber-400" />
                <h3 className="text-base font-bold text-white">Wallet Security Credentials</h3>
              </div>
              <button onClick={() => setShowKeyDetailsModal(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-400">Vault: {activeWallet.name}</span>
              <button
                onClick={() => setRevealSecret(!revealSecret)}
                className="flex items-center gap-1 text-xs text-amber-400 hover:underline"
              >
                {revealSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{revealSecret ? 'Hide Credentials' : 'Tap to Reveal'}</span>
              </button>
            </div>

            {/* Mnemonic Seed Phrase */}
            <div>
              <span className="text-xs font-semibold text-slate-300 block mb-1">12-Word Mnemonic Phrase</span>
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 font-mono text-xs text-amber-300 select-all">
                {revealSecret
                  ? activeWallet.mnemonicPhrase || 'No mnemonic for external wallet.'
                  : '•••••••••••• •••••••••••• •••••••••••• ••••••••••••'}
              </div>
            </div>

            {/* Private Key */}
            <div>
              <span className="text-xs font-semibold text-slate-300 block mb-1">Private Key (Hex)</span>
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 font-mono text-xs text-slate-300 break-all select-all">
                {revealSecret
                  ? activeWallet.privateKey || 'Managed by external provider.'
                  : '••••••••••••••••••••••••••••••••••••••••••••••••••••••••••••••••'}
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
              <strong>Caution:</strong> Anyone with access to your private key or mnemonic can permanently control all your assets. Never share these credentials.
            </div>

            <button
              onClick={() => setShowKeyDetailsModal(false)}
              className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* 8. MODAL: Provider Extension Not Installed Prompt */}
      {installGuideModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="w-full max-w-sm rounded-3xl bg-slate-900 border border-slate-800 p-6 shadow-2xl space-y-4 text-center">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <WalletCards className="w-6 h-6" />
            </div>

            <div>
              <h3 className="text-base font-bold text-white">{installGuideModal.name} Not Detected</h3>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                The {installGuideModal.name} browser extension was not found in your current browser. To connect and authorize with your real on-chain account, please install the official extension or open Dcoine in your wallet's built-in dApp browser.
              </p>
            </div>

            <div className="space-y-2 pt-1">
              <a
                href={installGuideModal.url}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 hover:from-amber-400 hover:to-yellow-300 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 shadow-md transition cursor-pointer"
              >
                <span>Install Official {installGuideModal.name}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>

              <p className="text-[10px] text-slate-500 leading-relaxed">
                No fabricated wallets are created. After installing, connect the real extension, or add
                your address above as watch-only.
              </p>

              <button
                type="button"
                onClick={() => setInstallGuideModal(null)}
                className="text-xs text-slate-500 hover:text-slate-300 py-1 block mx-auto cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
      {showSendModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl bg-slate-900 border border-slate-800 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Send className="w-4 h-4 text-teal-300" />
                  {sendRecipientScope === 'external'
                    ? 'Send to an External Wallet'
                    : 'Send to a Dcoine User'}
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {sendRecipientScope === 'external'
                    ? 'External withdrawal — network gas is paid by your wallet. External commission applies.'
                    : 'Instant platform transfer — no network gas, no external address.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSendModal(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {sendSuccess ? (
              <div className="space-y-4 text-center py-2">
                <div className="mx-auto w-14 h-14 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
                  <Check className="w-7 h-7 text-emerald-400" />
                </div>
                <div>
                  <p className="text-sm font-bold text-white">
                    {sendSuccess.amount.toLocaleString(undefined, { maximumFractionDigits: 8 })}{' '}
                    {sendSuccess.symbol} sent
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    Delivered to <span className="text-teal-300 font-semibold">{sendSuccess.recipient}</span>
                  </p>
                  <p className="text-[10px] text-slate-500 font-mono mt-2 break-all">
                    Ref: {sendSuccess.hash}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs flex items-center justify-between">
                  <span className="text-slate-400">Remaining {sendSuccess.symbol}</span>
                  <span className="font-mono font-bold text-emerald-400">
                    {sendAvailable.toLocaleString(undefined, { maximumFractionDigits: 8 })}
                  </span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSendSuccess(null);
                      setSendRecipient('');
                      setSendAmount('');
                      setSendNote('');
                    }}
                    className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200"
                  >
                    Send Again
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowSendModal(false)}
                    className="flex-1 py-2.5 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-bold"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSendSubmit} className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1">Chain / Network *</label>
                    <IconSelect
                      ariaLabel="Select send network"
                      value={sendChain}
                      onChange={(next) => handleSendChainChange(next as NetworkId)}
                      options={transferChainOptions().map((n) => ({
                        value: n.id,
                        label: networkLabel(n),
                      }))}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm font-semibold text-white hover:border-slate-700 focus:border-teal-500"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1">Coin *</label>
                    <IconSelect
                      ariaLabel="Select send coin"
                      value={sendToken?.id || ''}
                      onChange={(next) => {
                        setSendTokenId(next);
                        setSendFeeQuote({ amount: null, usd: null, reason: null });
                        setSendError(null);
                      }}
                      options={sendChainTokens.map((t) => ({
                        value: t.id,
                        label: t.symbol,
                        hint: effectiveBalance(t).toLocaleString(undefined, { maximumFractionDigits: 6 }),
                        icon: (
                          <CoinIcon
                            symbol={t.symbol}
                            network={t.network}
                            iconUrl={coinSelectorIcon(t)}
                            contractAddress={t.contractAddress}
                            className="h-6 w-6 rounded-full object-contain"
                            fallbackClassName="h-6 w-6 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center font-bold text-[10px] text-amber-400"
                          />
                        ),
                      }))}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm font-semibold text-white hover:border-slate-700 focus:border-teal-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-300 block mb-1">Recipient *</label>
                  <input
                    type="text"
                    value={sendRecipient}
                    onChange={(event) => {
                      setSendRecipient(event.target.value);
                      setSendError(null);
                    }}
                    placeholder="Username, email, referral code, account ID or wallet address"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-teal-500"
                  />
                  <p className="text-[10px] text-slate-500 mt-1">
                    {!sendRecipient.trim() ? (
                      'Dcoine account (username / email / referral code / ID) uses internal fees. A wallet address uses the external withdrawal commission.'
                    ) : sendRecipientScope === 'external' ? (
                      <span className="text-amber-400">
                        External wallet detected — external withdrawal fee structure applies.
                      </span>
                    ) : sendRecipientMatched === true ? (
                      <span className="text-teal-300">
                        Dcoine account found — internal transfer fee structure applies.
                      </span>
                    ) : sendRecipientMatched === false ? (
                      'No Dcoine account matches this recipient. Check it or paste a wallet address for an external withdrawal.'
                    ) : (
                      'Checking recipient…'
                    )}
                  </p>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-slate-300">Amount *</label>
                    <span className="text-[10px] text-slate-400">
                      Available:{' '}
                      <strong className="text-teal-300 font-mono">
                        {sendAvailable.toLocaleString(undefined, { maximumFractionDigits: 8 })}{' '}
                        {sendToken?.symbol}
                      </strong>
                    </span>
                  </div>
                  <div className="relative">
                    <input
                      type="number"
                      step="any"
                      value={sendAmount}
                      onChange={(event) => {
                        setSendAmount(event.target.value);
                        setSendError(null);
                      }}
                      placeholder={
                        sendToken?.symbol === 'DCOIN' ? 'Mined DC is locked until release' : '0.00'
                      }
                      className="w-full pl-3.5 pr-14 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm font-mono text-white focus:outline-none focus:border-teal-500"
                    />
                    <button
                      type="button"
                      onClick={() => void handleSendMax()}
                      disabled={isSending || isPreparingSendMax}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-bold text-teal-300 hover:text-teal-200 disabled:opacity-50"
                    >
                      {isPreparingSendMax ? '…' : 'MAX'}
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-1">
                    {sendRecipientScope === 'external'
                      ? 'Minimum external withdrawal: 5 USDT or equivalent value.'
                      : 'Minimum send: 0.01 USDT or equivalent value.'}
                  </p>
                </div>

                <FeeTierSelect
                  tiers={sendFeeTiers}
                  membership={feeMembership}
                  value={sendFeeTier}
                  onChange={(next) => {
                    setSendFeeTier(next);
                    setSendFeeQuote({ amount: null, usd: null, reason: null });
                    setSendError(null);
                  }}
                  kind={sendRecipientScope === 'external' ? 'withdrawal' : 'send'}
                  scopeLabel={
                    sendRecipientScope === 'external'
                      ? 'External withdrawal commission'
                      : 'Internal platform transfer fees'
                  }
                  feeAmount={sendFeeQuote.amount}
                  feeUsd={sendFeeQuote.usd}
                  symbol={sendToken?.symbol}
                  quoteReason={sendFeeQuote.reason}
                  disabled={isSending}
                />

                <div>
                  <label className="text-xs font-medium text-slate-300 block mb-1">Note (optional)</label>
                  <input
                    type="text"
                    value={sendNote}
                    onChange={(event) => setSendNote(event.target.value)}
                    placeholder="Visible to the recipient"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-teal-500"
                  />
                </div>

                {sendError && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-300 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{sendError}</span>
                  </div>
                )}

                <TermsConsent checked={sendTermsChecked} onChange={setSendTermsChecked} action="transfer" />

                <button
                  type="submit"
                  disabled={!sendTermsChecked || isSending}
                  className="w-full py-3 rounded-2xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-sm shadow-lg shadow-teal-500/20 disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2"
                >
                  {isSending && <Loader2 className="w-4 h-4 animate-spin" />}
                  {isSending
                    ? 'Sending…'
                    : sendRecipientScope === 'external'
                    ? 'Continue to Withdrawal'
                    : `Send ${sendToken?.symbol || 'Funds'}`}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      <QRScannerModal
        open={showQrScanner}
        onClose={() => setShowQrScanner(false)}
        onDetect={(value) => {
          setWithdrawAddress(value);
          setShowQrScanner(false);
        }}
      />
      <WalletPasswordModal
        isOpen={Boolean(walletAuthAction)}
        wallet={activeWallet}
        actionLabel={walletAuthAction?.label || 'Confirm this transaction.'}
        onClose={() => setWalletAuthAction(null)}
        onVerified={() => {
          const fresh = StorageService.getWalletById(activeWallet.id);
          if (fresh) {
            onUpdateWallets(StorageService.getWallets());
            onSelectWallet(fresh);
          }
          const action = walletAuthAction;
          setWalletAuthAction(null);
          action?.run();
        }}
      />
      {pinSetupModal}
    </div>
  );
};
