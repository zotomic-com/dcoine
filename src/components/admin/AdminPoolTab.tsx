import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  Coins,
  Crown,
  Edit2,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  PoolAdminOverview,
  PoolBonusWinner,
  PoolConfig,
  PoolPosition,
  PoolSettings,
  PoolStatus,
  TokenItem,
} from '../../types';
import { NETWORKS, StorageService } from '../../services/storage';
import { PoolService } from '../../services/pools';
import { friendlyError } from '../../utils/friendlyError';

interface Notice {
  tone: 'ok' | 'err';
  text: string;
}

interface PoolFormState {
  id?: string;
  name: string;
  base_token_id: string;
  quote_token_id: string;
  status: PoolStatus;
  earning_rate_percent: string;
  earning_period: 'daily' | 'weekly' | 'monthly';
  min_stake_usd: string;
  max_stake_usd: string;
  min_duration_days: string;
  badge: string;
  rules_text: string;
  benefitsText: string;
  sort_order: string;
  is_active: boolean;
}

interface WinnerFormState {
  id?: string;
  display_name: string;
  amount: string;
  currency: string;
  pool_id: string;
  period_label: string;
  note: string;
  avatar_url: string;
  is_published: boolean;
  sort_order: string;
}

const STATUS_OPTIONS: Array<{ value: PoolStatus; label: string }> = [
  { value: 'active', label: 'Active' },
  { value: 'paused', label: 'Paused' },
  { value: 'coming_soon', label: 'Coming soon' },
  { value: 'ended', label: 'Ended' },
];

const SECTION_LABELS: Record<string, string> = {
  hero: 'Hero header',
  stats: 'Stats cards',
  pools: 'Pool cards',
  bonus: 'DC bonus & winners',
  howitworks: 'How it works',
  rules: 'Rules & FAQ',
  positions: 'User positions',
};

const emptyPool = (defaults?: Partial<PoolFormState>): PoolFormState => ({
  id: undefined,
  name: '',
  base_token_id: tokensDefault('base'),
  quote_token_id: tokensDefault('quote'),
  status: 'active',
  earning_rate_percent: '10',
  earning_period: 'monthly',
  min_stake_usd: '5',
  max_stake_usd: '0',
  min_duration_days: '7',
  badge: 'Active',
  rules_text: '',
  benefitsText: '',
  sort_order: '0',
  is_active: true,
  ...defaults,
});

function tokensDefault(_slot: 'base' | 'quote'): string {
  return '';
}

const emptyWinner = (defaults?: Partial<WinnerFormState>): WinnerFormState => ({
  id: undefined,
  display_name: '',
  amount: '0',
  currency: 'DC',
  pool_id: '',
  period_label: 'This cycle',
  note: '',
  avatar_url: '',
  is_published: true,
  sort_order: '0',
  ...defaults,
});

const fmtAmount = (value: number | null | undefined): string => {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
  return Number(value).toLocaleString('en-US', { maximumFractionDigits: 8 });
};

const fmtUsd = (value: number | null | undefined): string => {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
  const n = Number(value);
  if (n === 0) return '$0.00';
  if (Math.abs(n) < 0.01) return `$${n.toFixed(10).replace(/0+$/, '')}`;
  return `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const fmtDate = (value?: string | null): string => {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString();
};

const fieldClass =
  'w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500';
const labelClass = 'text-[11px] font-semibold text-slate-300 block mb-1';

export const AdminPoolTab: React.FC = () => {
  const tokens = useMemo<TokenItem[]>(() => StorageService.getTokens(), []);
  const [overview, setOverview] = useState<PoolAdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [tab, setTab] = useState<'pools' | 'positions' | 'bonus' | 'settings'>('pools');

  const [poolForm, setPoolForm] = useState<PoolFormState | null>(null);
  const [winnerForm, setWinnerForm] = useState<WinnerFormState | null>(null);
  const [poolErrors, setPoolErrors] = useState<string | null>(null);
  const [winnerError, setWinnerError] = useState<string | null>(null);

  const [distributePoolId, setDistributePoolId] = useState('');
  const [distributePercent, setDistributePercent] = useState('5');
  const [distributeNote, setDistributeNote] = useState('');

  const [settingsForm, setSettingsForm] = useState<PoolSettings>(() =>
    StorageService.getPoolSettings()
  );
  const [settingsInitialized, setSettingsInitialized] = useState(false);

  const [faqDraft, setFaqDraft] = useState({ question: '', answer: '' });

  const showNotice = (tone: Notice['tone'], text: string) => {
    setNotice({ tone, text });
    setTimeout(() => setNotice(null), 4500);
  };

  const refresh = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const data = await PoolService.adminOverview();
      if (data) {
        setOverview(data);
        setSettingsForm((prev) => {
          if (settingsInitialized) return prev;
          return StorageService.normalizePoolSettings(data.settings);
        });
        setSettingsInitialized(true);
      } else if (!overview) {
        showNotice('err', 'Could not load pools from the database. Sign in as admin and retry.');
      }
    } catch (err) {
      showNotice('err', friendlyError(err, 'Could not load pools.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settingsInitialized, overview]);

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pools = overview?.pools || [];
  const positions = overview?.positions || [];
  const winners = overview?.bonusWinners || [];
  const runningPositions = positions.filter((p) => p.status === 'running');

  const setSetting = <K extends keyof PoolSettings>(key: K, value: PoolSettings[K]) => {
    setSettingsForm((prev) => ({ ...prev, [key]: value }));
  };

  /* ----------------------------- pool CRUD ----------------------------- */

  const openNewPool = () => {
    setPoolErrors(null);
    setPoolForm(
      emptyPool({
        base_token_id: tokens[0]?.id || '',
        quote_token_id: tokens[1]?.id || '',
        sort_order: String(pools.length),
      })
    );
  };

  const openEditPool = (pool: PoolConfig) => {
    setPoolErrors(null);
    setPoolForm({
      id: pool.id,
      name: pool.name,
      base_token_id: pool.base_token_id,
      quote_token_id: pool.quote_token_id,
      status: pool.status,
      earning_rate_percent: String(pool.earning_rate_percent ?? 0),
      earning_period: pool.earning_period || 'monthly',
      min_stake_usd: String(pool.min_stake_usd ?? 5),
      max_stake_usd: String(pool.max_stake_usd ?? 0),
      min_duration_days: String(pool.min_duration_days ?? 7),
      badge: pool.badge || '',
      rules_text: pool.rules_text || '',
      benefitsText: Array.isArray(pool.benefits) ? pool.benefits.join('\n') : '',
      sort_order: String(pool.sort_order ?? 0),
      is_active: pool.is_active !== false,
    });
  };

  const savePool = async (form: PoolFormState) => {
    setPoolErrors(null);
    if (!form.name.trim()) {
      setPoolErrors('Give the pool a name.');
      return;
    }
    if (!form.base_token_id || !form.quote_token_id) {
      setPoolErrors('Choose both coins for the pair.');
      return;
    }
    if (form.base_token_id === form.quote_token_id) {
      setPoolErrors('The two coins in a pair must be different.');
      return;
    }
    setBusy(form.id ? `pool-save-${form.id}` : 'pool-create');
    try {
      const benefits = form.benefitsText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
      const result = await PoolService.adminSavePool({
        id: form.id,
        name: form.name.trim(),
        base_token_id: form.base_token_id,
        quote_token_id: form.quote_token_id,
        status: form.status,
        earning_rate_percent: Number(form.earning_rate_percent),
        earning_period: form.earning_period,
        min_stake_usd: Number(form.min_stake_usd || 0),
        max_stake_usd: Number(form.max_stake_usd || 0),
        min_duration_days: Number(form.min_duration_days || 0),
        badge: form.badge.trim(),
        rules_text: form.rules_text,
        benefits,
        sort_order: Number(form.sort_order || 0),
        is_active: form.is_active,
      });
      if (!result.success) {
        setPoolErrors(result.error || 'Could not save the pool.');
        return;
      }
      setPoolForm(null);
      showNotice('ok', 'Pool saved.');
      await refresh();
    } catch (err) {
      setPoolErrors(friendlyError(err, 'Could not save the pool.'));
    } finally {
      setBusy(null);
    }
  };

  const togglePoolActive = async (pool: PoolConfig) => {
    setBusy(`pool-toggle-${pool.id}`);
    try {
      const result = await PoolService.adminSavePool({
        id: pool.id,
        name: pool.name,
        base_token_id: pool.base_token_id,
        quote_token_id: pool.quote_token_id,
        status: pool.status,
        earning_rate_percent: pool.earning_rate_percent,
        earning_period: pool.earning_period,
        min_stake_usd: pool.min_stake_usd,
        max_stake_usd: pool.max_stake_usd,
        min_duration_days: pool.min_duration_days,
        badge: pool.badge,
        rules_text: pool.rules_text,
        benefits: pool.benefits || [],
        sort_order: pool.sort_order,
        is_active: !(pool.is_active !== false),
      });
      if (!result.success) {
        showNotice('err', result.error || 'Could not update the pool.');
        return;
      }
      await refresh();
    } catch (err) {
      showNotice('err', friendlyError(err, 'Could not update the pool.'));
    } finally {
      setBusy(null);
    }
  };

  const deletePool = async (pool: PoolConfig) => {
    if (!window.confirm(`Delete pool "${pool.name}"? This cannot be undone.`)) return;
    setBusy(`pool-delete-${pool.id}`);
    try {
      const result = await PoolService.adminDeletePool(pool.id);
      if (!result.success) {
        showNotice('err', result.error || 'Could not delete the pool.');
        return;
      }
      showNotice('ok', 'Pool deleted.');
      await refresh();
    } catch (err) {
      showNotice('err', friendlyError(err, 'Could not delete the pool.'));
    } finally {
      setBusy(null);
    }
  };

  const movePool = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= pools.length) return;
    const ordered = [...pools];
    [ordered[index], ordered[target]] = [ordered[target], ordered[index]];
    setBusy('pool-reorder');
    try {
      const result = await PoolService.adminReorderPools(ordered.map((p) => p.id));
      if (!result.success) {
        showNotice('err', result.error || 'Could not reorder the pools.');
        return;
      }
      await refresh();
    } catch (err) {
      showNotice('err', friendlyError(err, 'Could not reorder the pools.'));
    } finally {
      setBusy(null);
    }
  };

  /* -------------------------- profit distribution -------------------------- */

  const distributeProfit = async () => {
    if (!distributePoolId) {
      showNotice('err', 'Choose the pool to distribute profit for.');
      return;
    }
    const percent = Number(distributePercent);
    if (!Number.isFinite(percent) || percent <= 0) {
      showNotice('err', 'Enter a profit percentage above 0.');
      return;
    }
    if (
      !window.confirm(
        `Credit ${percent}% profit to every running position in this pool? This moves real balances.`
      )
    ) {
      return;
    }
    setBusy('distribute');
    try {
      const result = await PoolService.adminDistributeProfit(
        distributePoolId,
        percent,
        distributeNote
      );
      if (!result.success) {
        showNotice('err', result.error || 'Could not distribute profit.');
        return;
      }
      showNotice(
        'ok',
        `Distributed ${fmtUsd(result.total_usd || 0)} to ${result.positions_paid || 0} position(s).`
      );
      setDistributeNote('');
      await refresh();
    } catch (err) {
      showNotice('err', friendlyError(err, 'Could not distribute profit.'));
    } finally {
      setBusy(null);
    }
  };

  /* ----------------------------- bonus winners ----------------------------- */

  const saveWinner = async (form: WinnerFormState) => {
    setWinnerError(null);
    if (!form.display_name.trim()) {
      setWinnerError('Enter the winner name to publish.');
      return;
    }
    setBusy(form.id ? `winner-save-${form.id}` : 'winner-create');
    try {
      const result = await PoolService.adminSaveWinner({
        id: form.id,
        display_name: form.display_name.trim(),
        amount: Number(form.amount || 0),
        currency: form.currency.trim() || 'DC',
        pool_id: form.pool_id || null,
        period_label: form.period_label.trim(),
        note: form.note.trim(),
        avatar_url: form.avatar_url.trim(),
        is_published: form.is_published,
        sort_order: Number(form.sort_order || 0),
      });
      if (!result.success) {
        setWinnerError(result.error || 'Could not save that winner.');
        return;
      }
      setWinnerForm(null);
      showNotice('ok', 'Bonus winner saved.');
      await refresh();
    } catch (err) {
      setWinnerError(friendlyError(err, 'Could not save that winner.'));
    } finally {
      setBusy(null);
    }
  };

  const deleteWinner = async (winner: PoolBonusWinner) => {
    if (!window.confirm(`Delete bonus winner "${winner.display_name}"?`)) return;
    setBusy(`winner-delete-${winner.id}`);
    try {
      const result = await PoolService.adminDeleteWinner(winner.id);
      if (!result.success) {
        showNotice('err', result.error || 'Could not delete that winner.');
        return;
      }
      showNotice('ok', 'Bonus winner deleted.');
      await refresh();
    } catch (err) {
      showNotice('err', friendlyError(err, 'Could not delete that winner.'));
    } finally {
      setBusy(null);
    }
  };

  /* ------------------------------- settings ------------------------------- */

  const saveSettings = async () => {
    setBusy('settings-save');
    try {
      const payload: Partial<PoolSettings> = { ...settingsForm };
      const result = await PoolService.adminSaveSettings(payload);
      if ('success' in (result || {}) && result && result.success === false) {
        showNotice('err', result.error || 'Could not save the pool page settings.');
        return;
      }
      const serverSettings = (result as any)?.settings;
      StorageService.savePoolSettings(
        serverSettings && typeof serverSettings === 'object' ? serverSettings : payload
      );
      window.dispatchEvent(new CustomEvent('dcoine:content-updated'));
      setSettingsInitialized(false);
      showNotice('ok', 'Pool page settings saved.');
      await refresh();
    } catch (err) {
      showNotice('err', friendlyError(err, 'Could not save the pool page settings.'));
    } finally {
      setBusy(null);
    }
  };

  const moveLayout = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    const layout = [...settingsForm.pageLayout];
    if (target < 0 || target >= layout.length) return;
    [layout[index], layout[target]] = [layout[target], layout[index]];
    setSetting('pageLayout', layout);
  };

  const toggleLayoutSection = (key: string) => {
    const layout = [...settingsForm.pageLayout];
    if (layout.includes(key)) {
      if (layout.length <= 1) return;
      setSetting(
        'pageLayout',
        layout.filter((item) => item !== key)
      );
    } else {
      setSetting('pageLayout', [...layout, key]);
    }
  };

  const addFaq = () => {
    if (!faqDraft.question.trim() || !faqDraft.answer.trim()) return;
    setSetting('faq', [
      ...(settingsForm.faq || []),
      { question: faqDraft.question.trim(), answer: faqDraft.answer.trim() },
    ]);
    setFaqDraft({ question: '', answer: '' });
  };

  const removeFaq = (index: number) => {
    setSetting(
      'faq',
      (settingsForm.faq || []).filter((_, i) => i !== index)
    );
  };

  /* --------------------------------- render -------------------------------- */

  return (
    <div className="space-y-5 animate-fadeIn">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div>
          <h2 className="text-xl font-black text-white flex items-center gap-2">
            <Layers className="w-5 h-5 text-purple-400" />
            Liquidity Pools
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Manage paired-coin pools, joined users, profit distribution, DC bonus winners and the
            public page settings.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refresh(true)}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 hover:text-white text-xs font-semibold transition cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          Refresh
        </button>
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

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-xl w-fit max-w-full overflow-x-auto">
        {(
          [
            ['pools', `Pools (${pools.length})`],
            ['positions', `Joined users (${runningPositions.length})`],
            ['bonus', `Bonus & winners (${winners.length})`],
            ['settings', 'Page settings'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
              tab === id ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-10 flex items-center justify-center gap-2 text-xs text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading pools…
        </div>
      ) : (
        <>
          {/* =============================== POOLS =============================== */}
          {tab === 'pools' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-white">Pool configuration</h3>
                <button
                  type="button"
                  onClick={openNewPool}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add pool
                </button>
              </div>

              {/* Pool form */}
              {poolForm && (
                <div className="p-4 rounded-3xl bg-slate-900 border border-amber-500/30 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-white">
                      {poolForm.id ? 'Edit pool' : 'New liquidity pool'}
                    </h4>
                    <button
                      type="button"
                      onClick={() => setPoolForm(null)}
                      className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                      aria-label="Close pool form"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    <div>
                      <label className={labelClass}>Pool name *</label>
                      <input
                        className={fieldClass}
                        value={poolForm.name}
                        onChange={(e) => setPoolForm({ ...poolForm, name: e.target.value })}
                        placeholder="USDT / SDA Liquidity"
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Base coin *</label>
                      <select
                        className={fieldClass}
                        value={poolForm.base_token_id}
                        onChange={(e) => setPoolForm({ ...poolForm, base_token_id: e.target.value })}
                      >
                        <option value="">Select coin</option>
                        {tokens.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.symbol} — {t.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={labelClass}>Paired coin *</label>
                      <select
                        className={fieldClass}
                        value={poolForm.quote_token_id}
                        onChange={(e) =>
                          setPoolForm({ ...poolForm, quote_token_id: e.target.value })
                        }
                      >
                        <option value="">Select coin</option>
                        {tokens.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.symbol} — {t.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={labelClass}>Status / badge</label>
                      <select
                        className={fieldClass}
                        value={poolForm.status}
                        onChange={(e) =>
                          setPoolForm({ ...poolForm, status: e.target.value as PoolStatus })
                        }
                      >
                        {STATUS_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={labelClass}>Custom badge label</label>
                      <input
                        className={fieldClass}
                        value={poolForm.badge}
                        onChange={(e) => setPoolForm({ ...poolForm, badge: e.target.value })}
                        placeholder="Active / Coming soon / Hot"
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Earning rate %</label>
                      <input
                        type="number"
                        step="any"
                        className={fieldClass}
                        value={poolForm.earning_rate_percent}
                        onChange={(e) =>
                          setPoolForm({ ...poolForm, earning_rate_percent: e.target.value })
                        }
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Earning period</label>
                      <select
                        className={fieldClass}
                        value={poolForm.earning_period}
                        onChange={(e) =>
                          setPoolForm({
                            ...poolForm,
                            earning_period: e.target.value as PoolFormState['earning_period'],
                          })
                        }
                      >
                        <option value="daily">Per day</option>
                        <option value="weekly">Per week</option>
                        <option value="monthly">Per month</option>
                      </select>
                    </div>
                    <div>
                      <label className={labelClass}>Minimum deposit (USDT)</label>
                      <input
                        type="number"
                        step="any"
                        className={fieldClass}
                        value={poolForm.min_stake_usd}
                        onChange={(e) => setPoolForm({ ...poolForm, min_stake_usd: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Maximum deposit (USDT, 0 = no max)</label>
                      <input
                        type="number"
                        step="any"
                        className={fieldClass}
                        value={poolForm.max_stake_usd}
                        onChange={(e) => setPoolForm({ ...poolForm, max_stake_usd: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Minimum staking time (days)</label>
                      <input
                        type="number"
                        step="1"
                        className={fieldClass}
                        value={poolForm.min_duration_days}
                        onChange={(e) =>
                          setPoolForm({ ...poolForm, min_duration_days: e.target.value })
                        }
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Sort order</label>
                      <input
                        type="number"
                        step="1"
                        className={fieldClass}
                        value={poolForm.sort_order}
                        onChange={(e) => setPoolForm({ ...poolForm, sort_order: e.target.value })}
                      />
                    </div>
                    <label className="flex items-center gap-2 text-xs text-slate-300 pt-5">
                      <input
                        type="checkbox"
                        checked={poolForm.is_active}
                        onChange={(e) => setPoolForm({ ...poolForm, is_active: e.target.checked })}
                      />
                      Visible on the public pools page
                    </label>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    <div>
                      <label className={labelClass}>Rules</label>
                      <textarea
                        className={`${fieldClass} min-h-[96px]`}
                        value={poolForm.rules_text}
                        onChange={(e) => setPoolForm({ ...poolForm, rules_text: e.target.value })}
                        placeholder="Explain how this pool works, exits, rewards and risks…"
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Benefits (one per line)</label>
                      <textarea
                        className={`${fieldClass} min-h-[96px]`}
                        value={poolForm.benefitsText}
                        onChange={(e) => setPoolForm({ ...poolForm, benefitsText: e.target.value })}
                        placeholder={'Equal-value paired deposit\nProfit share every cycle'}
                      />
                    </div>
                  </div>

                  {poolErrors && (
                    <p className="text-[11px] text-rose-300 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5" /> {poolErrors}
                    </p>
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => void savePool(poolForm)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold disabled:opacity-60 cursor-pointer"
                    >
                      {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                      Save pool
                    </button>
                    <button
                      type="button"
                      onClick={() => setPoolForm(null)}
                      className="px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-300 text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {/* Pools list */}
              {pools.length === 0 ? (
                <div className="rounded-2xl bg-slate-900 border border-slate-800 p-8 text-center text-xs text-slate-400">
                  No pools configured yet. Use “Add pool” to publish the first one.
                </div>
              ) : (
                <div className="space-y-3">
                  {pools.map((pool, index) => (
                    <div
                      key={pool.id}
                      className="rounded-3xl bg-slate-900 border border-slate-800 p-4 space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="text-sm font-bold text-white truncate">{pool.name}</h4>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                                pool.status === 'active'
                                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                  : pool.status === 'coming_soon'
                                  ? 'bg-purple-500/15 text-purple-300 border-purple-500/30'
                                  : pool.status === 'paused'
                                  ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                  : 'bg-slate-800 text-slate-400 border-slate-700'
                              }`}
                            >
                              {pool.badge || pool.status.replace('_', ' ')}
                            </span>
                            {pool.is_active === false && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-rose-500/15 text-rose-300 border border-rose-500/30">
                                Hidden
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-400 font-mono mt-0.5">
                            {pool.pair_label || `${pool.base_symbol} / ${pool.quote_symbol}`} ·{' '}
                            {pool.earning_rate_percent}% per {pool.earning_period} · min{' '}
                            {fmtUsd(pool.min_stake_usd)} · {pool.min_duration_days}d lock
                          </p>
                          <p className="text-[10px] text-slate-500 font-mono mt-0.5">id: {pool.id}</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={index === 0 || busy !== null}
                            onClick={() => void movePool(index, -1)}
                            title="Move up"
                            className="p-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 hover:text-white disabled:opacity-40 cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={index === pools.length - 1 || busy !== null}
                            onClick={() => void movePool(index, 1)}
                            title="Move down"
                            className="p-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 hover:text-white disabled:opacity-40 cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void togglePoolActive(pool)}
                            disabled={busy !== null}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 hover:text-white text-[11px] font-semibold disabled:opacity-40 cursor-pointer"
                          >
                            {pool.is_active === false ? 'Show' : 'Hide'}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditPool(pool)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 hover:text-amber-300 text-[11px] font-semibold cursor-pointer"
                          >
                            <Edit2 className="w-3 h-3" /> Edit
                          </button>
                          <button
                            type="button"
                            disabled={busy !== null}
                            onClick={() => void deletePool(pool)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 hover:bg-rose-500/20 text-[11px] font-semibold disabled:opacity-40 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" /> Delete
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                        {[
                          ['Joined users', String(pool.joined_users ?? 0)],
                          ['Running positions', String(pool.running_positions ?? 0)],
                          ['Total staked', fmtUsd(pool.total_staked_usd ?? 0)],
                          ['Earnings paid', fmtUsd(pool.total_earnings_usd ?? 0)],
                        ].map(([label, value]) => (
                          <div
                            key={label}
                            className="rounded-xl bg-slate-950/60 border border-slate-800 px-2.5 py-2"
                          >
                            <span className="block text-slate-400">{label}</span>
                            <span className="block font-mono font-bold text-white mt-0.5">
                              {value}
                            </span>
                          </div>
                        ))}
                      </div>

                      {pool.rules_text && (
                        <details className="rounded-2xl bg-slate-950/60 border border-slate-800 px-3 py-2">
                          <summary className="text-[11px] font-semibold text-slate-300 cursor-pointer">
                            Rules & benefits
                          </summary>
                          <p className="text-[11px] text-slate-400 whitespace-pre-line mt-2 leading-relaxed">
                            {pool.rules_text}
                          </p>
                          {Array.isArray(pool.benefits) && pool.benefits.length > 0 && (
                            <ul className="mt-2 space-y-1 text-[11px] text-slate-300 list-disc pl-4">
                              {pool.benefits.map((b, i) => (
                                <li key={i}>{b}</li>
                              ))}
                            </ul>
                          )}
                        </details>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Profit distribution */}
              <div className="p-4 rounded-3xl bg-slate-900 border border-emerald-500/25 space-y-3">
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Coins className="w-4 h-4 text-emerald-400" />
                    Distribute pool profit
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Credit a percentage of each running position’s USDT value as pool profit. Paid in
                    the pool’s quote coin at the platform price; recorded in each user’s ledger.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label className={labelClass}>Pool</label>
                    <select
                      className={fieldClass}
                      value={distributePoolId}
                      onChange={(e) => setDistributePoolId(e.target.value)}
                    >
                      <option value="">Select pool</option>
                      {pools.map((pool) => (
                        <option key={pool.id} value={pool.id}>
                          {pool.name} ({pool.running_positions ?? 0} running)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={labelClass}>Profit %</label>
                    <input
                      type="number"
                      step="any"
                      className={fieldClass}
                      value={distributePercent}
                      onChange={(e) => setDistributePercent(e.target.value)}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={labelClass}>Note (optional)</label>
                    <div className="flex items-center gap-2">
                      <input
                        className={fieldClass}
                        value={distributeNote}
                        onChange={(e) => setDistributeNote(e.target.value)}
                        placeholder="Cycle profit"
                      />
                      <button
                        type="button"
                        disabled={busy !== null}
                        onClick={() => void distributeProfit()}
                        className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold disabled:opacity-60 cursor-pointer"
                      >
                        {busy === 'distribute' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Coins className="w-3.5 h-3.5" />
                        )}
                        Distribute
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ============================= POSITIONS ============================= */}
          {tab === 'positions' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-white">
                  Joined users & positions ({positions.length})
                </h3>
              </div>
              {positions.length === 0 ? (
                <div className="rounded-2xl bg-slate-900 border border-slate-800 p-8 text-center text-xs text-slate-400">
                  No user has joined a liquidity pool yet.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {positions.map((position: PoolPosition) => (
                    <div
                      key={position.id}
                      className="rounded-2xl bg-slate-900 border border-slate-800 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-white truncate">
                            {position.user_name || position.user_id || 'Unknown user'}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                              position.status === 'running'
                                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                : position.status === 'cancelled'
                                ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                                : 'bg-slate-800 text-slate-400 border-slate-700'
                            }`}
                          >
                            {position.status}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-400 font-mono mt-0.5 truncate">
                          {position.user_email || position.user_id} · {position.pool_name || position.pool_id}
                        </p>
                        <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                          {fmtAmount(position.base_amount)} {position.base_symbol || ''} +{' '}
                          {fmtAmount(position.quote_amount)} {position.quote_symbol || ''} ·{' '}
                          {fmtUsd(position.usd_value)}
                        </p>
                        <p className="text-[10px] text-slate-500 mt-0.5">
                          Started {fmtDate(position.started_at)}
                          {position.ended_at ? ` · closed ${fmtDate(position.ended_at)}` : ''}
                        </p>
                      </div>
                      <div className="text-left sm:text-right shrink-0">
                        <span className="block text-[10px] text-slate-400">Earnings</span>
                        <span className="block text-sm font-mono font-bold text-emerald-300">
                          +{fmtUsd(position.earnings_total)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* =============================== BONUS ============================== */}
          {tab === 'bonus' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Crown className="w-4 h-4 text-amber-400" />
                    DC bonus winners
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Published winners appear on the public pools page inside the DC bonus section.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setWinnerError(null);
                    setWinnerForm(
                      emptyWinner({ sort_order: String(winners.length), pool_id: pools[0]?.id || '' })
                    );
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add winner
                </button>
              </div>

              {winnerForm && (
                <div className="p-4 rounded-3xl bg-slate-900 border border-amber-500/30 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-white">
                      {winnerForm.id ? 'Edit winner' : 'New bonus winner'}
                    </h4>
                    <button
                      type="button"
                      onClick={() => setWinnerForm(null)}
                      className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                      aria-label="Close winner form"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className={labelClass}>Winner name *</label>
                      <input
                        className={fieldClass}
                        value={winnerForm.display_name}
                        onChange={(e) =>
                          setWinnerForm({ ...winnerForm, display_name: e.target.value })
                        }
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Reward amount</label>
                      <input
                        type="number"
                        step="any"
                        className={fieldClass}
                        value={winnerForm.amount}
                        onChange={(e) => setWinnerForm({ ...winnerForm, amount: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Currency</label>
                      <input
                        className={fieldClass}
                        value={winnerForm.currency}
                        onChange={(e) => setWinnerForm({ ...winnerForm, currency: e.target.value })}
                        placeholder="DC"
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Pool (optional)</label>
                      <select
                        className={fieldClass}
                        value={winnerForm.pool_id}
                        onChange={(e) => setWinnerForm({ ...winnerForm, pool_id: e.target.value })}
                      >
                        <option value="">Any pool</option>
                        {pools.map((pool) => (
                          <option key={pool.id} value={pool.id}>
                            {pool.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={labelClass}>Cycle / period label</label>
                      <input
                        className={fieldClass}
                        value={winnerForm.period_label}
                        onChange={(e) =>
                          setWinnerForm({ ...winnerForm, period_label: e.target.value })
                        }
                        placeholder="Week 1 · December"
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Sort order</label>
                      <input
                        type="number"
                        step="1"
                        className={fieldClass}
                        value={winnerForm.sort_order}
                        onChange={(e) =>
                          setWinnerForm({ ...winnerForm, sort_order: e.target.value })
                        }
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className={labelClass}>Avatar image URL</label>
                      <input
                        className={fieldClass}
                        value={winnerForm.avatar_url}
                        onChange={(e) =>
                          setWinnerForm({ ...winnerForm, avatar_url: e.target.value })
                        }
                        placeholder="https://…"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className={labelClass}>Note</label>
                      <input
                        className={fieldClass}
                        value={winnerForm.note}
                        onChange={(e) => setWinnerForm({ ...winnerForm, note: e.target.value })}
                      />
                    </div>
                    <label className="flex items-center gap-2 text-xs text-slate-300 pt-5">
                      <input
                        type="checkbox"
                        checked={winnerForm.is_published}
                        onChange={(e) =>
                          setWinnerForm({ ...winnerForm, is_published: e.target.checked })
                        }
                      />
                      Published on the public page
                    </label>
                  </div>
                  {winnerError && (
                    <p className="text-[11px] text-rose-300 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5" /> {winnerError}
                    </p>
                  )}
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => void saveWinner(winnerForm)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold disabled:opacity-60 cursor-pointer"
                  >
                    {busy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    Save winner
                  </button>
                </div>
              )}

              {winners.length === 0 ? (
                <div className="rounded-2xl bg-slate-900 border border-slate-800 p-8 text-center text-xs text-slate-400">
                  No bonus winners yet. Add a winner after a bonus cycle to publish it.
                </div>
              ) : (
                <div className="space-y-2">
                  {winners.map((winner) => (
                    <div
                      key={winner.id}
                      className="rounded-2xl bg-slate-900 border border-slate-800 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {winner.avatar_url ? (
                          <img
                            src={winner.avatar_url}
                            alt=""
                            className="w-10 h-10 rounded-full object-cover border border-amber-500/30 shrink-0"
                          />
                        ) : (
                          <span className="w-10 h-10 rounded-full bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-300 text-xs font-bold shrink-0">
                            {winner.display_name.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold text-white truncate">
                              {winner.display_name}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                                winner.is_published
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : 'bg-slate-800 text-slate-400'
                              }`}
                            >
                              {winner.is_published ? 'published' : 'hidden'}
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-400 truncate">
                            {[winner.pool_name, winner.period_label].filter(Boolean).join(' · ') || 'DC bonus'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-mono font-bold text-amber-300">
                          {fmtAmount(winner.amount)} {winner.currency}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setWinnerError(null);
                            setWinnerForm({
                              id: winner.id,
                              display_name: winner.display_name,
                              amount: String(winner.amount),
                              currency: winner.currency || 'DC',
                              pool_id: winner.pool_id || '',
                              period_label: winner.period_label || '',
                              note: winner.note || '',
                              avatar_url: winner.avatar_url || '',
                              is_published: winner.is_published !== false,
                              sort_order: String(winner.sort_order ?? 0),
                            });
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 hover:text-amber-300 text-[11px] font-semibold cursor-pointer"
                        >
                          <Edit2 className="w-3 h-3" /> Edit
                        </button>
                        <button
                          type="button"
                          disabled={busy !== null}
                          onClick={() => void deleteWinner(winner)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 hover:bg-rose-500/20 text-[11px] font-semibold disabled:opacity-40 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" /> Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="p-4 rounded-3xl bg-slate-900 border border-slate-800 space-y-2">
                <h4 className="text-xs font-bold text-white">Bonus pool amount & rules</h4>
                <p className="text-[11px] text-slate-400">
                  These content settings live in the Page settings tab. The bonus section can be
                  switched on or off there together with the reward amount, minimum qualifying
                  deposit and rules text.
                </p>
              </div>
            </div>
          )}

          {/* ============================== SETTINGS ============================ */}
          {tab === 'settings' && (
            <div className="space-y-4">
              <div className="p-4 rounded-3xl bg-slate-900 border border-slate-800 space-y-3">
                <h3 className="text-sm font-bold text-white">Visibility & header</h3>
                <div className="flex flex-wrap gap-4">
                  <label className="flex items-center gap-2 text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={settingsForm.enabled}
                      onChange={(e) => setSetting('enabled', e.target.checked)}
                    />
                    Pools page enabled
                  </label>
                  <label className="flex items-center gap-2 text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={settingsForm.bonusEnabled}
                      onChange={(e) => setSetting('bonusEnabled', e.target.checked)}
                    />
                    Show DC bonus section
                  </label>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={labelClass}>Page label (kicker)</label>
                    <input
                      className={fieldClass}
                      value={settingsForm.pageHeaderLabel}
                      onChange={(e) => setSetting('pageHeaderLabel', e.target.value)}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Page title</label>
                    <input
                      className={fieldClass}
                      value={settingsForm.pageHeaderTitle}
                      onChange={(e) => setSetting('pageHeaderTitle', e.target.value)}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={labelClass}>Hero badge</label>
                    <input
                      className={fieldClass}
                      value={settingsForm.heroBadge}
                      onChange={(e) => setSetting('heroBadge', e.target.value)}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Hero title</label>
                    <input
                      className={fieldClass}
                      value={settingsForm.heroTitle}
                      onChange={(e) => setSetting('heroTitle', e.target.value)}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Hero image URL</label>
                    <input
                      className={fieldClass}
                      value={settingsForm.heroImageUrl}
                      onChange={(e) => setSetting('heroImageUrl', e.target.value)}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Hero CTA label</label>
                    <input
                      className={fieldClass}
                      value={settingsForm.heroCtaLabel}
                      onChange={(e) => setSetting('heroCtaLabel', e.target.value)}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Hero CTA URL</label>
                    <input
                      className={fieldClass}
                      value={settingsForm.heroCtaUrl}
                      onChange={(e) => setSetting('heroCtaUrl', e.target.value)}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={labelClass}>Page subtitle / hero description</label>
                    <textarea
                      className={`${fieldClass} min-h-[70px]`}
                      value={settingsForm.pageHeaderSubtitle}
                      onChange={(e) => setSetting('pageHeaderSubtitle', e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-3xl bg-slate-900 border border-slate-800 space-y-3">
                <h3 className="text-sm font-bold text-white">DC bonus section</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className={labelClass}>Bonus title</label>
                    <input
                      className={fieldClass}
                      value={settingsForm.bonusTitle}
                      onChange={(e) => setSetting('bonusTitle', e.target.value)}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Bonus pool amount</label>
                    <input
                      className={fieldClass}
                      value={settingsForm.bonusAmount}
                      onChange={(e) => setSetting('bonusAmount', e.target.value)}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Currency</label>
                    <input
                      className={fieldClass}
                      value={settingsForm.bonusCurrency}
                      onChange={(e) => setSetting('bonusCurrency', e.target.value)}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Minimum qualifying deposit (USD)</label>
                    <input
                      type="number"
                      step="any"
                      className={fieldClass}
                      value={settingsForm.bonusMinimumStakeUsd}
                      onChange={(e) =>
                        setSetting('bonusMinimumStakeUsd', Number(e.target.value || 0))
                      }
                    />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-4">
                    <label className={labelClass}>Bonus rules</label>
                    <textarea
                      className={`${fieldClass} min-h-[80px]`}
                      value={settingsForm.bonusRulesText}
                      onChange={(e) => setSetting('bonusRulesText', e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-3xl bg-slate-900 border border-slate-800 space-y-3">
                <h3 className="text-sm font-bold text-white">How it works, rules & FAQ</h3>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  <div>
                    <label className={labelClass}>How it works title</label>
                    <input
                      className={fieldClass}
                      value={settingsForm.howItWorksTitle}
                      onChange={(e) => setSetting('howItWorksTitle', e.target.value)}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Rules title</label>
                    <input
                      className={fieldClass}
                      value={settingsForm.rulesTitle}
                      onChange={(e) => setSetting('rulesTitle', e.target.value)}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>How it works text</label>
                    <textarea
                      className={`${fieldClass} min-h-[90px]`}
                      value={settingsForm.howItWorksText}
                      onChange={(e) => setSetting('howItWorksText', e.target.value)}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Rules text</label>
                    <textarea
                      className={`${fieldClass} min-h-[90px]`}
                      value={settingsForm.rulesText}
                      onChange={(e) => setSetting('rulesText', e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <span className={labelClass}>FAQ items</span>
                  {(settingsForm.faq || []).length === 0 ? (
                    <p className="text-[11px] text-slate-500">No FAQ items yet.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {(settingsForm.faq || []).map((item, index) => (
                        <div
                          key={index}
                          className="flex items-start justify-between gap-2 rounded-xl bg-slate-950 border border-slate-800 px-3 py-2"
                        >
                          <div className="min-w-0">
                            <span className="block text-xs font-semibold text-white">
                              {item.question}
                            </span>
                            <span className="block text-[11px] text-slate-400">{item.answer}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeFaq(index)}
                            className="p-1 rounded-lg text-rose-300 hover:bg-rose-500/10 shrink-0 cursor-pointer"
                            title="Delete FAQ"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-[1fr_1.5fr_auto] gap-2">
                    <input
                      className={fieldClass}
                      placeholder="Question"
                      value={faqDraft.question}
                      onChange={(e) => setFaqDraft({ ...faqDraft, question: e.target.value })}
                    />
                    <input
                      className={fieldClass}
                      placeholder="Answer"
                      value={faqDraft.answer}
                      onChange={(e) => setFaqDraft({ ...faqDraft, answer: e.target.value })}
                    />
                    <button
                      type="button"
                      onClick={addFaq}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-300 hover:text-white text-xs font-semibold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add FAQ
                    </button>
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-3xl bg-slate-900 border border-slate-800 space-y-3">
                <h3 className="text-sm font-bold text-white">Page section order</h3>
                <p className="text-[11px] text-slate-400">
                  Toggle sections to show or hide them and move them up/down to reorder the public
                  page.
                </p>
                <div className="space-y-1.5">
                  {settingsForm.pageLayout.map((key, index) => (
                    <div
                      key={key}
                      className="flex items-center justify-between gap-2 rounded-xl bg-slate-950 border border-slate-800 px-3 py-2"
                    >
                      <span className="text-xs font-semibold text-white">
                        {SECTION_LABELS[key] || key}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveLayout(index, -1)}
                          disabled={index === 0}
                          title="Move up"
                          className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 disabled:opacity-40 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveLayout(index, 1)}
                          disabled={index === settingsForm.pageLayout.length - 1}
                          title="Move down"
                          className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 disabled:opacity-40 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleLayoutSection(key)}
                          className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                        >
                          Hide
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {Object.keys(SECTION_LABELS)
                    .filter((key) => !settingsForm.pageLayout.includes(key))
                    .map((key) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => toggleLayoutSection(key)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 hover:text-white text-[11px] font-semibold cursor-pointer"
                      >
                        <Plus className="w-3 h-3" /> {SECTION_LABELS[key]}
                      </button>
                    ))}
                </div>
              </div>

              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void saveSettings()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold disabled:opacity-60 cursor-pointer"
              >
                {busy === 'settings-save' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                Save page settings
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};
