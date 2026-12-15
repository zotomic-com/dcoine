import React, { useState, useEffect } from 'react';
import {
  Repeat2,
  ArrowDownUp,
  Settings,
  Sparkles,
  Info,
  AlertCircle,
  Plus,
  X,
  ShieldCheck,
  AlertTriangle,
  Layers,
  Coins,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { BlockchainNetwork, NetworkId, PlatformCommissionConfig, SwapConfig, TokenItem, PlatformTokenStat, UserWallet } from '../types';
import { StorageService } from '../services/storage';
import { BalanceService } from '../services/balanceService';
import { isDcoinToken } from '../services/balances';
import { ServerSync } from '../services/serverSync';
import { generateAddress, generateTxHash } from '../utils/crypto';
import { popularTokens, MAX_POPULAR_TOKENS } from '../utils/tokenPopularity';
import { networkLabel } from '../utils/networks';
import { MIN_TRANSFER_USD } from '../utils/minimums';
import { CoinIcon } from './CoinIcon';
import { IconSelect } from './IconSelect';
import { WalletPasswordModal } from './WalletPasswordModal';
import { TermsConsent } from './TermsConsent';

interface SwapViewProps {
  tokens: TokenItem[];
  activeWallet: UserWallet;
  activeNetwork: BlockchainNetwork;
  networks: BlockchainNetwork[];
  onSelectNetwork: (network: BlockchainNetwork) => void;
  onUpdateTokens: (tokens: TokenItem[]) => void;
  onNetworksChanged: () => void;
  pricesUpdatedAt?: number;
  onRefreshPrices?: () => Promise<void> | void;
}

export const SwapView: React.FC<SwapViewProps> = ({
  tokens,
  activeWallet,
  activeNetwork,
  networks,
  onSelectNetwork,
  onUpdateTokens,
  onNetworksChanged,
  pricesUpdatedAt,
  onRefreshPrices,
}) => {
  const allNetworks = networks && networks.length > 0 ? networks : StorageService.getAllNetworks();
  const branding = StorageService.getSiteBranding();
  /** DCOIN picks up the admin-configured selector logo; other coins keep official artwork. */
  const coinSelectorIcon = (token: TokenItem): string | undefined =>
    isDcoinToken(token) ? branding.coinSelectorLogoUrl || token.iconUrl : token.iconUrl;

  // Spot balances scanned for the active wallet (persisted by WalletView).
  // Using the shared map keeps Swap in sync with the wallet and P2P pages.
  const [onChainBalances, setOnChainBalances] = useState<Record<string, number>>(() =>
    activeWallet ? StorageService.getOnChainBalances(activeWallet.id) : {}
  );
  useEffect(() => {
    setOnChainBalances(activeWallet ? StorageService.getOnChainBalances(activeWallet.id) : {});
  }, [activeWallet?.id]);

  const balanceOf = (token?: TokenItem | null): number => {
    if (!token) return 0;
    const ledger = Number(token.balance) || 0;
    if (token.symbol.toUpperCase() === 'DCOIN') return ledger;
    if (activeWallet?.isExternal) return onChainBalances[token.id] ?? 0;
    // Native vault: show the larger of the platform ledger and the last scan.
    return Math.max(onChainBalances[token.id] ?? 0, ledger);
  };

  // Live admin swap configuration
  const [swapConfig, setSwapConfig] = useState<SwapConfig>(() => StorageService.getSwapConfig());
  const [commissionConfig, setCommissionConfig] = useState<PlatformCommissionConfig>(() =>
    StorageService.getCommissionConfig()
  );

  useEffect(() => {
    setSwapConfig(StorageService.getSwapConfig());
    setCommissionConfig(StorageService.getCommissionConfig());

    let bc: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel('dcoine_commissions_bus');
        bc.onmessage = (event) => {
          if (event.data?.type === 'COMMISSIONS_UPDATED') {
            setCommissionConfig(event.data.payload || StorageService.getCommissionConfig());
          }
        };
      }
    } catch {}

    const handleStorage = () => {
      setSwapConfig(StorageService.getSwapConfig());
      setCommissionConfig(StorageService.getCommissionConfig());
    };
    window.addEventListener('storage', handleStorage);
    return () => {
      if (bc) bc.close();
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  // Filter tokens strictly based on Admin configuration: enabledInSwap !== false.
  // DCOIN (DC) is locked and can never be swapped, so it is not offered here.
  const activeSwapTokens = tokens.filter((t) => t.enabledInSwap !== false && !isDcoinToken(t));
  const availableTokens = activeSwapTokens.length > 0 ? activeSwapTokens : tokens.filter((t) => !isDcoinToken(t));

  const initialFrom = availableTokens.find(
    (t) => t.symbol === (swapConfig.defaultFromToken || 'USDT')
  ) || availableTokens[0] || tokens[0];
  const initialTo = availableTokens.find(
    (t) => t.symbol === (swapConfig.defaultToToken || 'USDT')
  ) || availableTokens.find((t) => t.id !== initialFrom?.id) || availableTokens[0] || tokens[0];

  const [fromTokenId, setFromTokenId] = useState<string>(initialFrom?.id || 'usdt-bsc');
  const [toTokenId, setToTokenId] = useState<string>(initialTo?.id || 'usdt-bsc');
  const [fromChain, setFromChain] = useState<NetworkId>(initialFrom?.network || activeNetwork.id);
  const [toChain, setToChain] = useState<NetworkId>(initialTo?.network || activeNetwork.id);
  const [fromAmount, setFromAmount] = useState<string>('50');
  const [slippage, setSlippage] = useState<number>(swapConfig.defaultSlippage || 0.5);
  const [showSettings, setShowSettings] = useState(false);
  const [isSwapping, setIsSwapping] = useState(false);
  const [swapError, setSwapError] = useState<string | null>(null);

  // Global delisted-token buy/sell counters (buy limits live here).
  const [platformStats, setPlatformStats] = useState<Record<string, PlatformTokenStat>>(
    () => StorageService.getPlatformTokenStats()
  );

  useEffect(() => {
    let cancelled = false;
    void ServerSync.fetchPlatformTokenStats().then((remote) => {
      if (cancelled || !remote) return;
      // Global (server) counters are authoritative for buy limits.
      setPlatformStats((prev) => ({ ...prev, ...remote }));
      StorageService.savePlatformTokenStats({ ...StorageService.getPlatformTokenStats(), ...remote });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Rate auto-refresh + confirmation
  const [clock, setClock] = useState<number>(Date.now());
  const [refreshingRates, setRefreshingRates] = useState(false);
  const [showSwapConfirm, setShowSwapConfirm] = useState(false);
  const [walletAuthAction, setWalletAuthAction] = useState<{ label: string; run: () => void } | null>(
    null
  );
  const [confirmNetworkChecked, setConfirmNetworkChecked] = useState(false);
  const [confirmRateChecked, setConfirmRateChecked] = useState(false);
  const [swapTermsChecked, setSwapTermsChecked] = useState(false);
  const lastAutoRefreshRef = React.useRef<number>(0);

  useEffect(() => {
    const id = setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const rateBase = pricesUpdatedAt || clock;
  const secondsToRefresh = Math.max(
    0,
    60 - Math.floor((clock - rateBase) / 1000)
  );

  const refreshRates = async () => {
    if (!onRefreshPrices || refreshingRates) return;
    setRefreshingRates(true);
    try {
      await onRefreshPrices();
    } finally {
      setRefreshingRates(false);
      setClock(Date.now());
    }
  };

  useEffect(() => {
    if (!onRefreshPrices || secondsToRefresh > 0) return;
    // Trigger at most once every 55s so a slow request cannot loop.
    if (clock - lastAutoRefreshRef.current < 55000) return;
    lastAutoRefreshRef.current = clock;
    void refreshRates();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secondsToRefresh, onRefreshPrices]);

  // Unified "Add" modal: Add Token + Add Chain
  const [showAddModal, setShowAddModal] = useState(false);
  const [addMode, setAddMode] = useState<'token' | 'chain'>('token');
  const [importContract, setImportContract] = useState('');
  const [importSymbol, setImportSymbol] = useState('');
  const [importName, setImportName] = useState('');
  const [importNetwork, setImportNetwork] = useState<NetworkId>(activeNetwork.id);
  const [newChainName, setNewChainName] = useState('');
  const [newChainSymbol, setNewChainSymbol] = useState('');
  const [newChainRpc, setNewChainRpc] = useState('');
  const [newChainId, setNewChainId] = useState('');
  const [newChainExplorer, setNewChainExplorer] = useState('');

  const fromToken = availableTokens.find((t) => t.id === fromTokenId) || availableTokens[0] || tokens[0];
  const toToken = availableTokens.find((t) => t.id === toTokenId) || availableTokens[1] || availableTokens[0] || tokens[0];

  const chainHasTokens = (chainId: NetworkId) => availableTokens.some((t) => t.network === chainId);
  const fromChainOptions = allNetworks.filter((n) => chainHasTokens(n.id) || n.id === fromToken?.network);
  const toChainOptions = allNetworks.filter((n) => chainHasTokens(n.id) || n.id === toToken?.network);
  const optionsForChain = (list: TokenItem[], selected?: TokenItem): TokenItem[] => {
    const popular = popularTokens(list);
    if (selected && list.some((t) => t.id === selected.id) && !popular.some((t) => t.id === selected.id)) {
      return [selected, ...popular.slice(0, MAX_POPULAR_TOKENS - 1)];
    }
    return popular;
  };
  const fromCoinOptions = optionsForChain(
    availableTokens.filter((t) => !fromChain || t.network === fromChain),
    fromToken
  );
  const toCoinOptions = optionsForChain(
    availableTokens.filter((t) => !toChain || t.network === toChain),
    toToken
  );

  const parsedFrom = parseFloat(fromAmount) || 0;

  // SDA and other delisted assets use the platform price set by the admin;
  // active assets keep the live market price. DCOIN stays unpriced.
  const p2pReferenceUsd = (symbol: string): number => {
    if (symbol.toUpperCase() !== 'SDA') return 0;
    const orders = StorageService.getP2POrders().filter(
      (o) =>
        o.status === 'active' &&
        o.cryptoSymbol.toUpperCase() === 'SDA' &&
        o.fiatCurrency.toUpperCase() === 'USD' &&
        Number(o.price) > 0
    );
    if (orders.length === 0) return 0;
    const prices = orders.map((o) => Number(o.price)).sort((a, b) => a - b);
    return prices[Math.floor(prices.length / 2)];
  };

  const listingStatus = (token: TokenItem) => token.listingStatus || 'active';
  const isComingSoon = (token: TokenItem) => listingStatus(token) === 'coming_soon';
  const isDelisted = (token: TokenItem) => listingStatus(token) === 'delisted';

  /** USD price for the user's SELL side (platform buy price first). */
  const sellPriceUsd = (token: TokenItem): number => {
    if (token.symbol.toUpperCase() === 'DCOIN') return 0;
    const platformPrice = Number(token.platformBuyPriceUsd || 0);
    if (platformPrice > 0) return platformPrice;
    if (isDelisted(token)) return 0;
    if (token.priceUsd > 0) return token.priceUsd;
    return p2pReferenceUsd(token.symbol);
  };

  /** USD price for the user's BUY side (platform sell price first). */
  const buyPriceUsd = (token: TokenItem): number => {
    if (token.symbol.toUpperCase() === 'DCOIN') return 0;
    const platformPrice = Number(token.platformSellPriceUsd || 0);
    if (platformPrice > 0) return platformPrice;
    if (isDelisted(token)) return 0;
    if (token.priceUsd > 0) return token.priceUsd;
    return p2pReferenceUsd(token.symbol);
  };

  const fromPrice = sellPriceUsd(fromToken);
  const toPrice = buyPriceUsd(toToken);

  // Platform is the counterparty when a delisted coin has a configured price
  // for the side the user is trading. Selling a delisted input takes priority
  // over buying a delisted output so a pair with both prices stays unambiguous.
  const sellDelistedInput = isDelisted(fromToken) && Number(fromToken.platformBuyPriceUsd || 0) > 0;
  const buyDelistedOutput = isDelisted(toToken) && Number(toToken.platformSellPriceUsd || 0) > 0;
  const platformSellActive = buyDelistedOutput && !sellDelistedInput;
  const platformBuyActive = sellDelistedInput;
  const platformTrade = platformSellActive || platformBuyActive;
  const platformToken = platformSellActive ? toToken : fromToken;
  const platformDirection: 'user_buy' | 'user_sell' = platformSellActive ? 'user_buy' : 'user_sell';
  const platformBuyLimitUsd = platformSellActive ? Number(toToken.purchaseLimitUsd || 0) : 0;
  const platformSoldUsd = platformStats[toToken.id]?.soldUsd || 0;
  const platformLimitRemaining =
    platformBuyLimitUsd > 0 ? Math.max(0, platformBuyLimitUsd - platformSoldUsd) : null;
  const platformLimitReached = platformLimitRemaining !== null && platformLimitRemaining <= 0;

  // Commission & fee calculation from admin commissionConfig
  const baseCommissionRate = commissionConfig.swapBuyRatePercent ?? swapConfig.protocolFeePercent ?? 0.15;
  const isDcoinPayer = fromToken.symbol === 'DCOIN';
  const effectiveFeePercent = isDcoinPayer && commissionConfig.discountPercent
    ? baseCommissionRate * (1 - commissionConfig.discountPercent / 100)
    : baseCommissionRate;
  const protocolFeeAmount = (parsedFrom * effectiveFeePercent) / 100;
  const netFromAmount = Math.max(0, parsedFrom - protocolFeeAmount);

  // Exchange rate — DCOIN stays unlisted; delisted coins use platform prices.
  const pairTradable =
    !isComingSoon(fromToken) &&
    !isComingSoon(toToken) &&
    fromPrice > 0 &&
    toPrice > 0 &&
    fromToken.id !== toToken.id;
  const exchangeRate = pairTradable ? fromPrice / toPrice : 0;
  const calculatedToAmount = pairTradable ? (netFromAmount * exchangeRate).toFixed(4) : '0.0000';
  const tradeVolumeUsd = parsedFrom * fromPrice;
  const platformLimitExceeded =
    platformLimitRemaining !== null && tradeVolumeUsd > platformLimitRemaining;

  /**
   * Express a USD notional limit in the coin the user is actually paying with.
   * This keeps swap errors pair-native (e.g. "1 USDT" instead of "1 USD") and
   * stays accurate for non-stablecoin inputs.
   */
  const amountInFromToken = (usd: number): string => {
    if (!(fromPrice > 0)) return `${usd.toLocaleString('en-US')} ${fromToken.symbol}`;
    const amount = usd / fromPrice;
    const formatted =
      amount >= 1
        ? amount.toLocaleString('en-US', { maximumFractionDigits: 2 })
        : amount.toLocaleString('en-US', { maximumFractionDigits: 6 });
    return `${formatted} ${fromToken.symbol}`;
  };

  // Filter networks supported in swap according to admin config
  const swapSupportedNetworks = allNetworks.filter((n) =>
    swapConfig.supportedNetworks ? swapConfig.supportedNetworks.includes(n.id) : true
  );

  const handleInvert = () => {
    const prevFromId = fromTokenId;
    const prevToId = toTokenId;
    const prevFromChain = fromChain;
    setFromTokenId(prevToId);
    setToTokenId(prevFromId);
    setFromChain(toChain);
    setToChain(prevFromChain);
    setSwapError(null);
  };

  const handleFromChainChange = (chainId: NetworkId) => {
    setFromChain(chainId);
    const next = popularTokens(availableTokens.filter((t) => t.network === chainId))[0];
    if (next && (!fromToken || fromToken.network !== chainId)) setFromTokenId(next.id);
    setSwapError(null);
  };

  const handleToChainChange = (chainId: NetworkId) => {
    setToChain(chainId);
    const next = popularTokens(availableTokens.filter((t) => t.network === chainId))[0];
    if (next && (!toToken || toToken.network !== chainId)) setToTokenId(next.id);
    setSwapError(null);
  };

  const validateSwap = (): boolean => {
    setSwapError(null);

    if (!swapConfig.enabled) {
      setSwapError(swapConfig.maintenanceMessage || 'DEX Swap is currently paused for maintenance.');
      return false;
    }

    if (fromToken.id === toToken.id) {
      setSwapError('Select two different coins to swap.');
      return false;
    }

    if (isComingSoon(fromToken) || isComingSoon(toToken)) {
      const soon = isComingSoon(fromToken) ? fromToken : toToken;
      setSwapError(`${soon.symbol} is marked "coming soon" and is not tradable yet.`);
      return false;
    }

    if (isDelisted(fromToken) && Number(fromToken.platformBuyPriceUsd || 0) <= 0) {
      setSwapError(`${fromToken.symbol} is currently unavailable for swaps.`);
      return false;
    }

    if (isDelisted(toToken) && Number(toToken.platformSellPriceUsd || 0) <= 0) {
      setSwapError(`${toToken.symbol} is currently unavailable for swaps.`);
      return false;
    }

    if (platformSellActive && platformLimitReached) {
      setSwapError(
        `Buying ${toToken.symbol} is temporarily unavailable. Please try again later.`
      );
      return false;
    }

    if (platformSellActive && platformLimitExceeded && platformLimitRemaining !== null) {
      setSwapError(
        `This trade exceeds the remaining platform buy capacity for ${toToken.symbol} ($${platformLimitRemaining.toFixed(2)} left).`
      );
      return false;
    }

    if (!pairTradable) {
      setSwapError(
        fromToken.symbol === 'DCOIN' || toToken.symbol === 'DCOIN'
          ? 'DCOIN (DC) is locked and cannot be swapped.'
          : isDelisted(fromToken) || isDelisted(toToken)
          ? 'This coin is not available for swaps right now.'
          : `No live price is available for ${fromToken.symbol}/${toToken.symbol}.`
      );
      return false;
    }

    if (parsedFrom <= 0) return false;

    const minTradeUsd = Math.max(Number(swapConfig.minSwapAmountUsd) || 0, MIN_TRANSFER_USD);
    if (tradeVolumeUsd < minTradeUsd) {
      setSwapError(`Minimum trade size is ${amountInFromToken(minTradeUsd)}.`);
      return false;
    }

    if (tradeVolumeUsd > (swapConfig.maxSwapAmountUsd || 50000)) {
      setSwapError(`Maximum trade size is ${amountInFromToken(swapConfig.maxSwapAmountUsd || 50000)}.`);
      return false;
    }

    const fromBalance = balanceOf(fromToken);
    const lockedMined = fromToken.symbol === 'DCOIN' ? (fromToken.lockedBalance || 0) : 0;
    const availableSwap = Math.max(0, fromBalance - lockedMined);

    if (parsedFrom > availableSwap) {
      setSwapError(
        fromToken.symbol === 'DCOIN'
          ? `Cannot swap locked mined DCOIN. Mined rewards (${lockedMined.toFixed(2)} DCOIN) are locked in your native platform DC wallet. Available to swap: ${availableSwap.toFixed(4)} ${fromToken.symbol}.`
          : `Insufficient ${fromToken.symbol} balance (${availableSwap.toFixed(4)} available).`
      );
      return false;
    }

    return true;
  };

  // Step 1: validate, then require an explicit review/confirmation.
  const handleExecuteSwap = () => {
    if (!validateSwap()) return;
    setConfirmNetworkChecked(false);
    setConfirmRateChecked(false);
    setSwapTermsChecked(false);
    setShowSwapConfirm(true);
  };

  // Step 2: executed only after the user confirms every detail.
  const executeSwap = async () => {
    setIsSwapping(true);
    setShowSwapConfirm(false);
    setSwapTermsChecked(false);

    const userId = StorageService.getUser()?.id;
    let outputNum = parseFloat(calculatedToAmount);
    let txHash = generateTxHash();

    try {
      const serverSwap = await BalanceService.executeSwap(
        fromToken.id,
        toToken.id,
        parsedFrom,
        `swap-${userId || 'anon'}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
      );

      if (serverSwap) {
        if (!serverSwap.success) {
          alert('The swap could not be settled. Please try again.');
          setIsSwapping(false);
          return;
        }
        outputNum = Number(serverSwap.to_amount) || outputNum;
        txHash = serverSwap.tx_hash || txHash;
      }

      // Server returns the authoritative post-trade balances.
      const updated = tokens.map((t) => {
        if (t.id === fromToken.id) {
          return {
            ...t,
            balance:
              serverSwap?.from_balance !== undefined
                ? Number(serverSwap.from_balance)
                : Math.max(0, parseFloat((t.balance - parsedFrom).toFixed(8))),
          };
        }
        if (t.id === toToken.id) {
          return {
            ...t,
            balance:
              serverSwap?.to_balance !== undefined
                ? Number(serverSwap.to_balance)
                : parseFloat((t.balance + outputNum).toFixed(8)),
          };
        }
        return t;
      });

      onUpdateTokens(updated);
      StorageService.saveTokens(updated);

      // Keep the shared spot balances in sync so Wallet and P2P reflect the
      // swap immediately instead of waiting for the next chain scan.
      setOnChainBalances((prev) => {
        const next = { ...prev };
        if (next[fromToken.id] !== undefined) {
          next[fromToken.id] = Number(serverSwap?.from_balance ?? Math.max(0, next[fromToken.id] - parsedFrom));
        }
        if (next[toToken.id] !== undefined) {
          next[toToken.id] = Number(serverSwap?.to_balance ?? next[toToken.id] + outputNum);
        }
        StorageService.saveOnChainBalances(activeWallet.id, next);
        return next;
      });

      StorageService.addTransaction({
        id: `tx-swp-${Date.now()}`,
        type: 'swap',
        symbol: `${fromToken.symbol}➔${toToken.symbol}`,
        amount: parsedFrom,
        fiatValue: tradeVolumeUsd,
        network: fromChain,
        hash: txHash,
        status: 'completed',
        timestamp: Date.now(),
        fee: protocolFeeAmount,
        chain: fromChain,
        note: `Swapped on ${allNetworks.find((n) => n.id === fromChain)?.name || fromChain}`,
      });

      if (userId) {
        void ServerSync.pushSwapTrade(userId, {
          id: `swap-${Date.now()}`,
          fromToken: fromToken.symbol,
          toToken: toToken.symbol,
          fromAmount: parsedFrom,
          toAmount: outputNum,
          executionRate: exchangeRate,
          slippagePercent: slippage,
          protocolFeeUsd: protocolFeeAmount * fromPrice,
          txHash,
          network: fromChain,
          status: 'completed',
          createdAt: Date.now(),
        });
        StorageService.logActivity('swap', `Swap ${parsedFrom} ${fromToken.symbol} → ${outputNum} ${toToken.symbol}`, {
          fromToken: fromToken.symbol,
          toToken: toToken.symbol,
          fromAmount: parsedFrom,
          toAmount: outputNum,
          network: fromChain,
          txHash,
        });
      }

      // Platform-priced (delisted) swaps settle against the platform treasury.
      if (platformTrade) {
        const nextStat = StorageService.incrementPlatformTokenStat(
          platformToken.id,
          platformSellActive ? tradeVolumeUsd : 0,
          platformBuyActive ? tradeVolumeUsd : 0
        );
        setPlatformStats((prev) => ({ ...prev, [platformToken.id]: nextStat }));

        StorageService.addPlatformSwapLedgerEntry({
          id: `psl-${txHash}`,
          tokenId: platformToken.id,
          tokenSymbol: platformToken.symbol,
          direction: platformDirection,
          usdAmount: tradeVolumeUsd,
          receivedSymbol: fromToken.symbol,
          receivedAmount: parsedFrom,
          userId,
          userEmail: StorageService.getUser()?.email,
          txHash,
          createdAt: Date.now(),
        });

        StorageService.addRevenueRecord({
          id: `rev-platform-${txHash}`,
          type: 'swap_sell',
          title: `Platform ${platformDirection === 'user_buy' ? 'sold' : 'bought'} ${platformToken.symbol}`,
          grossAmount: tradeVolumeUsd,
          platformFeeAmount: 0,
          feeRatePercent: 0,
          currency: fromToken.symbol,
          timestamp: Date.now(),
          status: 'settled',
          sourceDetails: {
            txHash,
            network: fromChain,
            userOrMerchant: StorageService.getUser()?.email || 'Platform user',
          },
        });

        void ServerSync.notifyAdmins(
          `Platform token settlement · ${platformToken.symbol}`,
          `User ${StorageService.getUser()?.email || 'unknown'} ${
            platformDirection === 'user_buy' ? 'bought' : 'sold'
          } ${platformToken.symbol}. Treasury received ${parsedFrom.toFixed(6)} ${fromToken.symbol} (≈ $${tradeVolumeUsd.toFixed(2)}). Tx ${txHash.slice(0, 12)}…`,
          'success',
          'earnings'
        );

        void ServerSync.recordPlatformSwap({
          tokenId: platformToken.id,
          tokenSymbol: platformToken.symbol,
          direction: platformDirection,
          usdAmount: tradeVolumeUsd,
          soldUsd: platformSellActive ? tradeVolumeUsd : 0,
          boughtUsd: platformBuyActive ? tradeVolumeUsd : 0,
          receivedSymbol: fromToken.symbol,
          receivedAmount: parsedFrom,
          userId,
          userEmail: StorageService.getUser()?.email,
          txHash,
        });
      }

      setIsSwapping(false);
      setFromAmount('');

      confetti({
        particleCount: 75,
        spread: 80,
        origin: { y: 0.6 },
        colors: ['#f59e0b', '#3b82f6', '#10b981'],
      });
    } catch (err) {
      setIsSwapping(false);
      const message = err instanceof Error ? err.message : 'Swap failed';
      alert(message);
    }
  };

  const handleAddToken = (e: React.FormEvent) => {
    e.preventDefault();
    if (!importContract.trim() || !importSymbol.trim()) return;

    const imported: TokenItem = {
      id: `token-${importSymbol.toLowerCase()}-${Date.now()}`,
      symbol: importSymbol.trim().toUpperCase(),
      name: importName.trim() || importSymbol.trim().toUpperCase(),
      network: importNetwork,
      contractAddress: importContract.trim(),
      decimals: 18,
      balance: 0,
      priceUsd: 0,
      change24h: 0,
      isCustom: true,
      enabledInSwap: true,
    };

    const updated = StorageService.addToken(imported);
    onUpdateTokens(updated);
    setToTokenId(imported.id);
    setToChain(imported.network);
    StorageService.logActivity('wallet_add_token', `Token added · ${imported.symbol}`, {
      symbol: imported.symbol,
      network: imported.network,
      contractAddress: imported.contractAddress,
    });
    setShowAddModal(false);
    setImportContract('');
    setImportSymbol('');
    setImportName('');
  };

  const handleAddChain = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newChainName.trim();
    const symbol = newChainSymbol.trim().toUpperCase();
    const rpcUrl = newChainRpc.trim();
    const chainId = parseInt(newChainId, 10);
    if (!name || !symbol || !rpcUrl || !Number.isFinite(chainId)) {
      alert('Chain name, native symbol, RPC URL and numeric Chain ID are required.');
      return;
    }

    const network: BlockchainNetwork = {
      id: `${symbol.toLowerCase()}-${chainId}`,
      name,
      symbol,
      rpcUrl,
      chainId,
      explorerUrl: newChainExplorer.trim(),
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
      decimals: 18,
      balance: 0,
      priceUsd: 0,
      change24h: 0,
      isCustom: true,
      enabledInSwap: true,
    };
    const updated = StorageService.addToken(nativeToken);
    onUpdateTokens(updated);
    onNetworksChanged();

    setFromChain(network.id);
    setToChain(network.id);
    setFromTokenId(nativeToken.id);
    setToTokenId(nativeToken.id);
    StorageService.logActivity('wallet_add_chain', `Chain added · ${name} (${symbol})`, {
      chainId,
      symbol,
      rpcUrl,
    });

    setShowAddModal(false);
    setNewChainName('');
    setNewChainSymbol('');
    setNewChainRpc('');
    setNewChainId('');
    setNewChainExplorer('');
    confetti({ particleCount: 40, spread: 55 });
  };

  return (
    <div className="space-y-4 pb-24 max-w-xl mx-auto px-3 sm:px-4">
      {/* Swap Container Card */}
      <div className="rounded-3xl bg-slate-900 border border-slate-800 p-5 sm:p-6 shadow-2xl relative">
        {/* Header */}
        <div className="border-b border-slate-800 pb-4 mb-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20 shrink-0">
                <Repeat2 className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center flex-wrap gap-2">
                  <h1 className="text-base sm:text-lg font-bold text-white tracking-tight">DEX Liquidity Swap</h1>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Powered by {swapConfig.routerName || 'Dcoine Multi-Hop Auto Router'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto shrink-0 relative z-10">
              <IconSelect
                ariaLabel="Select swap network"
                align="right"
                value={activeNetwork.id}
                onChange={(next) => {
                  const found = allNetworks.find((n) => n.id === next);
                  if (found) onSelectNetwork(found);
                }}
                options={swapSupportedNetworks.map((n) => ({
                  value: n.id,
                  label: networkLabel(n),
                }))}
                className="relative z-10 w-full sm:w-auto max-w-full sm:max-w-[240px] px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 text-xs text-amber-400 font-semibold focus:border-amber-500 shadow-sm transition"
              />

              <button
                type="button"
                onClick={() => setShowSettings(!showSettings)}
                className={`p-2 rounded-xl bg-slate-950 border transition cursor-pointer ${
                  showSettings
                    ? 'border-amber-500 text-amber-400'
                    : 'border-slate-800 hover:border-slate-700 text-slate-400 hover:text-white'
                }`}
                title="Slippage & Settings"
              >
                <Settings className="w-4 h-4" />
              </button>
            </div>
          </div>

          {swapConfig.announcementBanner && (
            <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="font-medium text-[11px]">{swapConfig.announcementBanner}</span>
              </div>
              <span className="text-[10px] uppercase font-bold tracking-wider text-amber-400/80 shrink-0">Official</span>
            </div>
          )}

          {commissionConfig.isPublished && (
            <div className="p-3 rounded-2xl bg-gradient-to-r from-amber-500/10 via-slate-950 to-amber-500/10 border border-amber-500/25 text-xs flex items-center justify-between gap-2 shadow-sm animate-in fade-in">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center font-bold text-xs shrink-0">
                  %
                </div>
                <div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-bold text-white text-[11px]">Platform Commission Rates</span>
                    <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                      LIVE
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-300">
                    Buy Fee: <strong className="text-amber-400 font-mono">{commissionConfig.swapBuyRatePercent}%</strong> • Sell Fee: <strong className="text-amber-400 font-mono">{commissionConfig.swapSellRatePercent}%</strong>
                    {commissionConfig.discountPercent > 0 && (
                      <span className="ml-1 text-emerald-300 font-medium">({commissionConfig.discountPercent}% off with DCOIN)</span>
                    )}
                  </span>
                </div>
              </div>
              <span className="text-[10px] font-bold text-amber-400/90 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20 shrink-0 hidden sm:inline">
                Verified DEX
              </span>
            </div>
          )}

          {!swapConfig.enabled && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{swapConfig.maintenanceMessage}</span>
            </div>
          )}

          {showSettings && (
            <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 text-xs space-y-2.5 animate-in fade-in duration-150">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-300">Slippage Tolerance</span>
                <span className="text-[11px] text-amber-400 font-mono font-bold">{slippage}%</span>
              </div>
              <div className="flex items-center gap-2">
                {(swapConfig.slippagePresets || [0.1, 0.5, 1.0, 2.5]).map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setSlippage(val)}
                    className={`px-3 py-1 rounded-xl text-xs font-semibold transition cursor-pointer ${
                      slippage === val
                        ? 'bg-amber-500 text-slate-950 font-bold'
                        : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                    }`}
                  >
                    {val}%
                  </button>
                ))}
              </div>

              <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
                <span>Protocol Fee: <strong className="text-white">{swapConfig.protocolFeePercent}%</strong></span>
                <span>Gas Limit: <strong className="font-mono text-white">{swapConfig.gasLimit?.toLocaleString()}</strong></span>
              </div>
            </div>
          )}
        </div>

        {/* Pay Box */}
        <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800/90 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
            <span>You Pay</span>
            <div className="flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-slate-500" />
              <IconSelect
                ariaLabel="Select pay network"
                value={fromChain}
                onChange={(next) => handleFromChainChange(next as NetworkId)}
                options={fromChainOptions.map((n) => ({
                  value: n.id,
                  label: networkLabel(n),
                }))}
                className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 text-[11px] font-semibold text-slate-200 hover:border-slate-700 focus:border-amber-500"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <input
              type="number"
              step="any"
              value={fromAmount}
              onChange={(e) => {
                setFromAmount(e.target.value);
                setSwapError(null);
              }}
              placeholder="0.0"
              className="w-full bg-transparent text-2xl sm:text-3xl font-extrabold font-mono text-white focus:outline-none placeholder-slate-600"
            />

            <IconSelect
              ariaLabel="Select pay token"
              align="right"
              value={fromToken.id}
              onChange={(next) => {
                setFromTokenId(next);
                setSwapError(null);
              }}
              options={fromCoinOptions.map((t) => ({
                value: t.id,
                label: t.symbol,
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
              className="whitespace-nowrap px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm font-bold text-white hover:border-slate-600 focus:border-amber-500"
            />
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span>{fromPrice > 0 ? `≈ ${(parsedFrom * fromPrice).toFixed(2)} USDT` : '—'}</span>
            <span className="flex items-center gap-2">
              <span>
                Balance: <strong className="text-slate-200 font-mono">{balanceOf(fromToken).toFixed(4)}</strong>
              </span>
              <button
                type="button"
                onClick={() => setFromAmount(balanceOf(fromToken).toString())}
                className="text-amber-400 hover:underline font-semibold cursor-pointer"
              >
                MAX
              </button>
            </span>
          </div>
        </div>

        {/* Invert Button */}
        <div className="flex justify-center -my-2.5 relative z-10">
          <button
            type="button"
            onClick={handleInvert}
            className="p-2.5 rounded-full bg-slate-900 border-2 border-slate-800 hover:border-amber-400 text-amber-400 hover:bg-slate-800 shadow-md transition transform active:scale-95 cursor-pointer"
            title="Invert tokens"
          >
            <ArrowDownUp className="w-4 h-4" />
          </button>
        </div>

        {/* Receive Box */}
        <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800/90 space-y-2 mt-1">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
            <span>You Receive</span>
            <div className="flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-slate-500" />
              <IconSelect
                ariaLabel="Select receive network"
                value={toChain}
                onChange={(next) => handleToChainChange(next as NetworkId)}
                options={toChainOptions.map((n) => ({
                  value: n.id,
                  label: networkLabel(n),
                }))}
                className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 text-[11px] font-semibold text-slate-200 hover:border-slate-700 focus:border-amber-500"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <input
              type="text"
              readOnly
              value={calculatedToAmount}
              className="w-full bg-transparent text-2xl sm:text-3xl font-extrabold font-mono text-amber-300 focus:outline-none"
            />

            <IconSelect
              ariaLabel="Select receive token"
              align="right"
              value={toToken.id}
              onChange={(next) => {
                setToTokenId(next);
                setSwapError(null);
              }}
              options={toCoinOptions.map((t) => ({
                value: t.id,
                label: t.symbol,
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
              className="whitespace-nowrap px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm font-bold text-white hover:border-slate-600 focus:border-amber-500"
            />
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span>{toPrice > 0 ? `≈ ${(parseFloat(calculatedToAmount) * toPrice || 0).toFixed(2)} USDT` : '—'}</span>
            <span className="flex items-center gap-2">
              <span>
                Balance: <strong className="text-slate-200 font-mono">{balanceOf(toToken).toFixed(4)}</strong>
              </span>
              {swapConfig.allowCustomTokens && (
                <button
                  type="button"
                  onClick={() => {
                    setAddMode('token');
                    setShowAddModal(true);
                  }}
                  className="text-amber-400 hover:text-amber-300 flex items-center gap-1 hover:underline cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add</span>
                </button>
              )}
            </span>
          </div>
        </div>

        {/* Error message */}
        {swapError && (
          <div className="mt-3 p-3 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2 animate-in fade-in">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{swapError}</span>
          </div>
        )}

        {/* Swap Details */}
        <div className="mt-4 p-3.5 rounded-2xl bg-slate-950/60 border border-slate-800 text-xs space-y-1.5">
          <div className="flex justify-between text-slate-400">
            <span>Exchange Rate</span>
            <span className="font-mono text-slate-200">
              {pairTradable ? `1 ${fromToken.symbol} = ${exchangeRate.toFixed(4)} ${toToken.symbol}` : '—'}
            </span>
          </div>
          <div className="flex items-center justify-between text-slate-400">
            <span className="flex items-center gap-1.5">
              Live rate
              <span
                className={`inline-flex items-center gap-1 text-[10px] font-semibold ${
                  secondsToRefresh === 0 ? 'text-amber-300' : 'text-emerald-400'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
                {refreshingRates ? 'Refreshing…' : `refreshes in ${secondsToRefresh}s`}
              </span>
            </span>
            <button
              type="button"
              onClick={() => void refreshRates()}
              disabled={refreshingRates || !onRefreshPrices}
              className="flex items-center gap-1 text-[11px] font-semibold text-amber-400 hover:text-amber-300 disabled:opacity-50"
            >
              <Repeat2 className={`w-3 h-3 ${refreshingRates ? 'animate-spin' : ''}`} />
              Refresh now
            </button>
          </div>
          {platformTrade ? (
            <div className="flex justify-between text-slate-400">
              <span>Platform settlement</span>
              <span className="font-mono text-amber-300">
                {platformDirection === 'user_buy'
                  ? `Buy @ $${toPrice.toFixed(4)} / ${toToken.symbol}`
                  : `Sell @ $${fromPrice.toFixed(4)} / ${fromToken.symbol}`}
              </span>
            </div>
          ) : null}
          {platformLimitRemaining !== null ? (
            <div className="flex justify-between text-slate-400">
              <span>Platform buy limit</span>
              <span className={`font-mono ${platformLimitReached ? 'text-rose-400' : 'text-emerald-400'}`}>
                ${platformSoldUsd.toFixed(2)} / ${platformBuyLimitUsd.toFixed(2)} used
              </span>
            </div>
          ) : null}
          <div className="flex justify-between text-slate-400">
            <span>Slippage Tolerance</span>
            <span className="font-mono text-amber-400">{slippage}%</span>
          </div>
          <div className="flex justify-between text-slate-400">
            <span>Platform Commission</span>
            <span className="font-mono text-slate-200">
              {commissionConfig.isPublished
                ? `${effectiveFeePercent.toFixed(2)}% (${protocolFeeAmount.toFixed(4)} ${fromToken.symbol})`
                : `${swapConfig.protocolFeePercent}% (${protocolFeeAmount.toFixed(4)} ${fromToken.symbol})`}
            </span>
          </div>
          <div className="flex justify-between text-slate-400">
            <span>Estimated Gas Fee</span>
            <span className="font-mono text-emerald-400">{swapConfig.estimatedGasFee || '< $0.05'}</span>
          </div>
          <div className="flex justify-between text-slate-400">
            <span>Liquidity Routing</span>
            <span className="text-slate-300">{swapConfig.routerName || 'Dcoine Multi-Hop Auto Router'}</span>
          </div>
        </div>

        {/* Action Button */}
        <button
          type="button"
          onClick={handleExecuteSwap}
          disabled={isSwapping || parsedFrom <= 0 || !swapConfig.enabled || !pairTradable || platformLimitReached || platformLimitExceeded}
          className="w-full mt-4 py-3.5 px-6 rounded-2xl bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 hover:from-amber-400 hover:to-yellow-300 text-slate-950 font-extrabold text-sm tracking-wide shadow-lg shadow-amber-500/25 transition disabled:opacity-50 inline-flex items-center justify-center gap-2 text-center cursor-pointer active:scale-[0.99]"
        >
          {isSwapping ? (
            <>
              <Repeat2 className="w-4 h-4 animate-spin text-slate-950" />
              <span>Executing Smart Contract Swap...</span>
            </>
          ) : !swapConfig.enabled ? (
            <span>Swap Temporarily Paused</span>
          ) : platformLimitReached ? (
            <span>Buy Limit Reached — {toToken.symbol} Buying Disabled</span>
          ) : platformLimitExceeded ? (
            <span>Amount Exceeds Remaining Platform Buy Limit</span>
          ) : !pairTradable ? (
            <span>Swap Unavailable</span>
          ) : (
            <span>Confirm Swap</span>
          )}
        </button>
      </div>

      {/* Unified Add Token / Add Chain Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-slate-900 border border-slate-800 rounded-3xl p-5 shadow-2xl space-y-4 animate-in fade-in">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Plus className="w-5 h-5 text-amber-400" />
                <h3 className="font-bold text-white text-base">Add to Swap</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-950 border border-slate-800">
              <button
                type="button"
                onClick={() => setAddMode('token')}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold transition ${
                  addMode === 'token' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Coins className="w-3.5 h-3.5" />
                Add Token
              </button>
              <button
                type="button"
                onClick={() => setAddMode('chain')}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold transition ${
                  addMode === 'chain' ? 'bg-teal-500 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                Add Chain
              </button>
            </div>

            {addMode === 'token' ? (
              <form onSubmit={handleAddToken} className="space-y-3">
                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">Contract Address *</label>
                  <input
                    type="text"
                    required
                    placeholder="0x..."
                    value={importContract}
                    onChange={(e) => setImportContract(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs font-semibold text-slate-300 block mb-1">Symbol *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. PEPE"
                      value={importSymbol}
                      onChange={(e) => setImportSymbol(e.target.value.toUpperCase())}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white uppercase placeholder-slate-500 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-300 block mb-1">Token Name</label>
                    <input
                      type="text"
                      placeholder="e.g. Pepe"
                      value={importName}
                      onChange={(e) => setImportName(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">Chain / Network</label>
                  <IconSelect
                    ariaLabel="Select import network"
                    value={importNetwork}
                    onChange={(next) => setImportNetwork(next as NetworkId)}
                    options={allNetworks.map((n) => ({
                      value: n.id,
                      label: networkLabel(n),
                    }))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs font-semibold text-white hover:border-slate-700 focus:border-amber-500"
                  />
                </div>

                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-300 flex items-start gap-2">
                  <Info className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>Anyone can create a token. Verify the contract on-chain before trading.</span>
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="flex-1 py-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shadow-md"
                  >
                    Add Token
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleAddChain} className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs font-semibold text-slate-300 block mb-1">Chain Name *</label>
                    <input
                      type="text"
                      value={newChainName}
                      onChange={(e) => setNewChainName(e.target.value)}
                      placeholder="e.g. Sidra Chain"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-300 block mb-1">Native Symbol *</label>
                    <input
                      type="text"
                      value={newChainSymbol}
                      onChange={(e) => setNewChainSymbol(e.target.value.toUpperCase())}
                      placeholder="e.g. SDA"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white uppercase focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">RPC URL *</label>
                  <input
                    type="url"
                    value={newChainRpc}
                    onChange={(e) => setNewChainRpc(e.target.value)}
                    placeholder="https://rpc.example.com"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-white focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs font-semibold text-slate-300 block mb-1">Chain ID *</label>
                    <input
                      type="number"
                      value={newChainId}
                      onChange={(e) => setNewChainId(e.target.value)}
                      placeholder="e.g. 97453"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-300 block mb-1">Explorer URL</label>
                    <input
                      type="url"
                      value={newChainExplorer}
                      onChange={(e) => setNewChainExplorer(e.target.value)}
                      placeholder="https://scan.example.com"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-teal-500/10 border border-teal-500/20 text-[11px] text-teal-300 flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>Only add EVM-compatible chains with a public RPC you trust.</span>
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="flex-1 py-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2.5 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-xs shadow-md"
                  >
                    Add Chain
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
      {/* Swap Security Confirmation */}
      {showSwapConfirm && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-slate-900 border border-slate-800 p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-400" />
                <div>
                  <h3 className="text-base font-bold text-white">Confirm Swap</h3>
                  <p className="text-[11px] text-slate-400">Review every detail before execution.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSwapConfirm(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-400">You pay</span>
                <span className="font-mono font-bold text-white">
                  {parsedFrom} {fromToken.symbol}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">You receive (est.)</span>
                <span className="font-mono font-bold text-emerald-400">
                  {calculatedToAmount} {toToken.symbol}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Rate</span>
                <span className="font-mono text-slate-200">
                  1 {fromToken.symbol} = {exchangeRate.toFixed(6)} {toToken.symbol}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">From network</span>
                <span className="text-slate-200">
                  {allNetworks.find((n) => n.id === fromChain)?.name || fromChain}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">To network</span>
                <span className="text-slate-200">
                  {allNetworks.find((n) => n.id === toChain)?.name || toChain}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Commission</span>
                <span className="font-mono text-slate-200">
                  {effectiveFeePercent.toFixed(2)}% ({protocolFeeAmount.toFixed(6)} {fromToken.symbol})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Slippage tolerance</span>
                <span className="font-mono text-amber-400">{slippage}%</span>
              </div>
              {platformTrade && (
                <div className="flex justify-between">
                  <span className="text-slate-400">Platform settlement</span>
                  <span className="font-mono text-amber-300">
                    {platformDirection === 'user_buy' ? 'Buy from platform' : 'Sell to platform'} @ $
                    {platformDirection === 'user_buy' ? toPrice.toFixed(4) : fromPrice.toFixed(4)}
                  </span>
                </div>
              )}
              {platformLimitRemaining !== null && (
                <div className="flex justify-between">
                  <span className="text-slate-400">Platform buy limit left</span>
                  <span className={`font-mono ${platformLimitExceeded ? 'text-rose-400' : 'text-emerald-400'}`}>
                    ${Math.max(0, platformLimitRemaining - tradeVolumeUsd).toFixed(2)} after this trade
                  </span>
                </div>
              )}
            </div>

            <label className="flex items-start gap-2 text-[11px] text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={confirmNetworkChecked}
                onChange={(e) => setConfirmNetworkChecked(e.target.checked)}
                className="mt-0.5 accent-amber-500"
              />
              <span>
                I verified the coins, networks and destination. On-chain or ledger transfers cannot be
                reversed once executed.
              </span>
            </label>
            <label className="flex items-start gap-2 text-[11px] text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={confirmRateChecked}
                onChange={(e) => setConfirmRateChecked(e.target.checked)}
                className="mt-0.5 accent-amber-500"
              />
              <span>
                I accept the current rate, commission and slippage shown above.
              </span>
            </label>

            <TermsConsent checked={swapTermsChecked} onChange={setSwapTermsChecked} action="swap" />

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowSwapConfirm(false)}
                className="flex-1 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs font-semibold text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() =>
                  setWalletAuthAction({
                    label: `Enter your 6-digit wallet PIN to swap ${fromToken.symbol} for ${toToken.symbol}.`,
                    run: executeSwap,
                  })
                }
                disabled={!confirmNetworkChecked || !confirmRateChecked || !swapTermsChecked}
                className="flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Confirm & Swap
              </button>
            </div>
          </div>
        </div>
      )}
      <WalletPasswordModal
        isOpen={Boolean(walletAuthAction)}
        wallet={activeWallet}
        actionLabel={walletAuthAction?.label || 'Confirm this swap.'}
        onClose={() => setWalletAuthAction(null)}
        onVerified={() => {
          const action = walletAuthAction;
          setWalletAuthAction(null);
          action?.run();
        }}
      />
    </div>
  );
};
