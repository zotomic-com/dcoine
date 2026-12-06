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
import { BlockchainNetwork, NetworkId, PlatformCommissionConfig, SwapConfig, TokenItem } from '../types';
import { StorageService } from '../services/storage';
import { ServerSync } from '../services/serverSync';
import { generateAddress, generateTxHash } from '../utils/crypto';

interface SwapViewProps {
  tokens: TokenItem[];
  activeNetwork: BlockchainNetwork;
  networks: BlockchainNetwork[];
  onSelectNetwork: (network: BlockchainNetwork) => void;
  onUpdateTokens: (tokens: TokenItem[]) => void;
  onNetworksChanged: () => void;
}

export const SwapView: React.FC<SwapViewProps> = ({
  tokens,
  activeNetwork,
  networks,
  onSelectNetwork,
  onUpdateTokens,
  onNetworksChanged,
}) => {
  const allNetworks = networks && networks.length > 0 ? networks : StorageService.getAllNetworks();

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

  // Filter tokens strictly based on Admin configuration: enabledInSwap !== false
  const activeSwapTokens = tokens.filter((t) => t.enabledInSwap !== false);
  const availableTokens = activeSwapTokens.length > 0 ? activeSwapTokens : tokens;

  const initialFrom = availableTokens.find(
    (t) => t.symbol === (swapConfig.defaultFromToken || 'DCOIN')
  ) || availableTokens[0] || tokens[0];
  const initialTo = availableTokens.find(
    (t) => t.symbol === (swapConfig.defaultToToken || 'USDT')
  ) || availableTokens.find((t) => t.id !== initialFrom?.id) || availableTokens[0] || tokens[0];

  const [fromTokenId, setFromTokenId] = useState<string>(initialFrom?.id || 'dcoin');
  const [toTokenId, setToTokenId] = useState<string>(initialTo?.id || 'usdt');
  const [fromChain, setFromChain] = useState<NetworkId>(initialFrom?.network || activeNetwork.id);
  const [toChain, setToChain] = useState<NetworkId>(initialTo?.network || activeNetwork.id);
  const [fromAmount, setFromAmount] = useState<string>('50');
  const [slippage, setSlippage] = useState<number>(swapConfig.defaultSlippage || 0.5);
  const [showSettings, setShowSettings] = useState(false);
  const [isSwapping, setIsSwapping] = useState(false);
  const [swapError, setSwapError] = useState<string | null>(null);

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
  const fromCoinOptions = availableTokens.filter(
    (t) => !fromChain || t.network === fromChain
  );
  const toCoinOptions = availableTokens.filter((t) => !toChain || t.network === toChain);

  const parsedFrom = parseFloat(fromAmount) || 0;

  // SDA is unlisted: use the median active P2P seller price (USD) as reference.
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

  const effectivePriceUsd = (token: TokenItem): number => {
    if (token.symbol.toUpperCase() === 'DCOIN') return 0;
    if (token.priceUsd > 0) return token.priceUsd;
    return p2pReferenceUsd(token.symbol);
  };

  const fromPrice = effectivePriceUsd(fromToken);
  const toPrice = effectivePriceUsd(toToken);

  // Commission & fee calculation from admin commissionConfig
  const baseCommissionRate = commissionConfig.swapBuyRatePercent ?? swapConfig.protocolFeePercent ?? 0.15;
  const isDcoinPayer = fromToken.symbol === 'DCOIN';
  const effectiveFeePercent = isDcoinPayer && commissionConfig.discountPercent
    ? baseCommissionRate * (1 - commissionConfig.discountPercent / 100)
    : baseCommissionRate;
  const protocolFeeAmount = (parsedFrom * effectiveFeePercent) / 100;
  const netFromAmount = Math.max(0, parsedFrom - protocolFeeAmount);

  // Exchange rate — DCOIN stays unlisted, SDA uses the P2P seller reference.
  const pairTradable = fromPrice > 0 && toPrice > 0 && fromToken.id !== toToken.id;
  const exchangeRate = pairTradable ? fromPrice / toPrice : 0;
  const calculatedToAmount = pairTradable ? (netFromAmount * exchangeRate).toFixed(4) : '0.0000';
  const tradeVolumeUsd = parsedFrom * fromPrice;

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
    const next = availableTokens.find((t) => t.network === chainId);
    if (next && (!fromToken || fromToken.network !== chainId)) setFromTokenId(next.id);
    setSwapError(null);
  };

  const handleToChainChange = (chainId: NetworkId) => {
    setToChain(chainId);
    const next = availableTokens.find((t) => t.network === chainId);
    if (next && (!toToken || toToken.network !== chainId)) setToTokenId(next.id);
    setSwapError(null);
  };

  const handleExecuteSwap = () => {
    setSwapError(null);

    if (!swapConfig.enabled) {
      setSwapError(swapConfig.maintenanceMessage || 'DEX Swap is currently paused for maintenance.');
      return;
    }

    if (fromToken.id === toToken.id) {
      setSwapError('Select two different coins to swap.');
      return;
    }

    if (!pairTradable) {
      setSwapError(
        fromToken.symbol === 'DCOIN'
          ? 'DCOIN is not listed yet, so it has no swap price. Swaps unlock after coin minting and public launch.'
          : toToken.symbol === 'DCOIN'
          ? 'DCOIN is not listed yet, so it has no swap price. Swaps unlock after coin minting and public launch.'
          : `No live price is available for ${fromToken.symbol}/${toToken.symbol}. For SDA, an active P2P seller price is required.`
      );
      return;
    }

    if (parsedFrom <= 0) return;

    if (tradeVolumeUsd < (swapConfig.minSwapAmountUsd || 1)) {
      setSwapError(`Minimum trade size is $${swapConfig.minSwapAmountUsd || 1} USD.`);
      return;
    }

    if (tradeVolumeUsd > (swapConfig.maxSwapAmountUsd || 50000)) {
      setSwapError(`Maximum trade size is $${(swapConfig.maxSwapAmountUsd || 50000).toLocaleString()} USD.`);
      return;
    }

    const lockedMined = fromToken.symbol === 'DCOIN' ? (fromToken.lockedBalance || 0) : 0;
    const availableSwap = Math.max(0, fromToken.balance - lockedMined);

    if (parsedFrom > availableSwap) {
      setSwapError(
        `Cannot swap locked mined DCOIN. Mined rewards (${lockedMined.toFixed(2)} DCOIN) are locked in your native platform DC wallet. Available to swap: ${availableSwap.toFixed(4)} ${fromToken.symbol}.`
      );
      return;
    }

    if (parsedFrom > fromToken.balance) {
      setSwapError(`Insufficient ${fromToken.symbol} balance (${fromToken.balance.toFixed(4)} available).`);
      return;
    }

    setIsSwapping(true);

    setTimeout(() => {
      const outputNum = parseFloat(calculatedToAmount);
      const txHash = generateTxHash();
      const userId = StorageService.getUser()?.id;

      const updated = tokens.map((t) => {
        if (t.id === fromToken.id) {
          return { ...t, balance: parseFloat((t.balance - parsedFrom).toFixed(8)) };
        }
        if (t.id === toToken.id) {
          return { ...t, balance: parseFloat((t.balance + outputNum).toFixed(8)) };
        }
        return t;
      });

      onUpdateTokens(updated);
      StorageService.saveTokens(updated);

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

      setIsSwapping(false);
      setFromAmount('');

      confetti({
        particleCount: 75,
        spread: 80,
        origin: { y: 0.6 },
        colors: ['#f59e0b', '#3b82f6', '#10b981'],
      });
    }, 1200);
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
              <select
                value={activeNetwork.id}
                onChange={(e) => {
                  const found = allNetworks.find((n) => n.id === e.target.value);
                  if (found) onSelectNetwork(found);
                }}
                className="relative z-10 w-full sm:w-auto max-w-full sm:max-w-[210px] px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 text-xs text-amber-400 font-semibold focus:outline-none focus:border-amber-500 cursor-pointer truncate shadow-sm transition"
              >
                {swapSupportedNetworks.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name}
                  </option>
                ))}
              </select>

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
              <select
                value={fromChain}
                onChange={(e) => handleFromChainChange(e.target.value as NetworkId)}
                className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 text-[11px] font-semibold text-slate-200 focus:outline-none focus:border-amber-500 cursor-pointer"
              >
                {fromChainOptions.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name}
                  </option>
                ))}
              </select>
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

            <select
              value={fromToken.id}
              onChange={(e) => {
                setFromTokenId(e.target.value);
                setSwapError(null);
              }}
              className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm font-bold text-white focus:outline-none focus:border-amber-500 min-w-[92px] max-w-[150px] cursor-pointer"
            >
              {fromCoinOptions.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.symbol}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span>{fromPrice > 0 ? `≈ $${(parsedFrom * fromPrice).toFixed(2)} USD` : 'No live USD price (unlisted)'}</span>
            <span className="flex items-center gap-2">
              <span>
                Balance: <strong className="text-slate-200 font-mono">{fromToken.balance.toFixed(4)}</strong>
              </span>
              <button
                type="button"
                onClick={() => setFromAmount(fromToken.balance.toString())}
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
              <select
                value={toChain}
                onChange={(e) => handleToChainChange(e.target.value as NetworkId)}
                className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 text-[11px] font-semibold text-slate-200 focus:outline-none focus:border-amber-500 cursor-pointer"
              >
                {toChainOptions.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <input
              type="text"
              readOnly
              value={calculatedToAmount}
              className="w-full bg-transparent text-2xl sm:text-3xl font-extrabold font-mono text-amber-300 focus:outline-none"
            />

            <select
              value={toToken.id}
              onChange={(e) => {
                setToTokenId(e.target.value);
                setSwapError(null);
              }}
              className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm font-bold text-white focus:outline-none focus:border-amber-500 min-w-[92px] max-w-[150px] cursor-pointer"
            >
              {toCoinOptions.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.symbol}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span>{toPrice > 0 ? `≈ $${(parseFloat(calculatedToAmount) * toPrice || 0).toFixed(2)} USD` : 'No live USD price (unlisted)'}</span>
            <span className="flex items-center gap-2">
              <span>
                Balance: <strong className="text-slate-200 font-mono">{toToken.balance.toFixed(4)}</strong>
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
              {pairTradable ? `1 ${fromToken.symbol} = ${exchangeRate.toFixed(4)} ${toToken.symbol}` : 'Not available (unlisted)'}
            </span>
          </div>
          {fromToken.symbol === 'SDA' || toToken.symbol === 'SDA' ? (
            <div className="flex justify-between text-slate-400">
              <span>SDA Price Source</span>
              <span className="font-mono text-teal-400">
                {p2pReferenceUsd('SDA') > 0 ? 'P2P seller reference' : 'No active P2P price'}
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
          <div className="flex justify-between text-slate-400 pt-1 border-t border-slate-800/80">
            <span>Router Contract</span>
            <span className="font-mono text-[10px] text-slate-400">
              {swapConfig.routerContractAddress
                ? `${swapConfig.routerContractAddress.slice(0, 8)}...${swapConfig.routerContractAddress.slice(-6)}`
                : '0x7a25...488D'}
            </span>
          </div>
        </div>

        {/* Action Button */}
        <button
          type="button"
          onClick={handleExecuteSwap}
          disabled={isSwapping || parsedFrom <= 0 || !swapConfig.enabled || !pairTradable}
          className="w-full mt-4 py-3.5 px-6 rounded-2xl bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 hover:from-amber-400 hover:to-yellow-300 text-slate-950 font-extrabold text-sm tracking-wide shadow-lg shadow-amber-500/25 transition disabled:opacity-50 inline-flex items-center justify-center gap-2 text-center cursor-pointer active:scale-[0.99]"
        >
          {isSwapping ? (
            <>
              <Repeat2 className="w-4 h-4 animate-spin text-slate-950" />
              <span>Executing Smart Contract Swap...</span>
            </>
          ) : !swapConfig.enabled ? (
            <span>Swap Temporarily Paused by Admin</span>
          ) : !pairTradable ? (
            <span>Swap Locked — Coin Unlisted</span>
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
                  <select
                    value={importNetwork}
                    onChange={(e) => setImportNetwork(e.target.value as NetworkId)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                  >
                    {allNetworks.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.name} ({n.symbol})
                      </option>
                    ))}
                  </select>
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
    </div>
  );
};
