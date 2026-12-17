import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Edit2,
  Loader2,
  Percent,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import type { FeeScope, FeeTier, FeeTierOverview } from '../../types';
import { NETWORKS } from '../../services/storage';
import { FeeService } from '../../services/fees';
import { friendlyError } from '../../utils/friendlyError';

interface TierFormState {
  scope: FeeScope;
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

const emptyTier = (sort: number, scope: FeeScope): TierFormState => ({
  scope,
  id: '',
  label: '',
  description: '',
  percent_fee: scope === 'external' ? '0.5' : '0.000001',
  flat_fee_usd: '0',
  min_fee_usd: scope === 'external' ? '0.10' : '0',
  max_fee_usd: '0',
  speed_label: scope === 'external' ? 'Standard' : 'Standard',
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
  scope: (tier.scope || 'internal') as FeeScope,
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

const tierScope = (tier: FeeTier): FeeScope => (tier.scope === 'external' ? 'external' : 'internal');

const formatUsd = (value: number | null | undefined): string => {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
  const n = Number(value);
  if (n === 0) return '$0';
  if (Math.abs(n) < 0.000001) {
    return `$${n.toFixed(12).replace(/0+$/, '').replace(/\.$/, '')}`;
  }
  return `$${n.toLocaleString('en-US', { maximumFractionDigits: 8 })}`;
};

const SCOPES: Array<{ id: FeeScope; title: string; subtitle: string }> = [
  {
    id: 'internal',
    title: 'Internal platform transfers',
    subtitle:
      'Dcoine account → Dcoine account (username, email, referral code, account ID). Current micro-percentage structure: Normal 0.000001%, Express 5×, VIP 0.5×.',
  },
  {
    id: 'external',
    title: 'External withdrawals',
    subtitle:
      'Third-party wallet, DEX or CEX withdrawal, or any other on-chain address. Previous commission structure: Normal 0.5% (min $0.10), Express 1% (min $0.50), VIP 0.2% (min $0.05).',
  },
];

const fieldClass =
  'w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500';
const labelClass = 'text-[11px] font-semibold text-slate-300 block mb-1';

export const AdminFeePolicyPanel: React.FC = () => {
  const [overview, setOverview] = useState<FeeTierOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [form, setForm] = useState<TierFormState | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const showNotice = (tone: 'ok' | 'err', text: string) => {
    setNotice({ tone, text });
    setTimeout(() => setNotice(null), 4500);
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await FeeService.adminOverview();
      if (data) setOverview(data);
      else showNotice('err', 'Could not load fee types. Sign in as admin and retry.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const tiers = overview?.tiers || [];
  const membership = overview?.membership || { vip: 0, plus: 0, standard: 0 };

  const saveTier = async () => {
    if (!form) return;
    setFormError(null);
    if (!form.label.trim()) {
      setFormError('Give the fee type a label.');
      return;
    }
    if (form.isNew && !form.id.trim()) {
      setFormError('Give the fee type an id (letters, numbers, underscore).');
      return;
    }
    setBusy('save');
    try {
      const payload = {
        scope: form.scope,
        id: form.id.trim().toLowerCase(),
        label: form.label.trim(),
        description: form.description.trim(),
        percent_fee: Number(form.percent_fee || 0),
        flat_fee_usd: Number(form.flat_fee_usd || 0),
        min_fee_usd: Number(form.min_fee_usd || 0),
        max_fee_usd: Number(form.max_fee_usd || 0),
        speed_label: form.speed_label.trim(),
        eta_label: form.eta_label.trim(),
        requires_membership: form.requires_membership,
        membership_tier: form.membership_tier,
        chain_availability: form.chainsText
          .split(',')
          .map((item) => item.trim().toLowerCase())
          .filter(Boolean),
        applies_to: form.applies_to,
        is_active: form.is_active,
        sort_order: Number(form.sort_order || 0),
      };
      const result = await FeeService.adminSaveTier(payload);
      if (!result) {
        setFormError('Could not save the fee type. Check your admin session.');
        return;
      }
      if (result.success === false) {
        setFormError(result.error || 'Could not save the fee type.');
        return;
      }
      setForm(null);
      showNotice('ok', `Fee type saved for ${form.scope} fees.`);
      await load();
    } catch (err) {
      setFormError(friendlyError(err, 'Could not save the fee type.'));
    } finally {
      setBusy(null);
    }
  };

  const deleteTier = async (tier: FeeTier) => {
    const scope = tierScope(tier);
    if (!window.confirm(`Delete ${scope} fee type "${tier.label}"?`)) return;
    setBusy(`delete-${scope}-${tier.id}`);
    try {
      const result = await FeeService.adminDeleteTier(tier.id, scope);
      if (!result || result.success === false) {
        showNotice('err', result?.error || 'Could not delete that fee type.');
        return;
      }
      showNotice('ok', 'Fee type deleted.');
      await load();
    } catch (err) {
      showNotice('err', friendlyError(err, 'Could not delete that fee type.'));
    } finally {
      setBusy(null);
    }
  };

  const toggleAppliesTo = (value: string) => {
    if (!form) return;
    setForm({
      ...form,
      applies_to: form.applies_to.includes(value)
        ? form.applies_to.filter((item) => item !== value)
        : [...form.applies_to, value],
    });
  };

  const toggleChain = (id: string) => {
    if (!form) return;
    const chains = form.chainsText
      .split(',')
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean);
    const exists = chains.includes(id.toLowerCase());
    const next = exists
      ? chains.filter((item) => item !== id.toLowerCase())
      : [...chains, id.toLowerCase()];
    setForm({ ...form, chainsText: next.join(', ') });
  };

  return (
    <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 shadow-xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Percent className="w-4 h-4 text-amber-400" />
            Fee Policy — Internal & External Structures
          </h3>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Fees are chosen by recipient type: Dcoine accounts use the internal structure; wallet
            addresses / DEX / CEX withdrawals use the external commission structure. Both are
            database-backed and editable here at any time.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-300 hover:text-white text-[11px] font-semibold cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {notice && (
        <div
          className={`p-2.5 rounded-xl border text-[11px] flex items-start gap-2 ${
            notice.tone === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          {notice.tone === 'ok' ? (
            <Check className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {(
          [
            ['vip', 'VIP accounts', membership.vip],
            ['plus', 'Plus accounts', membership.plus],
            ['standard', 'Standard accounts', membership.standard],
          ] as const
        ).map(([key, label, count]) => (
          <div
            key={key}
            className="rounded-xl bg-slate-950/60 border border-slate-800 px-3 py-2 text-[11px]"
          >
            <span className="block text-slate-400">{label}</span>
            <span className="block font-mono font-bold text-white text-base">{count}</span>
          </div>
        ))}
      </div>

      {form && (
        <div className="p-4 rounded-2xl bg-slate-950 border border-amber-500/30 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-white">
              {form.isNew
                ? `New ${form.scope} fee type`
                : `Edit ${form.scope} fee type: ${form.id}`}
            </h4>
            <button
              type="button"
              onClick={() => setForm(null)}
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
                value={form.scope}
                disabled={!form.isNew}
                onChange={(e) => {
                  const nextScope = e.target.value as FeeScope;
                  setForm({ ...emptyTier(Number(form.sort_order) || 0, nextScope), id: form.id, label: form.label, description: form.description });
                }}
              >
                <option value="internal">Internal — Dcoine user → Dcoine user</option>
                <option value="external">External — wallet / DEX / CEX withdrawal</option>
              </select>
            </div>
            <div>
              <label className={labelClass}>Id (normal, express, vip…)</label>
              <input
                className={fieldClass}
                value={form.id}
                disabled={!form.isNew}
                onChange={(e) => setForm({ ...form, id: e.target.value })}
                placeholder="express"
              />
            </div>
            <div>
              <label className={labelClass}>Label *</label>
              <input
                className={fieldClass}
                value={form.label}
                onChange={(e) => setForm({ ...form, label: e.target.value })}
                placeholder="Express"
              />
            </div>
            <div>
              <label className={labelClass}>Percent fee (%)</label>
              <input
                type="number"
                step="any"
                className={fieldClass}
                value={form.percent_fee}
                onChange={(e) => setForm({ ...form, percent_fee: e.target.value })}
              />
            </div>
            <div>
              <label className={labelClass}>Flat fee (USD)</label>
              <input
                type="number"
                step="any"
                className={fieldClass}
                value={form.flat_fee_usd}
                onChange={(e) => setForm({ ...form, flat_fee_usd: e.target.value })}
              />
            </div>
            <div>
              <label className={labelClass}>Minimum fee (USD)</label>
              <input
                type="number"
                step="any"
                className={fieldClass}
                value={form.min_fee_usd}
                onChange={(e) => setForm({ ...form, min_fee_usd: e.target.value })}
              />
            </div>
            <div>
              <label className={labelClass}>Maximum fee (USD, 0 = none)</label>
              <input
                type="number"
                step="any"
                className={fieldClass}
                value={form.max_fee_usd}
                onChange={(e) => setForm({ ...form, max_fee_usd: e.target.value })}
              />
            </div>
            <div>
              <label className={labelClass}>Speed label</label>
              <input
                className={fieldClass}
                value={form.speed_label}
                onChange={(e) => setForm({ ...form, speed_label: e.target.value })}
                placeholder="Priority"
              />
            </div>
            <div>
              <label className={labelClass}>ETA label</label>
              <input
                className={fieldClass}
                value={form.eta_label}
                onChange={(e) => setForm({ ...form, eta_label: e.target.value })}
                placeholder="Instant internal"
              />
            </div>
            <div className="sm:col-span-2">
              <label className={labelClass}>Description</label>
              <input
                className={fieldClass}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>
            <div>
              <label className={labelClass}>Membership requirement</label>
              <select
                className={fieldClass}
                value={form.membership_tier}
                onChange={(e) =>
                  setForm({
                    ...form,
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
                value={form.sort_order}
                onChange={(e) => setForm({ ...form, sort_order: e.target.value })}
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-300 pt-5">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
              />
              Active (offered to users)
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
                    form.applies_to.includes(action)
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
                const selected = form.chainsText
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
              value={form.chainsText}
              onChange={(e) => setForm({ ...form, chainsText: e.target.value })}
              placeholder="e.g. ethereum, bsc, tron, solana (blank = all chains)"
            />
          </div>

          {formError && (
            <p className="text-[11px] text-rose-300 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5" /> {formError}
            </p>
          )}

          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void saveTier()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold disabled:opacity-60 cursor-pointer"
          >
            {busy === 'save' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            Save fee type
          </button>
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl bg-slate-950 border border-slate-800 p-6 flex items-center justify-center gap-2 text-xs text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading fee types…
        </div>
      ) : (
        <div className="space-y-5">
          {SCOPES.map((scope) => {
            const scopeTiers = tiers.filter((tier) => tierScope(tier) === scope.id);
            return (
              <div key={scope.id} className="space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h4 className="text-xs font-bold text-white">
                      {scope.title}{' '}
                      <span className="font-mono text-[10px] text-slate-400">
                        ({scopeTiers.length})
                      </span>
                    </h4>
                    <p className="text-[10px] text-slate-400 mt-0.5 max-w-3xl">{scope.subtitle}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setFormError(null);
                      setForm(emptyTier(scopeTiers.length, scope.id));
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-bold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add {scope.id} fee type
                  </button>
                </div>

                {scopeTiers.length === 0 ? (
                  <div className="rounded-2xl bg-slate-950 border border-slate-800 p-5 text-center text-xs text-slate-400">
                    No {scope.id} fee types yet. Add one to configure this structure.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {scopeTiers.map((tier) => (
                      <div
                        key={`${scope.id}-${tier.id}`}
                        className="rounded-2xl bg-slate-950 border border-slate-800 px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold text-white">{tier.label}</span>
                            <span className="text-[10px] font-mono text-slate-400">
                              {scope.id}/{tier.id}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                                tier.is_active
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : 'bg-slate-800 text-slate-400'
                              }`}
                            >
                              {tier.is_active ? 'active' : 'off'}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            {tier.description || '—'}
                          </p>
                          <p className="text-[10px] text-slate-500 font-mono mt-1">
                            {tier.percent_fee}% + {formatUsd(tier.flat_fee_usd)} · min{' '}
                            {formatUsd(tier.min_fee_usd)} · max{' '}
                            {tier.max_fee_usd > 0 ? formatUsd(tier.max_fee_usd) : 'none'} ·{' '}
                            {tier.membership_tier === 'any'
                              ? 'Any account'
                              : tier.membership_tier === 'plus'
                              ? 'Plus (KYC / merchant)'
                              : 'VIP (paid Assistant)'}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setFormError(null);
                              setForm(tierToForm(tier));
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-amber-300 text-[11px] font-semibold cursor-pointer"
                          >
                            <Edit2 className="w-3 h-3" /> Edit
                          </button>
                          {tier.id !== 'normal' && (
                            <button
                              type="button"
                              disabled={busy !== null}
                              onClick={() => void deleteTier(tier)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 hover:bg-rose-500/20 text-[11px] font-semibold disabled:opacity-40 cursor-pointer"
                            >
                              {busy === `delete-${scope.id}-${tier.id}` ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Trash2 className="w-3 h-3" />
                              )}
                              Delete
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
