import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  ExternalLink,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  Users,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { MiningAssistantService } from '../../services/miningAssistant';
import { StorageService } from '../../services/storage';
import {
  MiningAssistantAdminOverview,
  MiningAssistantAdminSubscription,
  MiningAssistantPlan,
  MiningAssistantSettings,
} from '../../types';

const fmt = (value: number, digits = 2) =>
  Number(value || 0).toLocaleString('en-US', { maximumFractionDigits: digits });

const fmtDate = (iso?: string | null) => {
  if (!iso) return '—';
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
};

const emptyPlan = (): Partial<MiningAssistantPlan> => ({
  name: '',
  slug: '',
  description: '',
  duration_days: 7,
  first_price_usdt: 1,
  regular_price_usdt: 5,
  is_trial: false,
  is_active: true,
  badge: '',
  discount_percent: 0,
  sort_order: 10,
});

const statusBadge: Record<string, string> = {
  active: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  awaiting_payment: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  verifying: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  expired: 'bg-slate-800 text-slate-400 border-slate-700',
  rejected: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  cancelled: 'bg-slate-800 text-slate-400 border-slate-700',
};

export const AdminMiningAssistantTab: React.FC = () => {
  const [settings, setSettings] = useState<MiningAssistantSettings>(() =>
    StorageService.getMiningAssistantSettings()
  );
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsNotice, setSettingsNotice] = useState<string | null>(null);

  const [overview, setOverview] = useState<MiningAssistantAdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editingPlan, setEditingPlan] = useState<Partial<MiningAssistantPlan> | null>(null);
  const [planBusy, setPlanBusy] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const [deletingPlan, setDeletingPlan] = useState<MiningAssistantPlan | null>(null);

  const [selectedSub, setSelectedSub] = useState<MiningAssistantAdminSubscription | null>(null);
  const [subBusy, setSubBusy] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'pending' | 'other'>('all');
  const [copied, setCopied] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const data = await MiningAssistantService.adminOverview();
    if (!data) {
      setError(
        'Could not load assistant data. Make sure the latest database migration is applied and you are signed in as an admin.'
      );
    } else {
      setError(null);
      setOverview(data);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const saveSettings = () => {
    setSettingsSaving(true);
    setSettingsNotice(null);
    try {
      StorageService.saveMiningAssistantSettings(settings);
      setSettingsNotice('Assistant settings saved and published.');
      setTimeout(() => setSettingsNotice(null), 3000);
    } finally {
      setSettingsSaving(false);
    }
  };

  const copyText = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(value);
      setTimeout(() => setCopied(null), 1500);
    } catch {}
  };

  const savePlan = async () => {
    if (!editingPlan) return;
    setPlanBusy(true);
    setPlanError(null);
    try {
      const result = await MiningAssistantService.adminSavePlan({
        id: editingPlan.id,
        name: editingPlan.name,
        slug: editingPlan.slug,
        description: editingPlan.description,
        duration_days: Number(editingPlan.duration_days || 0),
        first_price_usdt: Number(editingPlan.first_price_usdt || 0),
        regular_price_usdt: Number(editingPlan.regular_price_usdt || 0),
        is_trial: Boolean(editingPlan.is_trial),
        is_active: editingPlan.is_active !== false,
        badge: editingPlan.badge || '',
        discount_percent: Number(editingPlan.discount_percent || 0),
        sort_order: Number(editingPlan.sort_order || 0),
      });
      if (!result.success) {
        setPlanError(result.error || 'Could not save the plan.');
        return;
      }
      setEditingPlan(null);
      await refresh();
    } finally {
      setPlanBusy(false);
    }
  };

  const removePlan = async () => {
    if (!deletingPlan) return;
    setPlanBusy(true);
    try {
      await MiningAssistantService.adminDeletePlan(deletingPlan.id);
      setDeletingPlan(null);
      await refresh();
    } finally {
      setPlanBusy(false);
    }
  };

  const review = async (
    sub: MiningAssistantAdminSubscription,
    status: 'active' | 'rejected'
  ) => {
    setSubBusy(true);
    try {
      const result = await MiningAssistantService.adminReviewPayment(
        sub.id,
        status,
        status === 'rejected' ? 'Rejected by admin after manual review.' : undefined
      );
      if (!result.success) {
        window.alert(result.error || 'Could not update this activation.');
        return;
      }
      setSelectedSub(null);
      await refresh();
    } finally {
      setSubBusy(false);
    }
  };

  const subscriptions = overview?.subscriptions || [];
  const stats = overview?.stats;

  const filtered = useMemo(() => {
    if (statusFilter === 'all') return subscriptions;
    if (statusFilter === 'active') return subscriptions.filter((s) => s.status === 'active');
    if (statusFilter === 'pending')
      return subscriptions.filter((s) => s.status === 'awaiting_payment' || s.status === 'verifying');
    return subscriptions.filter(
      (s) => !['active', 'awaiting_payment', 'verifying'].includes(s.status)
    );
  }, [subscriptions, statusFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-white flex items-center gap-2">
            <Bot className="w-5 h-5 text-purple-400" />
            Mining Assistant
          </h1>
          <p className="text-xs text-slate-400">
            Publish the assistant, manage price plans and review every activation.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refresh()}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-200 hover:border-amber-500/40 transition"
        >
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
          Refresh
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
          {error}
        </div>
      )}

      {/* Global publish toggle + branding / payment settings */}
      <div className="rounded-3xl bg-slate-900 border border-slate-800 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-2xl bg-slate-950 border border-slate-800">
          <div>
            <h2 className="text-sm font-bold text-white">Publish assistant globally</h2>
            <p className="text-[11px] text-slate-400">
              Off hides the assistant CTA, plans page and pricing everywhere on the site.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSettings((prev) => ({ ...prev, enabled: !prev.enabled }))}
            className={`relative inline-flex h-7 w-14 flex-shrink-0 items-center rounded-full transition ${
              settings.enabled ? 'bg-emerald-500' : 'bg-slate-700'
            }`}
            aria-pressed={settings.enabled}
            aria-label="Toggle mining assistant"
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                settings.enabled ? 'translate-x-8' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1">
            <span className="text-[11px] font-semibold text-slate-300">Headline</span>
            <input
              value={settings.headline}
              onChange={(e) => setSettings({ ...settings, headline: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] font-semibold text-slate-300">CTA button label</span>
            <input
              value={settings.ctaLabel}
              onChange={(e) => setSettings({ ...settings, ctaLabel: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
            />
          </label>
          <label className="space-y-1 sm:col-span-2">
            <span className="text-[11px] font-semibold text-slate-300">Tagline</span>
            <input
              value={settings.tagline}
              onChange={(e) => setSettings({ ...settings, tagline: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
            />
          </label>
          <label className="space-y-1 sm:col-span-2">
            <span className="text-[11px] font-semibold text-slate-300">
              USDT (BEP20) receiving address
            </span>
            <input
              value={settings.payAddress}
              onChange={(e) => setSettings({ ...settings, payAddress: e.target.value.trim() })}
              spellCheck={false}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-amber-300 focus:outline-none focus:border-amber-500"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] font-semibold text-slate-300">USDT contract (BEP20)</span>
            <input
              value={settings.tokenContract}
              onChange={(e) => setSettings({ ...settings, tokenContract: e.target.value.trim() })}
              spellCheck={false}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-slate-300 focus:outline-none focus:border-amber-500"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] font-semibold text-slate-300">Required confirmations</span>
            <input
              type="number"
              min={1}
              max={30}
              value={settings.minConfirmations}
              onChange={(e) =>
                setSettings({ ...settings, minConfirmations: Number(e.target.value) || 1 })
              }
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
            />
          </label>
          <label className="space-y-1 sm:col-span-2">
            <span className="text-[11px] font-semibold text-slate-300">Payment instructions</span>
            <textarea
              rows={3}
              value={settings.instructions}
              onChange={(e) => setSettings({ ...settings, instructions: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500 resize-y"
            />
          </label>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={saveSettings}
            disabled={settingsSaving}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 font-bold text-xs hover:from-amber-400 hover:to-yellow-300 transition disabled:opacity-60"
          >
            {settingsSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Save & publish settings
          </button>
          {settingsNotice && <span className="text-[11px] text-emerald-400">{settingsNotice}</span>}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        {[
          { label: 'Total', value: stats?.total_subscriptions ?? 0, icon: Users },
          { label: 'Active', value: stats?.active_subscriptions ?? 0, icon: CheckCircle2 },
          { label: 'Pending', value: stats?.pending_payments ?? 0, icon: Clock },
          { label: 'Trials', value: stats?.trial_activations ?? 0, icon: Crown },
          { label: 'Auto-claims', value: stats?.auto_claims ?? 0, icon: Zap },
          { label: 'Revenue', value: `$${fmt(stats?.revenue_usdt ?? 0)}`, icon: Wallet },
        ].map((item) => (
          <div key={item.label} className="p-3 rounded-2xl bg-slate-900 border border-slate-800">
            <item.icon className="w-4 h-4 text-amber-400 mb-1" />
            <div className="text-lg font-extrabold text-white leading-tight">{item.value}</div>
            <div className="text-[10px] text-slate-400">{item.label}</div>
          </div>
        ))}
      </div>

      {/* Plans */}
      <div className="rounded-3xl bg-slate-900 border border-slate-800 p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-white">Price plans</h2>
            <p className="text-[11px] text-slate-400">
              First purchase price applies once per plan; renewals use the regular price.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setPlanError(null);
              setEditingPlan(emptyPlan());
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400 transition"
          >
            <Plus className="w-3.5 h-3.5" />
            Add plan
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-[10px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="py-2 pr-3">Plan</th>
                <th className="py-2 pr-3">Duration</th>
                <th className="py-2 pr-3">First</th>
                <th className="py-2 pr-3">Regular</th>
                <th className="py-2 pr-3">State</th>
                <th className="py-2 pr-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {(overview?.plans || []).map((plan) => (
                <tr key={plan.id} className="border-t border-slate-800/80">
                  <td className="py-2.5 pr-3">
                    <div className="font-semibold text-white">{plan.name}</div>
                    <div className="text-[10px] text-slate-500">
                      {plan.slug}
                      {plan.badge ? ` · ${plan.badge}` : ''}
                      {plan.is_trial ? ' · trial' : ''}
                    </div>
                  </td>
                  <td className="py-2.5 pr-3 text-slate-300">{plan.duration_days}d</td>
                  <td className="py-2.5 pr-3 text-amber-300">
                    {Number(plan.first_price_usdt) === 0 ? 'Free' : `$${fmt(plan.first_price_usdt)}`}
                  </td>
                  <td className="py-2.5 pr-3 text-slate-200">${fmt(plan.regular_price_usdt)}</td>
                  <td className="py-2.5 pr-3">
                    <span
                      className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${
                        plan.is_active
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                          : 'bg-slate-800 text-slate-400 border-slate-700'
                      }`}
                    >
                      {plan.is_active ? 'Published' : 'Hidden'}
                    </span>
                  </td>
                  <td className="py-2.5 pr-1">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setPlanError(null);
                          setEditingPlan(plan);
                        }}
                        className="p-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 hover:text-amber-300"
                        title="Edit plan"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingPlan(plan)}
                        className="p-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 hover:text-rose-300"
                        title="Delete plan"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {!overview?.plans?.length && (
                <tr>
                  <td colSpan={6} className="py-4 text-center text-slate-500">
                    No plans yet. Add the trial and paid plans.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Activations */}
      <div className="rounded-3xl bg-slate-900 border border-slate-800 p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-white">User activations</h2>
            <p className="text-[11px] text-slate-400">
              Full details for every account that activated (or tried to activate) the assistant.
            </p>
          </div>
          <div className="flex gap-1">
            {(['all', 'active', 'pending', 'other'] as const).map((filter) => (
              <button
                key={filter}
                type="button"
                onClick={() => setStatusFilter(filter)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold capitalize transition ${
                  statusFilter === filter
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-950 border border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {filter}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-[10px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="py-2 pr-3">User</th>
                <th className="py-2 pr-3">Plan</th>
                <th className="py-2 pr-3">Paid</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3">Expires</th>
                <th className="py-2 pr-3">Claims</th>
                <th className="py-2 text-right">Details</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((sub) => (
                <tr key={sub.id} className="border-t border-slate-800/80">
                  <td className="py-2.5 pr-3">
                    <div className="font-semibold text-white">{sub.username || 'Unknown user'}</div>
                    <div className="text-[10px] text-slate-500">{sub.email || sub.user_id}</div>
                  </td>
                  <td className="py-2.5 pr-3 text-slate-300">
                    {sub.plan_name}
                    {sub.is_trial ? ' (trial)' : ''}
                  </td>
                  <td className="py-2.5 pr-3 text-amber-300">
                    ${fmt(sub.amount_received_usdt ?? sub.price_usdt)}
                  </td>
                  <td className="py-2.5 pr-3">
                    <span
                      className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold capitalize ${
                        statusBadge[sub.status] || statusBadge.expired
                      }`}
                    >
                      {sub.status.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="py-2.5 pr-3 text-slate-400">{fmtDate(sub.expires_at)}</td>
                  <td className="py-2.5 pr-3 text-slate-300">{sub.auto_claim_count || 0}</td>
                  <td className="py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => setSelectedSub(sub)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 hover:text-amber-300 text-[10px] font-semibold"
                    >
                      <ExternalLink className="w-3 h-3" />
                      Open
                    </button>
                  </td>
                </tr>
              ))}
              {!filtered.length && (
                <tr>
                  <td colSpan={7} className="py-4 text-center text-slate-500">
                    No activations in this view yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Plan editor */}
      {editingPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl bg-slate-900 border border-slate-800 p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Bot className="w-4 h-4 text-purple-400" />
                {editingPlan.id ? 'Edit plan' : 'New plan'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingPlan(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="col-span-2 space-y-1">
                <span className="text-[11px] font-semibold text-slate-300">Plan name</span>
                <input
                  value={editingPlan.name || ''}
                  onChange={(e) => setEditingPlan({ ...editingPlan, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-300">Slug (optional)</span>
                <input
                  value={editingPlan.slug || ''}
                  onChange={(e) => setEditingPlan({ ...editingPlan, slug: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-slate-300 focus:outline-none focus:border-amber-500"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-300">Duration (days)</span>
                <input
                  type="number"
                  min={1}
                  max={730}
                  value={editingPlan.duration_days ?? 7}
                  onChange={(e) =>
                    setEditingPlan({ ...editingPlan, duration_days: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-300">First price (USDT)</span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={editingPlan.first_price_usdt ?? 0}
                  onChange={(e) =>
                    setEditingPlan({ ...editingPlan, first_price_usdt: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-300">Regular price (USDT)</span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={editingPlan.regular_price_usdt ?? 0}
                  onChange={(e) =>
                    setEditingPlan({ ...editingPlan, regular_price_usdt: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-300">Badge</span>
                <input
                  value={editingPlan.badge || ''}
                  onChange={(e) => setEditingPlan({ ...editingPlan, badge: e.target.value })}
                  placeholder="Popular, Best value…"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-300">Sort order</span>
                <input
                  type="number"
                  value={editingPlan.sort_order ?? 0}
                  onChange={(e) =>
                    setEditingPlan({ ...editingPlan, sort_order: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </label>
              <label className="col-span-2 space-y-1">
                <span className="text-[11px] font-semibold text-slate-300">Description</span>
                <textarea
                  rows={3}
                  value={editingPlan.description || ''}
                  onChange={(e) => setEditingPlan({ ...editingPlan, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500 resize-y"
                />
              </label>
            </div>

            <div className="flex flex-wrap gap-4 pt-1">
              <label className="inline-flex items-center gap-2 text-[11px] text-slate-300">
                <input
                  type="checkbox"
                  checked={Boolean(editingPlan.is_trial)}
                  onChange={(e) => setEditingPlan({ ...editingPlan, is_trial: e.target.checked })}
                  className="h-3.5 w-3.5 accent-amber-500"
                />
                Lifetime free trial
              </label>
              <label className="inline-flex items-center gap-2 text-[11px] text-slate-300">
                <input
                  type="checkbox"
                  checked={editingPlan.is_active !== false}
                  onChange={(e) => setEditingPlan({ ...editingPlan, is_active: e.target.checked })}
                  className="h-3.5 w-3.5 accent-amber-500"
                />
                Published
              </label>
            </div>

            {planError && (
              <p className="text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl p-2">
                {planError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setEditingPlan(null)}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={savePlan}
                disabled={planBusy}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400 transition disabled:opacity-60"
              >
                {planBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                Save plan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirm */}
      {deletingPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-3xl bg-slate-900 border border-slate-800 p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">Delete "{deletingPlan.name}"?</h3>
            <p className="text-[11px] text-slate-400">
              Past activations keep their records. The plan disappears from the pricing page.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingPlan(null)}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={removePlan}
                disabled={planBusy}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 text-white font-bold text-xs hover:bg-rose-500 disabled:opacity-60"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Activation details */}
      {selectedSub && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl bg-slate-900 border border-slate-800 p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-bold text-white">Activation details</h3>
                <p className="text-[11px] text-slate-400">#{selectedSub.id}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSub(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800 space-y-1">
                <div className="text-[10px] uppercase text-slate-500 font-semibold">User</div>
                <div className="text-white font-bold">{selectedSub.username || 'Unknown'}</div>
                <div className="text-slate-400">{selectedSub.email || '—'}</div>
                <div className="text-[11px] text-slate-500">ID: {selectedSub.user_id}</div>
                <div className="text-[11px] text-slate-500">
                  Referral: {selectedSub.referral_code || '—'} · referred by{' '}
                  {selectedSub.referred_by || '—'}
                </div>
                <div className="text-[11px] text-slate-500">
                  KYC: {selectedSub.kyc_status || 'unverified'} · account{' '}
                  {selectedSub.account_status || 'active'}
                </div>
                <div className="text-[11px] text-slate-500">
                  Member since {fmtDate(selectedSub.member_since)}
                  {selectedSub.country ? ` · ${selectedSub.country}` : ''}
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800 space-y-1">
                <div className="text-[10px] uppercase text-slate-500 font-semibold">Wallet / balance</div>
                <div className="text-white font-bold break-all">
                  {selectedSub.wallet_address || 'No wallet address'}
                </div>
                <div className="text-[11px] text-slate-500">Network {selectedSub.wallet_network || '—'}</div>
                <div className="text-[11px] text-slate-400">
                  DCOIN balance: {fmt(selectedSub.dcoin_balance ?? 0, 4)} (locked{' '}
                  {fmt(selectedSub.dcoin_locked ?? 0, 4)})
                </div>
                <div className="text-[11px] text-slate-400">
                  Lifetime mined: {fmt(selectedSub.total_mined_lifetime ?? 0, 4)} DC
                </div>
                <div className="text-[11px] text-slate-400">
                  Mining now:{' '}
                  {selectedSub.mining_active && selectedSub.mining_end_time &&
                  new Date(selectedSub.mining_end_time).getTime() > Date.now()
                    ? 'Yes'
                    : 'Idle'}{' '}
                  · ends {fmtDate(selectedSub.mining_end_time)}
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800 space-y-1">
                <div className="text-[10px] uppercase text-slate-500 font-semibold">Plan & payment</div>
                <div className="text-white font-bold">
                  {selectedSub.plan_name} · {selectedSub.duration_days}d
                  {selectedSub.is_trial ? ' (free trial)' : ''}
                </div>
                <div className="text-slate-400">
                  Price ${fmt(selectedSub.price_usdt)} · received{' '}
                  ${fmt(selectedSub.amount_received_usdt ?? 0)}
                </div>
                <div className="text-[11px] text-slate-500">Token {selectedSub.token_symbol} on {selectedSub.chain}</div>
                <div className="text-[11px] text-slate-500 break-all">
                  Pay address: {selectedSub.pay_address || '—'}
                </div>
                <div className="text-[11px] text-slate-500 break-all">
                  Payer: {selectedSub.payer_address || '—'}
                </div>
                {selectedSub.tx_hash && (
                  <a
                    href={`https://bscscan.com/tx/${selectedSub.tx_hash}`}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="inline-flex items-center gap-1 text-[11px] text-sky-300 hover:text-sky-200 break-all"
                  >
                    <ExternalLink className="w-3 h-3 flex-shrink-0" />
                    {selectedSub.tx_hash}
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => copyText(selectedSub.tx_hash || '')}
                  className="inline-flex items-center gap-1 text-[10px] text-slate-400 hover:text-amber-300 mt-1"
                >
                  {copied === selectedSub.tx_hash ? <CheckCircle2 className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  Copy TX hash
                </button>
              </div>

              <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800 space-y-1">
                <div className="text-[10px] uppercase text-slate-500 font-semibold">Assistant</div>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold capitalize ${
                      statusBadge[selectedSub.status] || statusBadge.expired
                    }`}
                  >
                    {selectedSub.status.replace('_', ' ')}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {selectedSub.verified_by ? `verified by ${selectedSub.verified_by}` : 'not verified'}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400">Created {fmtDate(selectedSub.created_at)}</div>
                <div className="text-[11px] text-slate-400">Started {fmtDate(selectedSub.started_at)}</div>
                <div className="text-[11px] text-slate-400">Expires {fmtDate(selectedSub.expires_at)}</div>
                <div className="text-[11px] text-slate-400">
                  Auto-claims: {selectedSub.auto_claim_count || 0} (
                  {fmt(selectedSub.auto_claimed_total ?? 0, 4)} DC)
                </div>
                <div className="text-[11px] text-slate-500">
                  Last auto-claim {fmtDate(selectedSub.last_auto_claim_at)}
                </div>
                {selectedSub.rejection_reason && (
                  <div className="text-[11px] text-rose-300">{selectedSub.rejection_reason}</div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-800 pt-3">
              <button
                type="button"
                onClick={() => review(selectedSub, 'rejected')}
                disabled={subBusy}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-rose-500/30 text-rose-300 text-xs font-semibold hover:bg-rose-500/10 disabled:opacity-60"
              >
                Reject
              </button>
              <button
                type="button"
                onClick={() => review(selectedSub, 'active')}
                disabled={subBusy || selectedSub.status === 'active'}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold hover:bg-emerald-400 transition disabled:opacity-50"
              >
                {subBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                Approve & activate
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
