import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Coins,
  Download,
  Edit2,
  Layers,
  Loader2,
  Percent,
  Plus,
  Receipt,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  X,
  Zap,
} from 'lucide-react';
import type {
  FeeTier,
  FeeTierOverview,
  PlatformEarningsSummary,
  RevenueRecord,
} from '../../types';
import { NETWORKS, StorageService } from '../../services/storage';
import { EarningsService } from '../../services/earnings';
import { FeeService } from '../../services/fees';
import { friendlyError } from '../../utils/friendlyError';

interface AdminEarningsTabProps {
  revenueRecords?: RevenueRecord[];
  initialFilter?: string;
  onUpdateCommissionRates?: (p2pFee: number, swapFee: number) => void;
}

interface SourceMeta {
  id: string;
  label: string;
  short: string;
  tone: string;
  icon: React.ComponentType<{ className?: string }>;
}

const SOURCES: SourceMeta[] = [
  {
    id: 'internal_send_fees',
    label: 'User-to-user send earnings',
    short: 'User sends',
    tone: 'text-teal-300 bg-teal-500/15 border-teal-500/30',
    icon: ArrowUpRight,
  },
  {
    id: 'platform_transfer_fees',
    label: 'Platform-to-other-platform transfers',
    short: 'Platform transfers',
    tone: 'text-blue-300 bg-blue-500/15 border-blue-500/30',
    icon: ArrowDownLeft,
  },
  {
    id: 'withdrawal_fees',
    label: 'Withdrawal earnings',
    short: 'Withdrawals',
    tone: 'text-rose-300 bg-rose-500/15 border-rose-500/30',
    icon: ArrowUpRight,
  },
  {
    id: 'p2p_fees',
    label: 'P2P escrow sells',
    short: 'P2P sells',
    tone: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30',
    icon: TrendingUp,
  },
  {
    id: 'swap_fees',
    label: 'Swap liquidity fees',
    short: 'Swap fees',
    tone: 'text-cyan-300 bg-cyan-500/15 border-cyan-500/30',
    icon: Coins,
  },
  {
    id: 'ads_revenue',
    label: 'Ads revenue',
    short: 'Ads',
    tone: 'text-amber-300 bg-amber-500/15 border-amber-500/30',
    icon: Sparkles,
  },
  {
    id: 'pool_fees',
    label: 'Liquidity pool fees',
    short: 'Pool fees',
    tone: 'text-purple-300 bg-purple-500/15 border-purple-500/30',
    icon: Layers,
  },
];

const SOURCE_BY_ID: Record<string, SourceMeta> = SOURCES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<string, SourceMeta>
);

const sourceMeta = (id: string): SourceMeta =>
  SOURCE_BY_ID[id] || {
    id,
    label: id.replace(/_/g, ' '),
    short: id.replace(/_/g, ' '),
    tone: 'text-slate-300 bg-slate-800 border-slate-700',
    icon: Receipt,
  };

/**
 * Full-precision USD formatting: micro-earnings below $0.0000001 are shown
 * with 12 decimals instead of rounding to $0.00.
 */
const formatUsdPrecise = (value: number | null | undefined): string => {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
  const n = Number(value);
  if (n === 0) return '$0.00';
  const abs = Math.abs(n);
  const negative = n < 0;
  const body =
    abs >= 0.01
      ? abs.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : abs < 0.0000001
      ? abs.toFixed(12).replace(/0+$/, '').replace(/\.$/, '')
      : abs.toFixed(8).replace(/0+$/, '').replace(/\.$/, '');
  return `${negative ? '-' : ''}$${body}`;
};

const formatAssetAmount = (value: number | null | undefined): string => {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
  const n = Number(value);
  if (n === 0) return '0';
  if (Math.abs(n) < 0.0001) return n.toPrecision(6).replace(/\.?0+$/, '');
  return n.toLocaleString('en-US', { maximumFractionDigits: 8 });
};

const RANGE_DAYS: Record<string, number> = {
  today: 1,
  '7d': 7,
  '30d': 30,
  all: 3650,
};

const TIER_ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  normal: Receipt,
  express: Zap,
  vip: Sparkles,
};

interface TierFormState {
  scope: 'internal' | 'external';
  id: string;
  label: string;
  description: string;
  percent_fee: string;
  flat_fee_usd: string;
  min_fee_usd: string;
  max_fee_usd: string;
  speed_label: string;
  eta_label: string;
  requires_membership: boolean;
  membership_tier: 'any' | 'plus' | 'vip';
  chainsText: string;
  applies_to: string[];
  is_active: boolean;
  sort_order: string;
  isNew: boolean;
}

const emptyTier = (
  sort: number,
  scope: 'internal' | 'external' = 'internal'
): TierFormState => ({
  scope,
  id: '',
  label: '',
  description: '',
  percent_fee: scope === 'external' ? '0.5' : '0.000001',
  flat_fee_usd: '0',
  min_fee_usd: scope === 'external' ? '0.10' : '0',
  max_fee_usd: '0',
  speed_label: 'Standard',
  eta_label: scope === 'external' ? 'Standard network confirmation' : 'Instant internal',
  requires_membership: false,
  membership_tier: 'any',
  chainsText: '',
  applies_to: ['send', 'transfer', 'withdraw'],
  is_active: true,
  sort_order: String(sort),
  isNew: true,
});

const tierToForm = (tier: FeeTier): TierFormState => ({
  scope: tier.scope === 'external' ? 'external' : 'internal',
  id: tier.id,
  label: tier.label,
  description: tier.description || '',
  percent_fee: String(tier.percent_fee ?? 0),
  flat_fee_usd: String(tier.flat_fee_usd ?? 0),
  min_fee_usd: String(tier.min_fee_usd ?? 0),
  max_fee_usd: String(tier.max_fee_usd ?? 0),
  speed_label: tier.speed_label || '',
  eta_label: tier.eta_label || '',
  requires_membership: Boolean(tier.requires_membership),
  membership_tier: tier.membership_tier || 'any',
  chainsText: Array.isArray(tier.chain_availability) ? tier.chain_availability.join(', ') : '',
  applies_to: Array.isArray(tier.applies_to) ? tier.applies_to : ['send', 'transfer', 'withdraw'],
  is_active: tier.is_active !== false,
  sort_order: String(tier.sort_order ?? 0),
  isNew: false,
});

const fieldClass =
  'w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500';
const labelClass = 'text-[11px] font-semibold text-slate-300 block mb-1';

export const AdminEarningsTab: React.FC<AdminEarningsTabProps> = ({
  revenueRecords = [],
  initialFilter = 'all',
}) => {
  const [panel, setPanel] = useState<'earnings' | 'fees'>('earnings');
  const [range, setRange] = useState<'today' | '7d' | '30d' | 'all'>('7d');
  const [activeSource, setActiveSource] = useState<string>(
    SOURCE_BY_ID[initialFilter] ? initialFilter : initialFilter === 'all' ? 'all' : 'all'
  );
  const [summary, setSummary] = useState<PlatformEarningsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const [feeOverview, setFeeOverview] = useState<FeeTierOverview | null>(null);
  const [feeLoading, setFeeLoading] = useState(true);
  const [tierForm, setTierForm] = useState<TierFormState | null>(null);
  const [tierError, setTierError] = useState<string | null>(null);
  const [tierBusy, setTierBusy] = useState<string | null>(null);

  const showNotice = (tone: 'ok' | 'err', text: string) => {
    setNotice({ tone, text });
    setTimeout(() => setNotice(null), 4500);
  };

  const loadSummary = useCallback(
    async (manual = false) => {
      if (manual) setRefreshing(true);
      else setLoading(true);
      try {
        const data = await EarningsService.summary(RANGE_DAYS[range] || 30);
        setSummary(data);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [range]
  );

  const loadFees = useCallback(async () => {
    setFeeLoading(true);
    try {
      const data = await FeeService.adminOverview();
      if (data) setFeeOverview(data);
    } finally {
      setFeeLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    void loadFees();
  }, [loadFees]);

  const totals = summary?.totals || [];
  const totalMap = totals.reduce<Record<string, { amount: number; count: number }>>((acc, row) => {
    acc[row.source_type] = { amount: Number(row.amount_usd) || 0, count: Number(row.count) || 0 };
    return acc;
  }, {});

  const periodTotal = totals.reduce((sum, row) => sum + (Number(row.amount_usd) || 0), 0);
  const sourceRows =
    activeSource === 'all'
      ? SOURCES.map((s) => ({
          meta: s,
          amount: totalMap[s.id]?.amount || 0,
          count: totalMap[s.id]?.count || 0,
        }))
      : [
          {
            meta: sourceMeta(activeSource),
            amount: totalMap[activeSource]?.amount || 0,
            count: totalMap[activeSource]?.count || 0,
          },
        ];

  const recent = (summary?.recent || []).filter(
    (row) => activeSource === 'all' || row.source_type === activeSource
  );

  const handleExportCSV = () => {
    const lines = ['source_type,reference_id,amount_usd,asset_symbol,asset_amount,created_at'];
    const rows = (summary?.recent || []).filter(
      (row) => activeSource === 'all' || row.source_type === activeSource
    );
    const source = rows.length
      ? rows.map(
          (r) =>
            `"${r.source_type}","${r.reference_id || ''}",${r.amount_usd},"${
              r.asset_symbol || ''
            }",${r.asset_amount ?? ''},"${r.created_at}"`
        )
      : revenueRecords.map(
          (r) =>
            `"${r.type}","${r.id}",${r.platformFeeAmount},"${r.currency}","${r.grossAmount}","${new Date(
              r.timestamp
            ).toISOString()}"`
        );
    const csv = ['\uFEFF' + lines.join('\n'), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `dcoine_earnings_${activeSource}_${Date.now()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  /* ------------------------------ fee tiers ------------------------------ */

  const saveTier = async () => {
    if (!tierForm) return;
    setTierError(null);
    if (!tierForm.label.trim()) {
      setTierError('Give the fee type a label.');
      return;
    }
    if (tierForm.isNew && !tierForm.id.trim()) {
      setTierError('Give the fee type an id (letters, numbers, underscore).');
      return;
    }
    setTierBusy('save');
    try {
      const payload = {
        scope: tierForm.scope,
        id: tierForm.id.trim().toLowerCase(),
        label: tierForm.label.trim(),
        description: tierForm.description.trim(),
        percent_fee: Number(tierForm.percent_fee || 0),
        flat_fee_usd: Number(tierForm.flat_fee_usd || 0),
        min_fee_usd: Number(tierForm.min_fee_usd || 0),
        max_fee_usd: Number(tierForm.max_fee_usd || 0),
        speed_label: tierForm.speed_label.trim(),
        eta_label: tierForm.eta_label.trim(),
        requires_membership: tierForm.requires_membership,
        membership_tier: tierForm.membership_tier,
        chain_availability: tierForm.chainsText
          .split(',')
          .map((item) => item.trim().toLowerCase())
          .filter(Boolean),
        applies_to: tierForm.applies_to,
        is_active: tierForm.is_active,
        sort_order: Number(tierForm.sort_order || 0),
      };
      const result = await FeeService.adminSaveTier(payload);
      if (!result) {
        setTierError('Could not save the fee type. Check your admin session.');
        return;
      }
      if (result.success === false) {
        setTierError(result.error || 'Could not save the fee type.');
        return;
      }
      setTierForm(null);
      showNotice('ok', 'Fee type saved.');
      await loadFees();
    } catch (err) {
      setTierError(friendlyError(err, 'Could not save the fee type.'));
    } finally {
      setTierBusy(null);
    }
  };

  const deleteTier = async (tier: FeeTier) => {
    const scope = tier.scope === 'external' ? 'external' : 'internal';
    if (!window.confirm(`Delete ${scope} fee type "${tier.label}"?`)) return;
    setTierBusy(`delete-${scope}-${tier.id}`);
    try {
      const result = await FeeService.adminDeleteTier(tier.id, scope);
      if (!result || result.success === false) {
        showNotice('err', result?.error || 'Could not delete that fee type.');
        return;
      }
      showNotice('ok', 'Fee type deleted.');
      await loadFees();
    } catch (err) {
      showNotice('err', friendlyError(err, 'Could not delete that fee type.'));
    } finally {
      setTierBusy(null);
    }
  };

  const toggleAppliesTo = (value: string) => {
    if (!tierForm) return;
    const current = tierForm.applies_to;
    setTierForm({
      ...tierForm,
      applies_to: current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value],
    });
  };

  const toggleChain = (id: string) => {
    if (!tierForm) return;
    const chains = tierForm.chainsText
      .split(',')
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean);
    const exists = chains.includes(id);
    const next = exists ? chains.filter((item) => item !== id) : [...chains, id];
    setTierForm({ ...tierForm, chainsText: next.join(', ') });
  };

  const tiers = feeOverview?.tiers || [];
  const membership = feeOverview?.membership || { vip: 0, plus: 0, standard: 0 };

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-xl font-black text-white flex items-center gap-2">
            <Coins className="w-5 h-5 text-emerald-400" />
            Platform Earnings & Fee Types
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Database ledger for sends, platform transfers, withdrawals, P2P, swaps, ads and pools
            with full micro-precision, plus the Express / VIP / Normal fee type editor.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-xl">
            {(
              [
                ['earnings', 'Earnings'],
                ['fees', 'Fee types'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setPanel(id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  panel === id ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void (panel === 'earnings' ? loadSummary(true) : loadFees())}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 hover:text-white text-xs font-semibold transition cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${
                panel === 'earnings' ? (refreshing ? 'animate-spin' : '') : feeLoading ? 'animate-spin' : ''
              }`}
            />
            Refresh
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`p-3 rounded-2xl border text-xs flex items-start gap-2 ${
            notice.tone === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          {notice.tone === 'ok' ? (
            <Check className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* =============================== EARNINGS ============================== */}
      {panel === 'earnings' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-xl">
              {(
                [
                  ['today', 'Today'],
                  ['7d', '7 days'],
                  ['30d', '30 days'],
                  ['all', 'All time'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setRange(id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    range === id ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handleExportCSV}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold transition border border-slate-700 cursor-pointer"
            >
              <Download className="w-4 h-4 text-emerald-400" />
              Export CSV
            </button>
          </div>

          {loading ? (
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-10 flex items-center justify-center gap-2 text-xs text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading earnings from database…
            </div>
          ) : !summary ? (
            <div className="space-y-3">
              <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-4 text-xs text-amber-200 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  The database earnings summary is unavailable right now (sign in as admin or check
                  the connection). Showing {revenueRecords.length} legacy local record(s) below.
                </span>
              </div>
              {revenueRecords.length > 0 && (
                <div className="rounded-2xl border border-slate-800 bg-slate-900/60 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="text-[11px] uppercase text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="py-2.5 px-3">Type</th>
                        <th className="py-2.5 px-3">Title</th>
                        <th className="py-2.5 px-3">Fee</th>
                        <th className="py-2.5 px-3">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {revenueRecords.map((r) => (
                        <tr key={r.id}>
                          <td className="py-2.5 px-3 text-slate-300">{r.type}</td>
                          <td className="py-2.5 px-3 text-white">{r.title}</td>
                          <td className="py-2.5 px-3 font-mono text-emerald-300">
                            {formatUsdPrecise(r.platformFeeAmount)}
                          </td>
                          <td className="py-2.5 px-3 text-slate-400">
                            {new Date(r.timestamp).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Summary cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <button
                  type="button"
                  onClick={() => setActiveSource('all')}
                  className={`text-left p-4 rounded-2xl border transition cursor-pointer ${
                    activeSource === 'all'
                      ? 'bg-purple-500/15 border-purple-500/40'
                      : 'bg-slate-900/60 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                      Period revenue
                    </span>
                    <TrendingUp className="w-4 h-4 text-purple-400" />
                  </div>
                  <div className="text-2xl font-mono font-extrabold text-white mt-1 break-all">
                    {formatUsdPrecise(periodTotal)}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-1">
                    Last {summary.days === 3650 ? 'all time' : `${summary.days} day(s)`} ·{' '}
                    {totals.reduce((s, t) => s + (Number(t.count) || 0), 0)} entries
                  </div>
                </button>

                <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                      Lifetime revenue
                    </span>
                    <Coins className="w-4 h-4 text-emerald-400" />
                  </div>
                  <div className="text-2xl font-mono font-extrabold text-emerald-300 mt-1 break-all">
                    {formatUsdPrecise(summary.lifetime)}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-1">All recorded revenue</div>
                </div>

                <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                      Micro-earnings
                    </span>
                    <Sparkles className="w-4 h-4 text-amber-400" />
                  </div>
                  <div className="text-2xl font-mono font-extrabold text-amber-300 mt-1 break-all">
                    {formatUsdPrecise(summary.micro_earnings)}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-1">
                    Entries below $0.0000001 (12-decimal precision)
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                      Revenue streams
                    </span>
                    <Layers className="w-4 h-4 text-cyan-400" />
                  </div>
                  <div className="text-2xl font-mono font-extrabold text-cyan-300 mt-1">
                    {SOURCES.filter((s) => (totalMap[s.id]?.count || 0) > 0).length}
                    <span className="text-xs text-slate-400"> / {SOURCES.length}</span>
                  </div>
                  <div className="text-[10px] text-slate-400 mt-1">Active earning channels</div>
                </div>
              </div>

              {/* Source filter tabs */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setActiveSource('all')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                    activeSource === 'all'
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-white'
                  }`}
                >
                  All earnings ({totals.reduce((s, t) => s + (Number(t.count) || 0), 0)})
                </button>
                {SOURCES.map((source) => (
                  <button
                    key={source.id}
                    type="button"
                    onClick={() => setActiveSource(source.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                      activeSource === source.id
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-white'
                    }`}
                  >
                    {source.short} ({totalMap[source.id]?.count || 0})
                  </button>
                ))}
              </div>

              {/* Per-source breakdown */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {sourceRows.map(({ meta, amount, count }) => {
                  const Icon = meta.icon;
                  return (
                    <button
                      key={meta.id}
                      type="button"
                      onClick={() => setActiveSource(meta.id)}
                      className={`text-left p-4 rounded-2xl border transition cursor-pointer ${
                        activeSource === meta.id
                          ? 'bg-slate-900 border-amber-500/50'
                          : 'bg-slate-900/60 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className={`p-2 rounded-xl border ${meta.tone}`}>
                          <Icon className="w-4 h-4" />
                        </span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-slate-400">
                          {count} entries
                        </span>
                      </div>
                      <div className="text-[11px] font-semibold text-slate-300 mt-2">
                        {meta.label}
                      </div>
                      <div className="text-lg font-mono font-extrabold text-white mt-0.5 break-all">
                        {formatUsdPrecise(amount)}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Recent database revenue ledger */}
              <div className="rounded-2xl border border-slate-800 bg-slate-900/60 overflow-hidden">
                <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-800">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Receipt className="w-4 h-4 text-amber-400" />
                    Revenue ledger
                  </h3>
                  <span className="text-[10px] text-slate-400">
                    Showing {recent.length} of {summary.recent.length} recent entries
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 bg-slate-950/80 text-slate-400 text-[10px] uppercase tracking-wider">
                        <th className="py-2.5 px-4">Stream</th>
                        <th className="py-2.5 px-4">Reference</th>
                        <th className="py-2.5 px-4">Amount (USD)</th>
                        <th className="py-2.5 px-4">Asset</th>
                        <th className="py-2.5 px-4">Date / Time</th>
                        <th className="py-2.5 px-4 text-right">Treasury</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {recent.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-slate-500">
                            No revenue entries recorded for this stream yet.
                          </td>
                        </tr>
                      ) : (
                        recent.map((row) => {
                          const meta = sourceMeta(row.source_type);
                          const Icon = meta.icon;
                          return (
                            <tr key={row.id} className="hover:bg-slate-800/30 transition">
                              <td className="py-3 px-4 whitespace-nowrap">
                                <span className="inline-flex items-center gap-1.5">
                                  <span className={`p-1 rounded-lg border ${meta.tone}`}>
                                    <Icon className="w-3 h-3" />
                                  </span>
                                  <span className="font-semibold text-white">{meta.short}</span>
                                </span>
                              </td>
                              <td className="py-3 px-4 font-mono text-[11px] text-slate-300 max-w-[220px] truncate">
                                {row.reference_id || row.id}
                              </td>
                              <td className="py-3 px-4 font-mono font-bold text-emerald-300 whitespace-nowrap">
                                +{formatUsdPrecise(row.amount_usd)}
                              </td>
                              <td className="py-3 px-4 font-mono text-slate-300 whitespace-nowrap">
                                {row.asset_amount !== null && row.asset_amount !== undefined
                                  ? `${formatAssetAmount(row.asset_amount)} ${row.asset_symbol || ''}`
                                  : row.asset_symbol || '—'}
                              </td>
                              <td className="py-3 px-4 text-slate-400 whitespace-nowrap">
                                {new Date(row.created_at).toLocaleString()}
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                    row.is_swept_to_treasury
                                      ? 'bg-emerald-500/10 text-emerald-300'
                                      : 'bg-amber-500/10 text-amber-300'
                                  }`}
                                >
                                  {row.is_swept_to_treasury ? 'swept' : 'pending'}
                                </span>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* =============================== FEE TYPES ============================= */}
      {panel === 'fees' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {(
              [
                ['vip', 'VIP accounts', 'Active paid Mining Assistant subscription'],
                ['plus', 'Plus accounts', 'KYC verified or merchant accounts'],
                ['standard', 'Standard accounts', 'Everyone else (Normal fee type)'],
              ] as const
            ).map(([key, label, hint]) => (
              <div key={key} className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                    {label}
                  </span>
                  <ShieldCheck className="w-4 h-4 text-amber-400" />
                </div>
                <div className="text-2xl font-mono font-extrabold text-white mt-1">
                  {(membership as Record<string, number>)[key] ?? 0}
                </div>
                <div className="text-[10px] text-slate-400 mt-1">{hint}</div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Percent className="w-4 h-4 text-amber-400" />
                Fee types ({tiers.length})
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Internal = Dcoine user to Dcoine user (current micro-percentage fees). External =
                wallet address, DEX or CEX withdrawal (previous commission structure). Users start on
                Normal and can pick Express or VIP when eligible. Empty chain list = all chains.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setTierError(null);
                setTierForm(emptyTier(tiers.length));
              }}
              className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add fee type
            </button>
          </div>

          {tierForm && (
            <div className="p-4 rounded-3xl bg-slate-900 border border-amber-500/30 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-white">
                  {tierForm.isNew
                    ? `New ${tierForm.scope} fee type`
                    : `Edit ${tierForm.scope} fee type: ${tierForm.id}`}
                </h4>
                <button
                  type="button"
                  onClick={() => setTierForm(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                  aria-label="Close fee type form"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className={labelClass}>Fee structure</label>
                  <select
                    className={fieldClass}
                    value={tierForm.scope}
                    disabled={!tierForm.isNew}
                    onChange={(e) => {
                      const nextScope = e.target.value as 'internal' | 'external';
                      setTierForm({
                        ...emptyTier(Number(tierForm.sort_order) || 0, nextScope),
                        id: tierForm.id,
                        label: tierForm.label,
                        description: tierForm.description,
                      });
                    }}
                  >
                    <option value="internal">Internal (Dcoine user → user)</option>
                    <option value="external">External (wallet / DEX / CEX)</option>
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Id (normal, express, vip…)</label>
                  <input
                    className={fieldClass}
                    value={tierForm.id}
                    disabled={!tierForm.isNew}
                    onChange={(e) => setTierForm({ ...tierForm, id: e.target.value })}
                    placeholder="express"
                  />
                </div>
                <div>
                  <label className={labelClass}>Label *</label>
                  <input
                    className={fieldClass}
                    value={tierForm.label}
                    onChange={(e) => setTierForm({ ...tierForm, label: e.target.value })}
                    placeholder="Express"
                  />
                </div>
                <div>
                  <label className={labelClass}>Percent fee (%)</label>
                  <input
                    type="number"
                    step="any"
                    className={fieldClass}
                    value={tierForm.percent_fee}
                    onChange={(e) => setTierForm({ ...tierForm, percent_fee: e.target.value })}
                  />
                </div>
                <div>
                  <label className={labelClass}>Flat fee (USD)</label>
                  <input
                    type="number"
                    step="any"
                    className={fieldClass}
                    value={tierForm.flat_fee_usd}
                    onChange={(e) => setTierForm({ ...tierForm, flat_fee_usd: e.target.value })}
                  />
                </div>
                <div>
                  <label className={labelClass}>Minimum fee (USD)</label>
                  <input
                    type="number"
                    step="any"
                    className={fieldClass}
                    value={tierForm.min_fee_usd}
                    onChange={(e) => setTierForm({ ...tierForm, min_fee_usd: e.target.value })}
                  />
                </div>
                <div>
                  <label className={labelClass}>Maximum fee (USD, 0 = none)</label>
                  <input
                    type="number"
                    step="any"
                    className={fieldClass}
                    value={tierForm.max_fee_usd}
                    onChange={(e) => setTierForm({ ...tierForm, max_fee_usd: e.target.value })}
                  />
                </div>
                <div>
                  <label className={labelClass}>Speed label</label>
                  <input
                    className={fieldClass}
                    value={tierForm.speed_label}
                    onChange={(e) => setTierForm({ ...tierForm, speed_label: e.target.value })}
                    placeholder="Priority"
                  />
                </div>
                <div>
                  <label className={labelClass}>ETA label</label>
                  <input
                    className={fieldClass}
                    value={tierForm.eta_label}
                    onChange={(e) => setTierForm({ ...tierForm, eta_label: e.target.value })}
                    placeholder="Instant internal"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className={labelClass}>Description</label>
                  <input
                    className={fieldClass}
                    value={tierForm.description}
                    onChange={(e) => setTierForm({ ...tierForm, description: e.target.value })}
                  />
                </div>
                <div>
                  <label className={labelClass}>Membership requirement</label>
                  <select
                    className={fieldClass}
                    value={tierForm.membership_tier}
                    onChange={(e) =>
                      setTierForm({
                        ...tierForm,
                        membership_tier: e.target.value as TierFormState['membership_tier'],
                        requires_membership: e.target.value !== 'any',
                      })
                    }
                  >
                    <option value="any">Any account</option>
                    <option value="plus">Plus (KYC / merchant)</option>
                    <option value="vip">VIP (paid Assistant)</option>
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Sort order</label>
                  <input
                    type="number"
                    step="1"
                    className={fieldClass}
                    value={tierForm.sort_order}
                    onChange={(e) => setTierForm({ ...tierForm, sort_order: e.target.value })}
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-300 pt-5">
                  <input
                    type="checkbox"
                    checked={tierForm.is_active}
                    onChange={(e) => setTierForm({ ...tierForm, is_active: e.target.checked })}
                  />
                  Active (listed to users)
                </label>
              </div>

              <div>
                <span className={labelClass}>Applies to</span>
                <div className="flex flex-wrap gap-2">
                  {['send', 'transfer', 'withdraw'].map((action) => (
                    <button
                      key={action}
                      type="button"
                      onClick={() => toggleAppliesTo(action)}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold capitalize border transition cursor-pointer ${
                        tierForm.applies_to.includes(action)
                          ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                          : 'bg-slate-950 text-slate-400 border-slate-800'
                      }`}
                    >
                      {action}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className={labelClass}>
                  Chain availability (none selected = all chains; or list ids)
                </span>
                <div className="flex flex-wrap gap-2 mb-2">
                  {NETWORKS.map((network) => {
                    const selected = tierForm.chainsText
                      .split(',')
                      .map((s) => s.trim().toLowerCase())
                      .filter(Boolean)
                      .includes(network.id.toLowerCase());
                    return (
                      <button
                        key={network.id}
                        type="button"
                        onClick={() => toggleChain(network.id)}
                        className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold border transition cursor-pointer ${
                          selected
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                            : 'bg-slate-950 text-slate-400 border-slate-800'
                        }`}
                      >
                        {network.name}
                      </button>
                    );
                  })}
                </div>
                <input
                  className={fieldClass}
                  value={tierForm.chainsText}
                  onChange={(e) => setTierForm({ ...tierForm, chainsText: e.target.value })}
                  placeholder="e.g. ethereum, bsc, tron, solana (blank = all chains)"
                />
              </div>

              {tierError && (
                <p className="text-[11px] text-rose-300 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" /> {tierError}
                </p>
              )}

              <button
                type="button"
                disabled={tierBusy !== null}
                onClick={() => void saveTier()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold disabled:opacity-60 cursor-pointer"
              >
                {tierBusy === 'save' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                Save fee type
              </button>
            </div>
          )}

          {feeLoading ? (
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-10 flex items-center justify-center gap-2 text-xs text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading fee types…
            </div>
          ) : tiers.length === 0 ? (
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-8 text-center text-xs text-slate-400">
              No fee types found. Add one to configure send, transfer and withdrawal fees.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {tiers.map((tier) => {
                const Icon = TIER_ICON[tier.id] || Receipt;
                return (
                  <div
                    key={`${tier.scope || 'internal'}-${tier.id}`}
                    className={`p-4 rounded-3xl bg-slate-900 border space-y-3 ${
                      tier.is_active
                        ? 'border-slate-800'
                        : 'border-slate-800/60 opacity-70'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 shrink-0">
                          <Icon className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <h4 className="text-sm font-bold text-white truncate">{tier.label}</h4>
                            <span className="text-[10px] font-mono text-slate-400">{tier.id}</span>
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/25 text-[9px] font-bold uppercase text-amber-300">
                              {tier.scope === 'external' ? 'external' : 'internal'}
                            </span>
                          </div>
                          <span className="block text-[10px] text-slate-400">
                            {tier.speed_label}
                            {tier.eta_label ? ` · ${tier.eta_label}` : ''}
                          </span>
                        </div>
                      </div>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${
                          tier.is_active
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {tier.is_active ? 'active' : 'off'}
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-400 leading-relaxed min-h-[32px]">
                      {tier.description || '—'}
                    </p>

                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      <div className="rounded-xl bg-slate-950/60 border border-slate-800 px-2.5 py-2">
                        <span className="block text-slate-400">Percent fee</span>
                        <span className="block font-mono font-bold text-white">
                          {tier.percent_fee}%
                        </span>
                      </div>
                      <div className="rounded-xl bg-slate-950/60 border border-slate-800 px-2.5 py-2">
                        <span className="block text-slate-400">Flat fee</span>
                        <span className="block font-mono font-bold text-white">
                          {formatUsdPrecise(tier.flat_fee_usd)}
                        </span>
                      </div>
                      <div className="rounded-xl bg-slate-950/60 border border-slate-800 px-2.5 py-2">
                        <span className="block text-slate-400">Minimum fee</span>
                        <span className="block font-mono font-bold text-white">
                          {formatUsdPrecise(tier.min_fee_usd)}
                        </span>
                      </div>
                      <div className="rounded-xl bg-slate-950/60 border border-slate-800 px-2.5 py-2">
                        <span className="block text-slate-400">Maximum fee</span>
                        <span className="block font-mono font-bold text-white">
                          {tier.max_fee_usd > 0 ? formatUsdPrecise(tier.max_fee_usd) : 'None'}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1 text-[10px] text-slate-400">
                      <div>
                        <span className="text-slate-500">Requires:</span>{' '}
                        {tier.membership_tier === 'any'
                          ? 'Any account'
                          : tier.membership_tier === 'plus'
                          ? 'Plus (KYC / merchant)'
                          : 'VIP (paid Assistant)'}
                      </div>
                      <div>
                        <span className="text-slate-500">Chains:</span>{' '}
                        {Array.isArray(tier.chain_availability) && tier.chain_availability.length
                          ? tier.chain_availability.join(', ')
                          : 'All chains'}
                      </div>
                      <div>
                        <span className="text-slate-500">Applies to:</span>{' '}
                        {Array.isArray(tier.applies_to) && tier.applies_to.length
                          ? tier.applies_to.join(', ')
                          : 'send, transfer, withdraw'}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setTierError(null);
                          setTierForm(tierToForm(tier));
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 hover:text-amber-300 text-[11px] font-semibold cursor-pointer"
                      >
                        <Edit2 className="w-3 h-3" /> Edit
                      </button>
                      {tier.id !== 'normal' && (
                        <button
                          type="button"
                          disabled={tierBusy !== null}
                          onClick={() => void deleteTier(tier)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 hover:bg-rose-500/20 text-[11px] font-semibold disabled:opacity-40 cursor-pointer"
                        >
                          {tierBusy ===
                          `delete-${tier.scope === 'external' ? 'external' : 'internal'}-${tier.id}` ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Trash2 className="w-3 h-3" />
                          )}
                          Delete
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
