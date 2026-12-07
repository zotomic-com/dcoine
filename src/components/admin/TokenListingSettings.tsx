import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Save,
  RotateCcw,
  Plus,
  Trash2,
  CheckCircle,
  AlertTriangle,
  Coins,
  DollarSign,
  ShoppingCart,
  Info,
} from 'lucide-react';
import { NetworkId, TokenItem, TokenListingStatus } from '../../types';
import { StorageService } from '../../services/storage';
import { MarketService } from '../../services/marketService';
import { CoinIcon } from '../CoinIcon';

interface TokenListingSettingsProps {
  tokens: TokenItem[];
  onUpdateTokens?: (tokens: TokenItem[]) => void;
}

const STATUS_OPTIONS: Array<{ value: TokenListingStatus; label: string; hint: string }> = [
  { value: 'active', label: 'Active', hint: 'Live market price and normal swaps' },
  { value: 'coming_soon', label: 'Coming soon', hint: 'Visible in wallet, swaps disabled' },
  { value: 'delisted', label: 'Delisted', hint: 'Swap only against platform prices' },
];

const DecimalInput: React.FC<{
  value: number;
  onChange: (value: number) => void;
  placeholder?: string;
  className: string;
}> = ({ value, onChange, placeholder, className }) => {
  // Keep the raw text locally so typing intermediate values such as "0." does
  // not get normalised to an empty string by the parent's numeric state.
  const [text, setText] = useState(() => (value > 0 ? String(value) : ''));
  const focusedRef = useRef(false);

  useEffect(() => {
    if (!focusedRef.current) {
      setText(value > 0 ? String(value) : '');
    }
  }, [value]);

  return (
    <input
      type="number"
      inputMode="decimal"
      min="0"
      step="any"
      value={text}
      onFocus={() => {
        focusedRef.current = true;
      }}
      onBlur={() => {
        focusedRef.current = false;
        const parsed = Number(text);
        const next = text.trim() !== '' && Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
        onChange(next);
        setText(next > 0 ? String(next) : '');
      }}
      onChange={(e) => {
        const raw = e.target.value;
        setText(raw);
        if (raw.trim() === '') {
          onChange(0);
          return;
        }
        const parsed = Number(raw);
        if (Number.isFinite(parsed) && parsed >= 0) onChange(parsed);
      }}
      placeholder={placeholder}
      className={className}
    />
  );
};

const blankToken = (networks: { id: NetworkId; name: string; symbol: string }[]): TokenItem => ({
  id: `token-${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
  symbol: '',
  name: '',
  network: networks[0]?.id || 'dcoine',
  decimals: 18,
  balance: 0,
  priceUsd: 0,
  change24h: 0,
  isCustom: true,
  enabledInSwap: true,
  listingStatus: 'coming_soon',
  platformSellPriceUsd: 0,
  platformBuyPriceUsd: 0,
  purchaseLimitUsd: 0,
});

export const TokenListingSettings: React.FC<TokenListingSettingsProps> = ({
  tokens,
  onUpdateTokens,
}) => {
  const networks = StorageService.getAllNetworks();
  const [draft, setDraft] = useState<TokenItem[]>(() => tokens.map((t) => ({ ...t })));
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newToken, setNewToken] = useState<TokenItem>(() => blankToken(networks));
  const [showAdd, setShowAdd] = useState(false);
  const [search, setSearch] = useState('');

  const stats = useMemo(() => StorageService.getPlatformTokenStats(), [saved, draft.length]);

  const updateToken = (id: string, patch: Partial<TokenItem>) => {
    setDraft((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
    setError(null);
  };

  const filtered = draft.filter((t) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      t.symbol.toLowerCase().includes(q) ||
      t.name.toLowerCase().includes(q) ||
      t.network.toLowerCase().includes(q)
    );
  });

  const handleSave = async () => {
    setError(null);
    for (const token of draft) {
      if (!token.symbol.trim() || !token.name.trim()) {
        setError('Every token needs a symbol and a name.');
        return;
      }
      if ((token.platformSellPriceUsd || 0) < 0 || (token.platformBuyPriceUsd || 0) < 0) {
        setError(`Platform prices for ${token.symbol} cannot be negative.`);
        return;
      }
      if ((token.purchaseLimitUsd || 0) < 0) {
        setError(`The buy limit for ${token.symbol} cannot be negative.`);
        return;
      }
    }

    const normalized = draft.map((t) => ({
      ...t,
      symbol: t.symbol.trim().toUpperCase(),
      name: t.name.trim(),
      listingStatus: t.listingStatus || 'active',
      platformSellPriceUsd: Number(t.platformSellPriceUsd || 0),
      platformBuyPriceUsd: Number(t.platformBuyPriceUsd || 0),
      purchaseLimitUsd: Number(t.purchaseLimitUsd || 0),
    }));

    StorageService.saveTokens(normalized);
    onUpdateTokens?.(normalized);
    setDraft(normalized);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2500);

    // Publish the catalog globally (best effort; local state is already saved).
    void MarketService.saveTokenCatalog(normalized);
  };

  const handleReset = () => {
    if (!confirm('Discard unsaved listing and pricing changes?')) return;
    setDraft(tokens.map((t) => ({ ...t })));
    setError(null);
  };

  const handleAddToken = () => {
    const symbol = newToken.symbol.trim().toUpperCase();
    const name = newToken.name.trim();
    if (!symbol || !name) {
      setError('Enter a symbol and name for the new token.');
      return;
    }
    if (draft.some((t) => t.id === newToken.id || (t.symbol === symbol && t.network === newToken.network))) {
      setError(`${symbol} already exists on that network.`);
      return;
    }
    setDraft((prev) => [
      ...prev,
      {
        ...newToken,
        symbol,
        name,
        listingStatus: newToken.listingStatus || 'coming_soon',
      },
    ]);
    setNewToken(blankToken(networks));
    setShowAdd(false);
    setError(null);
  };

  const handleRemove = (token: TokenItem) => {
    if (!token.isCustom) {
      alert('System coins cannot be removed. Mark them as delisted instead.');
      return;
    }
    if (!confirm(`Remove ${token.symbol} from the platform catalog?`)) return;
    setDraft((prev) => prev.filter((t) => t.id !== token.id));
  };

  return (
    <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 shadow-xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-slate-800">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Coins className="w-4 h-4 text-amber-400" />
            5. Token Listings & Platform Swap Prices
          </h3>
          <p className="text-[11px] text-slate-400 mt-1">
            Add delisted coins, mark lifecycle status, and set the platform buy/sell prices used by Swap.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold border border-slate-700"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            className="flex items-center gap-2 px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs shadow-lg shadow-amber-500/20"
          >
            {saved ? <CheckCircle className="w-4 h-4" /> : <Save className="w-4 h-4" />}
            {saved ? 'Saved & Published' : 'Save Listings'}
          </button>
        </div>
      </div>

      <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-[11px] text-slate-400 leading-relaxed flex items-start gap-2">
        <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p><strong className="text-slate-200">Platform sell price</strong> = what users pay to buy this coin from the platform (per coin, USD).</p>
          <p><strong className="text-slate-200">Platform buy price</strong> = what the platform pays users who sell this coin to it (per coin, USD).</p>
          <p>Set only one price and only that direction is enabled. Leave both blank and the coin cannot be swapped. Proceeds are recorded in the platform treasury ledger.</p>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {saved && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-400 flex items-center gap-2">
          <CheckCircle className="w-4 h-4 shrink-0" />
          <span>Token listings and platform prices were saved and published to the catalog.</span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search symbol, name or chain"
          className="flex-1 min-w-[180px] px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-amber-400"
        />
        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="flex items-center gap-1.5 px-3 py-2 bg-teal-500/10 hover:bg-teal-500/20 text-teal-300 border border-teal-500/30 rounded-xl text-xs font-bold"
        >
          <Plus className="w-3.5 h-3.5" />
          Add delisted token
        </button>
      </div>

      {showAdd && (
        <div className="p-4 rounded-2xl bg-slate-950 border border-amber-500/30 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <div>
              <label className="text-[10px] text-slate-400">Symbol *</label>
              <input
                value={newToken.symbol}
                onChange={(e) => setNewToken({ ...newToken, symbol: e.target.value.toUpperCase() })}
                placeholder="SDA"
                className="w-full mt-1 p-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-white uppercase focus:outline-none focus:border-amber-400"
              />
            </div>
            <div>
              <label className="text-[10px] text-slate-400">Name *</label>
              <input
                value={newToken.name}
                onChange={(e) => setNewToken({ ...newToken, name: e.target.value })}
                placeholder="Sidra Chain"
                className="w-full mt-1 p-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-white focus:outline-none focus:border-amber-400"
              />
            </div>
            <div>
              <label className="text-[10px] text-slate-400">Network</label>
              <select
                value={newToken.network}
                onChange={(e) => setNewToken({ ...newToken, network: e.target.value as NetworkId })}
                className="w-full mt-1 p-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-white focus:outline-none focus:border-amber-400"
              >
                {networks.map((n) => (
                  <option key={n.id} value={n.id}>{n.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[10px] text-slate-400">Status</label>
              <select
                value={newToken.listingStatus}
                onChange={(e) => setNewToken({ ...newToken, listingStatus: e.target.value as TokenListingStatus })}
                className="w-full mt-1 p-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-white focus:outline-none focus:border-amber-400"
              >
                {STATUS_OPTIONS.map((s) => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <label className="text-[10px] text-slate-400">Contract / Token address</label>
              <input
                value={newToken.contractAddress || ''}
                onChange={(e) => setNewToken({ ...newToken, contractAddress: e.target.value.trim() })}
                placeholder="0x… or TR…"
                className="w-full mt-1 p-2 bg-slate-900 border border-slate-800 rounded-lg text-xs font-mono text-white focus:outline-none focus:border-amber-400"
              />
            </div>
            <div>
              <label className="text-[10px] text-slate-400">Decimals</label>
              <input
                type="number"
                value={newToken.decimals}
                onChange={(e) => setNewToken({ ...newToken, decimals: Number(e.target.value) || 18 })}
                className="w-full mt-1 p-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-white focus:outline-none focus:border-amber-400"
              />
            </div>
            <div>
              <label className="text-[10px] text-slate-400">Official icon URL (optional)</label>
              <input
                value={newToken.iconUrl || ''}
                onChange={(e) => setNewToken({ ...newToken, iconUrl: e.target.value.trim() })}
                placeholder="https://…/logo.png"
                className="w-full mt-1 p-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-white focus:outline-none focus:border-amber-400"
              />
            </div>
          </div>
          <button
            type="button"
            onClick={handleAddToken}
            className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold"
          >
            Add to catalog
          </button>
        </div>
      )}

      <div className="space-y-2">
        {filtered.map((token) => {
          const stat = stats[token.id];
          const soldUsd = stat?.soldUsd || 0;
          const limit = token.purchaseLimitUsd || 0;
          const remaining = limit > 0 ? Math.max(0, limit - soldUsd) : null;

          return (
            <div key={token.id} className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <CoinIcon
                    symbol={token.symbol}
                    network={token.network}
                    iconUrl={token.iconUrl}
                    contractAddress={token.contractAddress}
                    className="w-8 h-8 rounded-full object-contain"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-white">{token.symbol}</span>
                      <span className="text-[10px] text-slate-500">{token.name}</span>
                    </div>
                    <div className="text-[10px] text-slate-500 font-mono">{token.network}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-1.5 text-[10px] text-slate-400">
                    <input
                      type="checkbox"
                      checked={token.enabledInSwap !== false}
                      onChange={(e) => updateToken(token.id, { enabledInSwap: e.target.checked })}
                      className="accent-amber-500"
                    />
                    Show in Swap
                  </label>
                  {token.isCustom && (
                    <button
                      type="button"
                      onClick={() => handleRemove(token)}
                      className="p-1.5 rounded-lg bg-rose-500/10 text-rose-400 border border-rose-500/20 hover:bg-rose-500/20"
                      title="Remove custom token"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                <div>
                  <label className="text-[10px] text-slate-400">Status</label>
                  <select
                    value={token.listingStatus || 'active'}
                    onChange={(e) => updateToken(token.id, { listingStatus: e.target.value as TokenListingStatus })}
                    className="w-full mt-1 p-2 bg-slate-900 border border-slate-800 rounded-lg text-[11px] text-white focus:outline-none focus:border-amber-400"
                  >
                    {STATUS_OPTIONS.map((s) => (
                      <option key={s.value} value={s.value}>{s.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[10px] text-emerald-400 flex items-center gap-1">
                    <ShoppingCart className="w-3 h-3" /> Platform sell (USD)
                  </label>
                  <DecimalInput
                    value={Number(token.platformSellPriceUsd || 0)}
                    onChange={(next) => updateToken(token.id, { platformSellPriceUsd: next })}
                    placeholder="blank = disabled"
                    className="w-full mt-1 p-2 bg-slate-900 border border-slate-800 rounded-lg text-[11px] text-white font-mono focus:outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-rose-400 flex items-center gap-1">
                    <DollarSign className="w-3 h-3" /> Platform buy (USD)
                  </label>
                  <DecimalInput
                    value={Number(token.platformBuyPriceUsd || 0)}
                    onChange={(next) => updateToken(token.id, { platformBuyPriceUsd: next })}
                    placeholder="blank = disabled"
                    className="w-full mt-1 p-2 bg-slate-900 border border-slate-800 rounded-lg text-[11px] text-white font-mono focus:outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-amber-400">Buy limit (USD)</label>
                  <DecimalInput
                    value={Number(token.purchaseLimitUsd || 0)}
                    onChange={(next) => updateToken(token.id, { purchaseLimitUsd: next })}
                    placeholder="0 = unlimited"
                    className="w-full mt-1 p-2 bg-slate-900 border border-slate-800 rounded-lg text-[11px] text-white font-mono focus:outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-400">Icon URL</label>
                  <input
                    value={token.iconUrl || ''}
                    onChange={(e) => updateToken(token.id, { iconUrl: e.target.value.trim() })}
                    placeholder="auto-resolved"
                    className="w-full mt-1 p-2 bg-slate-900 border border-slate-800 rounded-lg text-[11px] text-white focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-slate-500">
                <span>
                  Platform sold: <strong className="text-slate-300">${soldUsd.toFixed(2)}</strong>
                  {limit > 0 && <> / ${limit.toFixed(2)}</>}
                </span>
                <span>
                  Platform bought: <strong className="text-slate-300">${(stat?.boughtUsd || 0).toFixed(2)}</strong>
                </span>
                {remaining !== null && (
                  <span className={remaining <= 0 ? 'text-rose-400 font-bold' : 'text-amber-400'}>
                    {remaining <= 0 ? 'Buy limit reached — buying disabled' : `Remaining buy capacity: $${remaining.toFixed(2)}`}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
