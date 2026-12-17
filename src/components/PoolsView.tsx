import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  ChevronDown,
  Coins,
  Crown,
  Layers,
  Loader2,
  Lock,
  LogIn,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import type {
  PoolBonusWinner,
  PoolConfig,
  PoolPosition,
  PoolPublicState,
  PoolSettings,
  PoolUserState,
  UserProfile,
} from '../types';
import { StorageService } from '../services/storage';
import { PoolService } from '../services/pools';
import { friendlyError } from '../utils/friendlyError';

interface PoolsViewProps {
  user: UserProfile | null;
  onOpenAuthModal?: () => void;
}

const PERIOD_LABEL: Record<string, string> = {
  daily: 'day',
  weekly: 'week',
  monthly: 'month',
  weekly_: 'week',
};

const statusBadge = (pool: PoolConfig): { label: string; className: string } => {
  const badge = (pool.badge || '').trim();
  switch (pool.status) {
    case 'active':
      return {
        label: badge || 'Active',
        className: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
      };
    case 'paused':
      return {
        label: badge || 'Paused',
        className: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
      };
    case 'coming_soon':
      return {
        label: badge || 'Coming soon',
        className: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
      };
    default:
      return {
        label: badge || 'Ended',
        className: 'bg-slate-800 text-slate-400 border-slate-700',
      };
  }
};

const fmtUsd = (value: number | null | undefined): string => {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
  const n = Number(value);
  if (n === 0) return '$0.00';
  if (Math.abs(n) < 0.01) return `$${n.toFixed(10).replace(/0+$/, '')}`;
  return `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const fmtAmount = (value: number | null | undefined): string => {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
  return Number(value).toLocaleString('en-US', { maximumFractionDigits: 8 });
};

const fmtDate = (value?: string | null): string => {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
};

const daysLeft = (endsAt?: string | null): number => {
  if (!endsAt) return 0;
  const ms = new Date(endsAt).getTime() - Date.now();
  return ms > 0 ? Math.ceil(ms / 86_400_000) : 0;
};

export const PoolsView: React.FC<PoolsViewProps> = ({ user, onOpenAuthModal }) => {
  const [settings, setSettings] = useState<PoolSettings>(() => StorageService.getPoolSettings());
  const [publicState, setPublicState] = useState<PoolPublicState | null>(null);
  const [userState, setUserState] = useState<PoolUserState | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Join flow
  const [joinPool, setJoinPool] = useState<PoolConfig | null>(null);
  const [joinBase, setJoinBase] = useState('');
  const [joinQuote, setJoinQuote] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joinSuccess, setJoinSuccess] = useState<string | null>(null);

  // Exit / cancel
  const [busyPositionId, setBusyPositionId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // Expanded pool details + position tab
  const [expandedPoolId, setExpandedPoolId] = useState<string | null>(null);
  const [positionTab, setPositionTab] = useState<'running' | 'ended'>('running');

  const refresh = useCallback(
    async (manual = false) => {
      if (manual) setRefreshing(true);
      try {
        const pub = await PoolService.getPublicState();
        if (pub) {
          setPublicState(pub);
          setSettings(StorageService.normalizePoolSettings(pub.settings));
          setLoadError(null);
        } else if (!publicState) {
          setLoadError('Pools could not be loaded. Please try again.');
        }
        if (user) {
          const mine = await PoolService.getUserState();
          if (mine) setUserState(mine);
        } else {
          setUserState(null);
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user, publicState]
  );

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // Refresh user + public state when admin-edited content is hydrated/published.
  useEffect(() => {
    const onContent = () => {
      void refresh();
    };
    window.addEventListener('dcoine:content-updated', onContent);
    return () => window.removeEventListener('dcoine:content-updated', onContent);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const pools = publicState?.pools || [];
  const winners = publicState?.winners || [];
  const stats = publicState?.stats || { joined_users: 0, total_staked_usd: 0, active_pools: 0 };
  const layout = settings.pageLayout?.length ? settings.pageLayout : StorageService.DEFAULT_POOL_LAYOUT;

  const activePoolCount = pools.filter((p) => p.status === 'active').length;
  const positions = useMemo(() => userState?.positions || [], [userState]);
  const runningPositions = positions.filter((p) => p.status === 'running');
  const closedPositions = positions.filter((p) => p.status !== 'running');
  const visiblePositions = positionTab === 'running' ? runningPositions : closedPositions;
  const earnings = userState?.earnings || [];

  /* ----------------------------- join modal ----------------------------- */

  const openJoin = (pool: PoolConfig) => {
    setJoinPool(pool);
    setJoinBase('');
    setJoinQuote('');
    setJoinError(null);
    setJoinSuccess(null);
  };

  const joinQuoteUsd = (() => {
    if (!joinPool) return { base: 0, quote: 0, total: 0 };
    const base = Number(joinBase);
    const quote = Number(joinQuote);
    const baseUsd = Number.isFinite(base) && base > 0 ? base * Number(joinPool.base_price_usd || 0) : 0;
    const quoteUsd =
      Number.isFinite(quote) && quote > 0 ? quote * Number(joinPool.quote_price_usd || 0) : 0;
    return { base: baseUsd, quote: quoteUsd, total: baseUsd + quoteUsd };
  })();

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinPool) return;
    setJoinError(null);
    setJoinSuccess(null);
    const base = Number(joinBase);
    const quote = Number(joinQuote);
    if (!Number.isFinite(base) || base <= 0) {
      setJoinError(`Enter the ${joinPool.base_symbol || 'first coin'} amount.`);
      return;
    }
    if (!Number.isFinite(quote) || quote <= 0) {
      setJoinError(`Enter the ${joinPool.quote_symbol || 'paired coin'} amount.`);
      return;
    }
    if (joinPool.base_price_usd == null || joinPool.quote_price_usd == null) {
      setJoinError('This pair does not have a trusted platform price yet, so it cannot be valued.');
      return;
    }
    const baseUsd = base * Number(joinPool.base_price_usd);
    const quoteUsd = quote * Number(joinPool.quote_price_usd);
    if (Math.abs(baseUsd - quoteUsd) > Math.max(baseUsd, quoteUsd) * 0.01) {
      setJoinError(
        `Both sides must carry equal USDT value. Your first side is ${fmtUsd(baseUsd)} and the pair is ${fmtUsd(quoteUsd)}.`
      );
      return;
    }
    const total = baseUsd + quoteUsd;
    if (total < Number(joinPool.min_stake_usd || 0)) {
      setJoinError(`Minimum deposit for this pool is ${fmtUsd(joinPool.min_stake_usd)} in total.`);
      return;
    }
    if (Number(joinPool.max_stake_usd || 0) > 0 && total > Number(joinPool.max_stake_usd)) {
      setJoinError(`Maximum deposit for this pool is ${fmtUsd(joinPool.max_stake_usd)} in total.`);
      return;
    }

    setJoining(true);
    try {
      const key = `pool-${joinPool.id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const result = await PoolService.join(joinPool.id, base, quote, key);
      if (!result?.success) {
        setJoinError(result?.error || 'Could not join this pool.');
        return;
      }
      setJoinSuccess(
        `Joined ${joinPool.pair_label || joinPool.name} with ${fmtUsd(result.usd_value || total)}. Your principal returns when you exit after the minimum staking time.`
      );
      setJoinBase('');
      setJoinQuote('');
      await refresh();
    } catch (err) {
      setJoinError(friendlyError(err, 'Could not join this pool. Please try again.'));
    } finally {
      setJoining(false);
    }
  };

  const handleExit = async (position: PoolPosition) => {
    setActionError(null);
    setActionNotice(null);
    setBusyPositionId(position.id);
    try {
      const result = await PoolService.exit(position.id);
      if (!result?.success) {
        setActionError(result?.error || 'Could not close this position.');
        return;
      }
      setActionNotice(
        result.cancelled
          ? `Position cancelled. Your ${fmtAmount(position.base_amount)} ${position.base_symbol || ''} and ${fmtAmount(position.quote_amount)} ${position.quote_symbol || ''} have been returned without pool earnings.`
          : `Exited the pool. Your principal has been returned; total pool earnings: ${fmtUsd(position.earnings_total)}.`
      );
      await refresh();
    } catch (err) {
      setActionError(friendlyError(err, 'Could not close this position. Please try again.'));
    } finally {
      setBusyPositionId(null);
    }
  };

  /* ------------------------------- sections ------------------------------ */

  const heroSection = (
    <section
      key="hero"
      className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900/90 to-purple-950/40 border border-slate-800 p-5 sm:p-7 shadow-2xl"
    >
      <div className="absolute top-0 right-0 -mt-12 -mr-12 w-56 h-56 bg-purple-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="relative z-10 flex flex-col sm:flex-row items-start sm:items-center gap-5 justify-between">
        <div className="max-w-lg min-w-0">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-500/10 border border-purple-500/25 text-purple-300 text-[11px] font-semibold mb-3">
            <Sparkles className="w-3.5 h-3.5" />
            {settings.heroBadge || 'Paired-coin liquidity'}
          </span>
          <p className="text-[10px] uppercase tracking-[0.18em] text-slate-500 font-bold">
            {settings.pageHeaderLabel || 'LIQUIDITY POOLS'}
          </p>
          <h1 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight mt-0.5">
            {settings.heroTitle || settings.pageHeaderTitle || 'Liquidity Pool'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1.5 leading-relaxed">
            {settings.pageHeaderSubtitle}
          </p>
        </div>
        {settings.heroImageUrl ? (
          <img
            src={settings.heroImageUrl}
            alt=""
            className="w-full sm:w-40 h-32 sm:h-28 object-cover rounded-2xl border border-slate-800 shrink-0"
          />
        ) : (
          <div className="w-16 h-16 rounded-2xl bg-purple-500/15 border border-purple-500/30 flex items-center justify-center shrink-0">
            <Layers className="w-7 h-7 text-purple-300" />
          </div>
        )}
      </div>
      <div className="relative z-10 flex flex-wrap items-center gap-3 mt-4">
        <a
          href={settings.heroCtaUrl || '#pool-list'}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-purple-500 hover:bg-purple-400 text-white text-xs font-bold transition"
        >
          {settings.heroCtaLabel || 'Browse pools'}
        </a>
        <span className="text-[11px] text-slate-400">
          {pools.length} pool{pools.length === 1 ? '' : 's'} · {activePoolCount} open now
        </span>
      </div>
    </section>
  );

  const statsSection = (
    <section key="stats" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {[
        {
          label: 'Total joined users',
          value: stats.joined_users.toLocaleString(),
          icon: Users,
          color: 'text-purple-300',
        },
        {
          label: 'Total staked',
          value: fmtUsd(stats.total_staked_usd),
          icon: TrendingUp,
          color: 'text-emerald-300',
        },
        {
          label: 'Open pools',
          value: String(activePoolCount),
          icon: Layers,
          color: 'text-amber-300',
        },
        {
          label: 'Your pool earnings',
          value: fmtUsd(userState?.totals?.earnings_usd || 0),
          icon: Coins,
          color: 'text-teal-300',
        },
      ].map((item) => (
        <div
          key={item.label}
          className="rounded-2xl bg-slate-900 border border-slate-800 p-4 shadow-xl space-y-1.5"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-slate-400 font-medium">{item.label}</span>
            <item.icon className={`w-4 h-4 ${item.color}`} />
          </div>
          <div className="text-lg sm:text-base font-mono font-bold text-white truncate">{item.value}</div>
        </div>
      ))}
    </section>
  );

  const poolsSection = (
    <section key="pools" id="pool-list" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-white">Liquidity pools</h2>
          <p className="text-[11px] text-slate-400">
            Add both coins of a pair with equal USDT value. Prices use the platform swap price.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refresh(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 hover:text-white text-xs transition shrink-0 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {loading ? (
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-8 flex items-center justify-center gap-2 text-xs text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading pools…
        </div>
      ) : loadError ? (
        <div className="rounded-2xl bg-rose-500/10 border border-rose-500/30 p-4 text-xs text-rose-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4" /> {loadError}
        </div>
      ) : pools.length === 0 ? (
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-8 text-center space-y-1.5">
          <Layers className="w-6 h-6 text-slate-500 mx-auto" />
          <p className="text-sm font-semibold text-white">No pools published yet</p>
          <p className="text-xs text-slate-400">
            Liquidity pools are added by the administrator and will appear here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {pools.map((pool) => {
            const badge = statusBadge(pool);
            const open = pool.status === 'active';
            const expanded = expandedPoolId === pool.id;
            const period = PERIOD_LABEL[pool.earning_period] || pool.earning_period;
            return (
              <div
                key={pool.id}
                className="rounded-3xl bg-slate-900 border border-slate-800 p-4 sm:p-5 shadow-xl space-y-3.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm sm:text-base font-bold text-white truncate">
                        {pool.name}
                      </h3>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wide ${badge.className}`}
                      >
                        {pool.status === 'active' ? (
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                        ) : (
                          <Lock className="w-2.5 h-2.5" />
                        )}
                        {badge.label}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 font-mono mt-0.5">
                      {pool.pair_label ||
                        `${pool.base_symbol || pool.base_token_id} / ${pool.quote_symbol || pool.quote_token_id}`}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="block text-lg font-mono font-bold text-emerald-300 leading-none">
                      {pool.earning_rate_percent}%
                    </span>
                    <span className="text-[10px] text-slate-400">per {period}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-2.5">
                    <span className="block text-slate-400">Minimum deposit</span>
                    <span className="block font-mono font-bold text-white mt-0.5">
                      {fmtUsd(pool.min_stake_usd)}
                      {Number(pool.max_stake_usd) > 0 ? (
                        <span className="text-slate-500 font-normal">
                          {' '}
                          · max {fmtUsd(pool.max_stake_usd)}
                        </span>
                      ) : null}
                    </span>
                  </div>
                  <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-2.5">
                    <span className="block text-slate-400">Minimum staking time</span>
                    <span className="block font-mono font-bold text-white mt-0.5">
                      {pool.min_duration_days} day{pool.min_duration_days === 1 ? '' : 's'}
                    </span>
                  </div>
                  <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-2.5">
                    <span className="block text-slate-400">Joined users</span>
                    <span className="block font-mono font-bold text-white mt-0.5">
                      {(pool.joined_users || 0).toLocaleString()}
                    </span>
                  </div>
                  <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-2.5">
                    <span className="block text-slate-400">Total staked</span>
                    <span className="block font-mono font-bold text-white mt-0.5">
                      {fmtUsd(pool.total_staked_usd || 0)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-[11px]">
                  <span className="flex-1 text-slate-400 font-mono truncate">
                    {pool.base_symbol || pool.base_token_id}: {fmtUsd(pool.base_price_usd)} ·{' '}
                    {pool.quote_symbol || pool.quote_token_id}: {fmtUsd(pool.quote_price_usd)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setExpandedPoolId(expanded ? null : pool.id)}
                    className="inline-flex items-center gap-1 text-slate-300 hover:text-white transition shrink-0 cursor-pointer"
                  >
                    Rules
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition ${expanded ? 'rotate-180' : ''}`}
                    />
                  </button>
                </div>

                {expanded && (
                  <div className="rounded-2xl bg-slate-950/70 border border-slate-800 p-3 space-y-2 text-[11px] text-slate-300">
                    {pool.rules_text && (
                      <p className="leading-relaxed whitespace-pre-line">{pool.rules_text}</p>
                    )}
                    {Array.isArray(pool.benefits) && pool.benefits.length > 0 && (
                      <ul className="space-y-1">
                        {pool.benefits.map((benefit, index) => (
                          <li key={index} className="flex items-start gap-1.5">
                            <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                            <span>{benefit}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                {pool.status === 'active' ? (
                  user ? (
                    <button
                      type="button"
                      onClick={() => openJoin(pool)}
                      className="w-full py-2.5 rounded-2xl bg-purple-500 hover:bg-purple-400 text-white text-xs font-bold transition inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Layers className="w-4 h-4" />
                      Add liquidity
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onOpenAuthModal}
                      className="w-full py-2.5 rounded-2xl bg-slate-950 border border-slate-800 hover:border-purple-500/50 text-slate-200 text-xs font-bold transition inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <LogIn className="w-4 h-4" />
                      Sign in to join this pool
                    </button>
                  )
                ) : (
                  <div className="w-full py-2.5 rounded-2xl bg-slate-950 border border-slate-800 text-slate-500 text-xs font-semibold text-center">
                    {pool.status === 'coming_soon'
                      ? 'Coming soon · deposits not open yet'
                      : pool.status === 'paused'
                      ? 'Temporarily paused'
                      : 'This pool has ended'}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );

  const bonusSection = settings.bonusEnabled ? (
    <section
      key="bonus"
      className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-amber-950/40 via-slate-900 to-slate-900 border border-amber-500/25 p-5 shadow-2xl space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-wide text-amber-300 font-bold">
            <Crown className="w-3.5 h-3.5" />
            DC Bonus Pool
          </span>
          <h2 className="text-base sm:text-lg font-bold text-white mt-0.5">
            {settings.bonusTitle || 'DC bonus pool'}
          </h2>
        </div>
        <div className="rounded-2xl bg-slate-950/70 border border-amber-500/25 px-4 py-2.5 text-right shrink-0">
          <span className="block text-[10px] text-slate-400">Bonus pool</span>
          <span className="block text-base font-mono font-bold text-amber-300">
            {settings.bonusAmount || '0'} {settings.bonusCurrency || 'DC'}
          </span>
        </div>
      </div>
      <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-line">
        {settings.bonusRulesText}
      </p>
      <div className="flex flex-wrap gap-2 text-[11px]">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-950/70 border border-slate-800 text-slate-300">
          <ShieldCheck className="w-3.5 h-3.5 text-amber-300" />
          Minimum qualifying deposit: {fmtUsd(settings.bonusMinimumStakeUsd)}
        </span>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-950/70 border border-slate-800 text-slate-300">
          <Sparkles className="w-3.5 h-3.5 text-amber-300" />
          Rewards paid in {settings.bonusCurrency || 'DC'}
        </span>
      </div>

      <div className="space-y-2">
        <h3 className="text-xs font-bold text-white">Bonus winners</h3>
        {winners.length === 0 ? (
          <div className="rounded-2xl bg-slate-950/70 border border-dashed border-slate-800 p-4 text-center text-[11px] text-slate-400">
            No winners published yet. Winners appear here once the administrator publishes a cycle.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {winners.map((winner: PoolBonusWinner) => (
              <div
                key={winner.id}
                className="rounded-2xl bg-slate-950/70 border border-amber-500/20 p-3 flex items-center gap-3"
              >
                {winner.avatar_url ? (
                  <img
                    src={winner.avatar_url}
                    alt=""
                    className="w-9 h-9 rounded-full object-cover border border-amber-500/30 shrink-0"
                  />
                ) : (
                  <span className="w-9 h-9 rounded-full bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-300 text-xs font-bold shrink-0">
                    {winner.display_name.slice(0, 2).toUpperCase()}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <span className="block text-xs font-semibold text-white truncate">
                    {winner.display_name}
                  </span>
                  <span className="block text-[10px] text-slate-400 truncate">
                    {[winner.pool_name, winner.period_label].filter(Boolean).join(' · ') || 'DC bonus'}
                  </span>
                </div>
                <span className="text-xs font-mono font-bold text-amber-300 shrink-0">
                  {fmtAmount(winner.amount)} {winner.currency || 'DC'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  ) : null;

  const howItWorksSection = (
    <section
      key="howitworks"
      className="rounded-3xl bg-slate-900 border border-slate-800 p-5 shadow-xl space-y-2"
    >
      <h2 className="text-base font-bold text-white flex items-center gap-2">
        <Layers className="w-4 h-4 text-purple-300" />
        {settings.howItWorksTitle || 'How the pools work'}
      </h2>
      <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-line">
        {settings.howItWorksText}
      </p>
      <ol className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] pt-1">
        {[
          {
            step: '1',
            title: 'Choose a running pair',
            body: 'Every pool pairs two coins. The platform prices both sides with the live swap rate.',
          },
          {
            step: '2',
            title: 'Add equal USDT value',
            body: 'Deposit both coins with matching USDT value. Your position starts running right away.',
          },
          {
            step: '3',
            title: 'Earn and exit later',
            body: 'Earnings are credited while the pool runs. Principal returns when you exit after the minimum time.',
          },
        ].map((item) => (
          <li
            key={item.step}
            className="rounded-2xl bg-slate-950/60 border border-slate-800 p-3 space-y-1"
          >
            <span className="inline-flex w-5 h-5 items-center justify-center rounded-full bg-purple-500/20 text-purple-300 text-[10px] font-bold">
              {item.step}
            </span>
            <span className="block text-xs font-semibold text-white">{item.title}</span>
            <span className="block text-slate-400 leading-snug">{item.body}</span>
          </li>
        ))}
      </ol>
    </section>
  );

  const rulesSection = (
    <section
      key="rules"
      className="rounded-3xl bg-slate-900 border border-slate-800 p-5 shadow-xl space-y-3"
    >
      <h2 className="text-base font-bold text-white flex items-center gap-2">
        <ShieldCheck className="w-4 h-4 text-amber-300" />
        {settings.rulesTitle || 'Pool rules'}
      </h2>
      <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-line">
        {settings.rulesText}
      </p>
      {Array.isArray(settings.faq) && settings.faq.length > 0 && (
        <div className="space-y-2 pt-1">
          {settings.faq.map((item, index) => (
            <details
              key={index}
              className="rounded-2xl bg-slate-950/60 border border-slate-800 px-3 py-2.5 group"
            >
              <summary className="text-xs font-semibold text-slate-100 cursor-pointer list-none flex items-center justify-between gap-2">
                <span>{item.question}</span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 group-open:rotate-180 transition shrink-0" />
              </summary>
              <p className="text-[11px] text-slate-400 mt-2 leading-relaxed">{item.answer}</p>
            </details>
          ))}
        </div>
      )}
    </section>
  );

  const positionsSection = (
    <section
      key="positions"
      className="rounded-3xl bg-slate-900 border border-slate-800 p-5 shadow-xl space-y-3.5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-white">Your liquidity positions</h2>
          <p className="text-[11px] text-slate-400">
            {user
              ? `Running ${runningPositions.length} · Closed ${closedPositions.length} · Staked ${fmtUsd(userState?.totals?.staked_usd || 0)} · Earned ${fmtUsd(userState?.totals?.earnings_usd || 0)}`
              : 'Sign in to track your positions, earnings and exit options.'}
          </p>
        </div>
        {user && (
          <div className="flex items-center gap-1">
            {(['running', 'ended'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setPositionTab(tab)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  positionTab === tab
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-white'
                }`}
              >
                {tab === 'running' ? `Joined / running (${runningPositions.length})` : `Ended (${closedPositions.length})`}
              </button>
            ))}
          </div>
        )}
      </div>

      {!user ? (
        <button
          type="button"
          onClick={onOpenAuthModal}
          className="w-full py-3 rounded-2xl bg-slate-950 border border-slate-800 hover:border-purple-500/50 text-slate-200 text-xs font-bold transition inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <LogIn className="w-4 h-4" />
          Sign in to join a pool
        </button>
      ) : (
        <>
          {actionError && (
            <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-300 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{actionError}</span>
            </div>
          )}
          {actionNotice && (
            <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-[11px] text-emerald-300 flex items-start gap-2">
              <Check className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{actionNotice}</span>
            </div>
          )}

          {visiblePositions.length === 0 ? (
            <div className="rounded-2xl bg-slate-950/60 border border-dashed border-slate-800 p-6 text-center text-[11px] text-slate-400">
              {positionTab === 'running'
                ? 'You have no running positions. Add liquidity to an open pool above.'
                : 'No closed positions yet.'}
            </div>
          ) : (
            <div className="space-y-2.5">
              {visiblePositions.map((position) => {
                const running = position.status === 'running';
                const left = daysLeft(position.ends_at);
                return (
                  <div
                    key={position.id}
                    className="rounded-2xl bg-slate-950/60 border border-slate-800 p-3.5 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs sm:text-sm font-bold text-white truncate">
                            {position.pool_name || position.pool_id}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase ${
                              position.status === 'running'
                                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                : position.status === 'ended'
                                ? 'bg-slate-800 text-slate-300 border-slate-700'
                                : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                            }`}
                          >
                            {position.status}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                          {position.pair_label || `${position.base_symbol || ''} / ${position.quote_symbol || ''}`} · started {fmtDate(position.started_at)}
                          {running
                            ? left > 0
                              ? ` · unlocks in ${left} day${left === 1 ? '' : 's'}`
                              : ' · past minimum time'
                            : position.ended_at
                            ? ` · closed ${fmtDate(position.ended_at)}`
                            : ''}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="block text-sm font-mono font-bold text-white">
                          {fmtUsd(position.usd_value)}
                        </span>
                        <span className="block text-[10px] text-emerald-300 font-mono">
                          +{fmtUsd(position.earnings_total)} earned
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      <div className="rounded-xl bg-slate-900/70 border border-slate-800 px-2.5 py-2">
                        <span className="block text-slate-400">{position.base_symbol || 'First coin'}</span>
                        <span className="block font-mono font-bold text-white">
                          {fmtAmount(position.base_amount)}
                        </span>
                      </div>
                      <div className="rounded-xl bg-slate-900/70 border border-slate-800 px-2.5 py-2">
                        <span className="block text-slate-400">{position.quote_symbol || 'Paired coin'}</span>
                        <span className="block font-mono font-bold text-white">
                          {fmtAmount(position.quote_amount)}
                        </span>
                      </div>
                    </div>

                    {running && (
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2 justify-between">
                        <span className="text-[10px] text-slate-400">
                          Earning {position.earning_rate_percent}% per {PERIOD_LABEL[position.earning_period] || position.earning_period}
                          {left > 0
                            ? ` · cancelling now returns your principal with no earnings`
                            : ' · minimum staking time reached'}
                        </span>
                        <button
                          type="button"
                          disabled={busyPositionId === position.id}
                          onClick={() => void handleExit(position)}
                          className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-bold transition shrink-0 disabled:opacity-60 cursor-pointer ${
                            left > 0
                              ? 'bg-slate-900 border border-rose-500/40 text-rose-300 hover:border-rose-400'
                              : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                          }`}
                        >
                          {busyPositionId === position.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : left > 0 ? (
                            <X className="w-3.5 h-3.5" />
                          ) : (
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          )}
                          {left > 0 ? 'Cancel position' : 'Exit & claim principal'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {earnings.length > 0 && (
            <div className="space-y-2 pt-1">
              <h3 className="text-xs font-bold text-white">Earnings history</h3>
              <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                {earnings.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-slate-950/60 border border-slate-800 px-3 py-2 text-[11px]"
                  >
                    <span className="flex items-center gap-2 min-w-0 text-slate-300">
                      <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span className="truncate">{entry.note || 'Pool profit'}</span>
                    </span>
                    <span className="text-right shrink-0">
                      <span className="block font-mono font-bold text-emerald-300">
                        +{fmtAmount(entry.amount)} {entry.symbol || ''}
                      </span>
                      <span className="block text-[10px] text-slate-500">{fmtDate(entry.created_at)}</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );

  const sectionMap: Record<string, React.ReactNode> = {
    hero: heroSection,
    stats: statsSection,
    pools: poolsSection,
    bonus: bonusSection,
    howitworks: howItWorksSection,
    rules: rulesSection,
    positions: positionsSection,
  };

  return (
    <div className="space-y-5 pb-24 max-w-4xl mx-auto px-3 sm:px-4">
      {layout.map((key) => sectionMap[key]).filter(Boolean)}

      {/* Join modal */}
      {joinPool && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl bg-slate-900 border border-slate-800 p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-white">Add liquidity · {joinPool.pair_label}</h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Deposit both coins with equal USDT value. Earning {joinPool.earning_rate_percent}% per{' '}
                  {PERIOD_LABEL[joinPool.earning_period] || joinPool.earning_period}; minimum staking time{' '}
                  {joinPool.min_duration_days} day{joinPool.min_duration_days === 1 ? '' : 's'}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setJoinPool(null);
                  setJoinError(null);
                  setJoinSuccess(null);
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition shrink-0 cursor-pointer"
                aria-label="Close join pool"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {joinSuccess ? (
              <div className="space-y-3">
                <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-start gap-2">
                  <Check className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{joinSuccess}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setJoinPool(null)}
                  className="w-full py-2.5 rounded-2xl bg-slate-950 border border-slate-800 hover:border-emerald-500/40 text-slate-200 text-xs font-bold transition cursor-pointer"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleJoin} className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1">
                      {joinPool.base_symbol} amount *
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={joinBase}
                      onChange={(event) => {
                        setJoinBase(event.target.value);
                        setJoinError(null);
                      }}
                      placeholder="0.00"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm font-mono text-white focus:outline-none focus:border-purple-500"
                    />
                    <span className="block text-[10px] text-slate-500 mt-1 font-mono">
                      Platform price: {fmtUsd(joinPool.base_price_usd)}
                    </span>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1">
                      {joinPool.quote_symbol} amount *
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={joinQuote}
                      onChange={(event) => {
                        setJoinQuote(event.target.value);
                        setJoinError(null);
                      }}
                      placeholder="0.00"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm font-mono text-white focus:outline-none focus:border-purple-500"
                    />
                    <span className="block text-[10px] text-slate-500 mt-1 font-mono">
                      Platform price: {fmtUsd(joinPool.quote_price_usd)}
                    </span>
                  </div>
                </div>

                <div className="rounded-2xl bg-slate-950/70 border border-slate-800 p-3 text-[11px] space-y-1.5">
                  <div className="flex justify-between text-slate-400">
                    <span>{joinPool.base_symbol} value</span>
                    <span className="font-mono text-slate-100">{fmtUsd(joinQuoteUsd.base)}</span>
                  </div>
                  <div className="flex justify-between text-slate-400">
                    <span>{joinPool.quote_symbol} value</span>
                    <span className="font-mono text-slate-100">{fmtUsd(joinQuoteUsd.quote)}</span>
                  </div>
                  <div className="flex justify-between border-t border-slate-800 pt-1.5">
                    <span className="text-slate-300 font-semibold">Total deposit</span>
                    <span className="font-mono font-bold text-emerald-300">
                      {fmtUsd(joinQuoteUsd.total)}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-400">
                    <span>Minimum deposit</span>
                    <span className="font-mono">{fmtUsd(joinPool.min_stake_usd)}</span>
                  </div>
                  {joinQuoteUsd.base > 0 && joinQuoteUsd.quote > 0 && (
                    <p
                      className={`pt-1 ${
                        Math.abs(joinQuoteUsd.base - joinQuoteUsd.quote) <=
                        Math.max(joinQuoteUsd.base, joinQuoteUsd.quote) * 0.01
                          ? 'text-emerald-400'
                          : 'text-amber-300'
                      }`}
                    >
                      {Math.abs(joinQuoteUsd.base - joinQuoteUsd.quote) <=
                      Math.max(joinQuoteUsd.base, joinQuoteUsd.quote) * 0.01
                        ? 'Both sides match in USDT value.'
                        : 'Sides must carry equal USDT value (within 1%) — adjust one amount.'}
                    </p>
                  )}
                </div>

                {joinPool.rules_text && (
                  <p className="text-[10px] text-slate-400 leading-relaxed whitespace-pre-line">
                    {joinPool.rules_text}
                  </p>
                )}

                {joinError && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-300 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{joinError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={joining}
                  className="w-full py-3 rounded-2xl bg-purple-500 hover:bg-purple-400 text-white text-xs font-bold transition inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                >
                  {joining && <Loader2 className="w-4 h-4 animate-spin" />}
                  {joining ? 'Adding liquidity…' : 'Confirm & add liquidity'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
