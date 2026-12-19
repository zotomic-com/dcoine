import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  Ban,
  Bot,
  CheckCircle2,
  Clock,
  Crown,
  DollarSign,
  Edit2,
  ExternalLink,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { MembershipBadge } from '../MembershipBadge';
import {
  MembershipService,
  cacheMembershipBadges,
} from '../../services/membership';
import type {
  MembershipAdminOverview,
  MembershipBadgeDefinition,
  MembershipBillingPeriod,
  MembershipPlan,
  MembershipPurchase,
  MembershipPurchaseStatus,
} from '../../types';

const fmtUsdt = (value: number) =>
  Number(value || 0).toLocaleString('en-US', {
    minimumFractionDigits: Number(value || 0) % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });

const fmtDate = (iso?: string | null) => {
  if (!iso) return '-';
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? '-'
    : d.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
};

const statusBadge: Record<string, string> = {
  active: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  awaiting_payment: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  verifying: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  expired: 'bg-slate-800 text-slate-400 border-slate-700',
  rejected: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  cancelled: 'bg-slate-800 text-slate-400 border-slate-700',
};

const ICON_OPTIONS = [
  { value: 'crown', label: 'Crown' },
  { value: 'star', label: 'Star' },
  { value: 'gem', label: 'Gem' },
  { value: 'user', label: 'User' },
  { value: 'sparkles', label: 'Sparkles' },
  { value: 'shield', label: 'Shield' },
];

type MembershipTab = 'plans' | 'badges' | 'purchases';

interface BadgeFormState {
  id?: string;
  name: string;
  slug: string;
  description: string;
  color: string;
  icon: string;
  sort_order: string;
  is_active: boolean;
}

interface PlanFormState {
  id?: string;
  name: string;
  slug: string;
  description: string;
  badge_slug: string;
  billing_period: MembershipBillingPeriod;
  duration_days: string;
  price_usdt: string;
  compare_at_price_usdt: string;
  assistant_days: string;
  badge_text: string;
  is_featured: boolean;
  is_active: boolean;
  sort_order: string;
}

const emptyBadgeForm = (): BadgeFormState => ({
  name: '',
  slug: '',
  description: '',
  color: '#f59e0b',
  icon: 'crown',
  sort_order: '10',
  is_active: true,
});

const badgeToForm = (badge: MembershipBadgeDefinition): BadgeFormState => ({
  id: badge.id,
  name: badge.name || '',
  slug: badge.slug || '',
  description: badge.description || '',
  color: badge.color || '#f59e0b',
  icon: badge.icon || 'crown',
  sort_order: String(badge.sort_order ?? 0),
  is_active: badge.is_active !== false,
});

const emptyPlanForm = (badgeSlug = 'vip'): PlanFormState => ({
  name: '',
  slug: '',
  description: '',
  badge_slug: badgeSlug,
  billing_period: 'monthly',
  duration_days: '30',
  price_usdt: '9.99',
  compare_at_price_usdt: '',
  assistant_days: '30',
  badge_text: '',
  is_featured: false,
  is_active: true,
  sort_order: '10',
});

const planToForm = (plan: MembershipPlan): PlanFormState => ({
  id: plan.id,
  name: plan.name || '',
  slug: plan.slug || '',
  description: plan.description || '',
  badge_slug: plan.badge_slug || 'vip',
  billing_period: plan.billing_period === 'yearly' ? 'yearly' : 'monthly',
  duration_days: String(plan.duration_days ?? 30),
  price_usdt: String(plan.price_usdt ?? 0),
  compare_at_price_usdt:
    plan.compare_at_price_usdt != null ? String(plan.compare_at_price_usdt) : '',
  assistant_days: String(plan.assistant_days ?? 0),
  badge_text: plan.badge_text || '',
  is_featured: Boolean(plan.is_featured),
  is_active: plan.is_active !== false,
  sort_order: String(plan.sort_order ?? 0),
});

export const AdminMembershipTab: React.FC = () => {
  const [overview, setOverview] = useState<MembershipAdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [tab, setTab] = useState<MembershipTab>('plans');

  const [editingBadge, setEditingBadge] = useState<BadgeFormState | null>(null);
  const [badgeBusy, setBadgeBusy] = useState(false);
  const [badgeError, setBadgeError] = useState<string | null>(null);

  const [editingPlan, setEditingPlan] = useState<PlanFormState | null>(null);
  const [planBusy, setPlanBusy] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);

  const [purchaseBusyId, setPurchaseBusyId] = useState<string | null>(null);
  const [purchaseFilter, setPurchaseFilter] = useState<'all' | 'pending' | 'active' | 'other'>(
    'all'
  );
  const [purchaseSearch, setPurchaseSearch] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await MembershipService.adminOverview();
      if (data) {
        setOverview(data);
        if (data.badges?.length) cacheMembershipBadges(data.badges);
        setError(null);
      } else {
        setError('Could not load membership data. Check your admin session and try again.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const badges = overview?.badges || [];
  const plans = overview?.plans || [];
  const purchases = overview?.purchases || [];
  const stats = overview?.stats;

  const activeBadges = useMemo(
    () => badges.filter((badge) => badge.is_active !== false),
    [badges]
  );

  const filteredPurchases = useMemo(() => {
    const q = purchaseSearch.trim().toLowerCase();
    return purchases.filter((row) => {
      if (purchaseFilter === 'pending') {
        if (row.status !== 'awaiting_payment' && row.status !== 'verifying') return false;
      } else if (purchaseFilter === 'active') {
        if (row.status !== 'active') return false;
      } else if (purchaseFilter === 'other') {
        if (row.status === 'awaiting_payment' || row.status === 'verifying' || row.status === 'active') {
          return false;
        }
      }
      if (!q) return true;
      const haystack = [
        row.username,
        row.email,
        row.plan_name,
        row.badge_slug,
        row.tx_hash,
        row.status,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [purchases, purchaseFilter, purchaseSearch]);

  const openNewBadge = () => {
    setBadgeError(null);
    setEditingBadge(emptyBadgeForm());
  };

  const handleSaveBadge = async () => {
    if (!editingBadge) return;
    setBadgeBusy(true);
    setBadgeError(null);
    try {
      const result = await MembershipService.adminSaveBadge({
        id: editingBadge.id,
        name: editingBadge.name.trim(),
        slug: editingBadge.slug.trim().toLowerCase(),
        description: editingBadge.description.trim(),
        color: editingBadge.color.trim(),
        icon: editingBadge.icon,
        sort_order: Number(editingBadge.sort_order) || 0,
        is_active: editingBadge.is_active,
      } as MembershipBadgeDefinition);
      if (!result.success) {
        setBadgeError(result.error || 'Could not save the badge.');
        return;
      }
      setEditingBadge(null);
      setNotice({ tone: 'ok', text: 'Badge settings saved.' });
      await load();
    } finally {
      setBadgeBusy(false);
    }
  };

  const handleDeleteBadge = async (badge: MembershipBadgeDefinition) => {
    if (!badge.id) return;
    if (!window.confirm(`Delete the "${badge.name}" badge? Members on this badge move to Free.`)) {
      return;
    }
    const result = await MembershipService.adminDeleteBadge(badge.id);
    if (!result.success) {
      setNotice({ tone: 'err', text: result.error || 'Could not delete the badge.' });
      return;
    }
    setNotice({ tone: 'ok', text: `Badge "${badge.name}" deleted.` });
    await load();
  };

  const openNewPlan = () => {
    setPlanError(null);
    const defaultBadge =
      activeBadges.find((badge) => badge.slug !== 'free')?.slug ||
      activeBadges[0]?.slug ||
      'vip';
    setEditingPlan(emptyPlanForm(defaultBadge));
  };

  const handleSavePlan = async () => {
    if (!editingPlan) return;
    setPlanBusy(true);
    setPlanError(null);
    try {
      const result = await MembershipService.adminSavePlan({
        id: editingPlan.id,
        name: editingPlan.name.trim(),
        slug: editingPlan.slug.trim().toLowerCase(),
        description: editingPlan.description.trim(),
        badge_slug: editingPlan.badge_slug,
        billing_period: editingPlan.billing_period,
        duration_days: Number(editingPlan.duration_days) || 0,
        price_usdt: Number(editingPlan.price_usdt) || 0,
        compare_at_price_usdt:
          editingPlan.compare_at_price_usdt.trim() === ''
            ? null
            : Number(editingPlan.compare_at_price_usdt) || 0,
        assistant_days: Number(editingPlan.assistant_days) || 0,
        badge_text: editingPlan.badge_text.trim(),
        is_featured: editingPlan.is_featured,
        is_active: editingPlan.is_active,
        sort_order: Number(editingPlan.sort_order) || 0,
      } as unknown as MembershipPlan);
      if (!result.success) {
        setPlanError(result.error || 'Could not save the plan.');
        return;
      }
      setEditingPlan(null);
      setNotice({ tone: 'ok', text: 'Membership plan saved.' });
      await load();
    } finally {
      setPlanBusy(false);
    }
  };

  const handleDeletePlan = async (plan: MembershipPlan) => {
    if (
      !window.confirm(
        `Delete the "${plan.name}" plan? Existing membership purchases keep their history.`
      )
    ) {
      return;
    }
    const result = await MembershipService.adminDeletePlan(plan.id);
    if (!result.success) {
      setNotice({ tone: 'err', text: result.error || 'Could not delete the plan.' });
      return;
    }
    setNotice({ tone: 'ok', text: `Plan "${plan.name}" deleted.` });
    await load();
  };

  const handleReviewPurchase = async (
    purchase: MembershipPurchase,
    status: Exclude<MembershipPurchaseStatus, 'awaiting_payment' | 'verifying'>
  ) => {
    let reason = '';
    if (status === 'rejected') {
      const input = window.prompt(
        `Reason for rejecting ${purchase.plan_name} (${purchase.username || purchase.user_id}):`,
        ''
      );
      if (input === null) return;
      reason = input.trim();
      if (!reason) {
        setNotice({ tone: 'err', text: 'Enter a reason when rejecting a membership payment.' });
        return;
      }
    }
    const label =
      status === 'active'
        ? 'activate this membership and grant its Mining Assistant days'
        : `mark this purchase as ${status}`;
    if (!window.confirm(`Are you sure you want to ${label}?`)) return;

    setPurchaseBusyId(purchase.id);
    setNotice(null);
    try {
      const result = await MembershipService.adminReviewPurchase(purchase.id, status, reason);
      if (!result.success) {
        setNotice({ tone: 'err', text: result.error || 'Could not update the purchase.' });
        return;
      }
      setNotice({
        tone: 'ok',
        text:
          status === 'active'
            ? `Membership activated for ${purchase.username || purchase.email || 'the member'}.`
            : `Purchase marked as ${status}.`,
      });
      await load();
    } finally {
      setPurchaseBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-amber-400">
            <Sparkles className="w-3 h-3" />
            Membership Program
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
            Membership Badges, Plans &amp; Purchases
          </h1>
          <p className="text-xs text-slate-400 mt-1 max-w-2xl">
            Manage badge tiers, monthly/yearly plan cards, Mining Assistant day grants and member
            payment verification from one place.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-amber-500/40 text-xs font-semibold text-slate-200 transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => (tab === 'badges' ? openNewBadge() : tab === 'plans' ? openNewPlan() : setTab('plans'))}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 hover:from-amber-400 hover:to-yellow-300 text-slate-950 text-xs font-extrabold transition"
          >
            <Plus className="w-4 h-4" />
            {tab === 'badges' ? 'Add Badge' : tab === 'plans' ? 'Add Plan' : 'Manage Plans'}
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`flex items-start gap-2 p-3 rounded-2xl border text-xs ${
            notice.tone === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          <span className="flex-1">{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="opacity-70 hover:opacity-100"
            aria-label="Dismiss message"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 text-rose-300 text-xs">
          {error}
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          {
            label: 'Total purchases',
            value: stats?.total_purchases ?? 0,
            icon: BadgeCheck,
            color: 'text-amber-400',
          },
          {
            label: 'Active members',
            value: stats?.active_members ?? 0,
            icon: Users,
            color: 'text-emerald-400',
          },
          {
            label: 'Pending payments',
            value: stats?.pending_payments ?? 0,
            icon: Clock,
            color: 'text-sky-400',
          },
          {
            label: 'Membership revenue',
            value: `$${fmtUsdt(Number(stats?.revenue_usdt || 0))}`,
            icon: DollarSign,
            color: 'text-amber-300',
          },
          {
            label: 'Assistant days active',
            value: stats?.assistant_days_active ?? 0,
            icon: Bot,
            color: 'text-purple-400',
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  {card.label}
                </span>
                <Icon className={`w-4 h-4 ${card.color}`} />
              </div>
              <div className="text-xl font-extrabold text-white">{card.value}</div>
            </div>
          );
        })}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'plans', label: `Plans (${plans.length})`, icon: TrendingUp },
            { id: 'badges', label: `Badges (${badges.length})`, icon: Crown },
            { id: 'purchases', label: `Purchases (${purchases.length})`, icon: BadgeCheck },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
                tab === item.id
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {loading && !overview ? (
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-10 flex items-center justify-center gap-2 text-xs text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin" />
          Loading membership management...
        </div>
      ) : null}

      {/* Badges */}
      {tab === 'badges' && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-white">Badge Settings</h2>
              <p className="text-[11px] text-slate-400">
                Free is the default tier and cannot be renamed to another slug or disabled. Custom
                badges can be added for new membership tiers.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {badges.map((badge) => (
              <div
                key={badge.slug}
                className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-8 h-8 rounded-xl flex items-center justify-center border flex-shrink-0"
                      style={{
                        color: badge.color,
                        borderColor: `${badge.color}55`,
                        backgroundColor: `${badge.color}1f`,
                      }}
                    >
                      <Crown className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <MembershipBadge slug={badge.slug} size="sm" />
                        <span className="text-[10px] font-mono text-slate-500">{badge.slug}</span>
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        Sort # {badge.sort_order ?? 0}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`text-[9px] font-bold uppercase px-2 py-0.5 rounded-full border flex-shrink-0 ${
                      badge.is_active !== false
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        : 'bg-slate-800 text-slate-400 border-slate-700'
                    }`}
                  >
                    {badge.is_active !== false ? 'Active' : 'Hidden'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed min-h-[32px]">
                  {badge.description || 'No description yet.'}
                </p>
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-800/70">
                  <span className="text-[10px] text-slate-500">
                    Icon: {badge.icon || 'crown'} · Color: {badge.color || '#f59e0b'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setBadgeError(null);
                        setEditingBadge(badgeToForm(badge));
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 hover:border-amber-500/40 text-[11px] font-semibold text-slate-200 transition"
                    >
                      <Edit2 className="w-3 h-3" />
                      Edit
                    </button>
                    {badge.slug !== 'free' && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteBadge(badge)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/30 hover:bg-rose-500/20 text-[11px] font-semibold text-rose-300 transition"
                      >
                        <Trash2 className="w-3 h-3" />
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
            {badges.length === 0 && (
              <div className="md:col-span-2 rounded-2xl bg-slate-900 border border-slate-800 p-8 text-center text-xs text-slate-400">
                No membership badges configured.
              </div>
            )}
          </div>
        </section>
      )}

      {/* Plans */}
      {tab === 'plans' && (
        <section className="space-y-3">
          <div>
            <h2 className="text-sm font-bold text-white">Plan Cards</h2>
            <p className="text-[11px] text-slate-400">
              Configure monthly and yearly fees, membership duration and how many days of Mining
              Assistant access each plan grants.
            </p>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {plans.map((plan) => (
              <div
                key={plan.id}
                className={`rounded-2xl bg-slate-900 border p-4 space-y-3 ${
                  plan.is_featured ? 'border-amber-500/40' : 'border-slate-800'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <MembershipBadge slug={plan.badge_slug} size="xs" />
                      {plan.is_featured && (
                        <span className="text-[9px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-amber-500 text-slate-950">
                          Featured
                        </span>
                      )}
                      <span
                        className={`text-[9px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                          plan.is_active !== false
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                            : 'bg-slate-800 text-slate-400 border-slate-700'
                        }`}
                      >
                        {plan.is_active !== false ? 'Active' : 'Hidden'}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-white">{plan.name}</h3>
                    <div className="text-[10px] text-slate-500 font-mono">
                      {plan.slug} · sort #{plan.sort_order ?? 0}
                    </div>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <div className="text-lg font-extrabold text-white">
                      ${fmtUsdt(Number(plan.price_usdt || 0))}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {plan.billing_period} · {plan.duration_days} days
                    </div>
                  </div>
                </div>

                <p className="text-[11px] text-slate-400 leading-relaxed">
                  {plan.description || 'No plan description.'}
                </p>

                <div className="flex flex-wrap items-center gap-2 text-[10px]">
                  <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-purple-500/10 border border-purple-500/30 text-purple-200 font-semibold">
                    <Bot className="w-3 h-3" />
                    {Number(plan.assistant_days || 0)} assistant days
                  </span>
                  {plan.compare_at_price_usdt != null && Number(plan.compare_at_price_usdt) > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-400">
                      Compare at ${fmtUsdt(Number(plan.compare_at_price_usdt))}
                    </span>
                  )}
                  {plan.badge_text && (
                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-950 border border-slate-800 text-amber-300 font-semibold">
                      {plan.badge_text}
                    </span>
                  )}
                  <span className="text-slate-500">
                    {plan.active_purchases ?? 0} active · {plan.total_purchases ?? 0} total
                  </span>
                </div>

                <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-slate-800/70">
                  <button
                    type="button"
                    onClick={() => {
                      setPlanError(null);
                      setEditingPlan(planToForm(plan));
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 hover:border-amber-500/40 text-[11px] font-semibold text-slate-200 transition"
                  >
                    <Edit2 className="w-3 h-3" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeletePlan(plan)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/30 hover:bg-rose-500/20 text-[11px] font-semibold text-rose-300 transition"
                  >
                    <Trash2 className="w-3 h-3" />
                    Delete
                  </button>
                </div>
              </div>
            ))}
            {plans.length === 0 && (
              <div className="lg:col-span-2 rounded-2xl bg-slate-900 border border-slate-800 p-8 text-center text-xs text-slate-400">
                No membership plans yet. Add a plan card to start selling memberships.
              </div>
            )}
          </div>
        </section>
      )}

      {/* Purchases */}
      {tab === 'purchases' && (
        <section className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-white">Membership Purchases</h2>
              <p className="text-[11px] text-slate-400">
                Review payment submissions. Activating a purchase assigns its badge, extends the
                membership expiry and grants its Mining Assistant days.
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={purchaseSearch}
                onChange={(event) => setPurchaseSearch(event.target.value)}
                placeholder="Search user, plan, tx..."
                className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'pending', label: 'Pending' },
                { id: 'active', label: 'Active' },
                { id: 'other', label: 'Rejected / expired' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setPurchaseFilter(item.id)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold border transition ${
                  purchaseFilter === item.id
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                    : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950/70 border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-bold">Member</th>
                    <th className="px-4 py-3 font-bold">Plan / Badge</th>
                    <th className="px-4 py-3 font-bold">Payment</th>
                    <th className="px-4 py-3 font-bold">Status</th>
                    <th className="px-4 py-3 font-bold">Dates</th>
                    <th className="px-4 py-3 font-bold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {filteredPurchases.map((row) => {
                    const busy = purchaseBusyId === row.id;
                    const isActive = row.status === 'active';
                    return (
                      <tr key={row.id} className="hover:bg-slate-800/30 align-top">
                        <td className="px-4 py-3">
                          <div className="font-bold text-white">
                            {row.username || row.user_id || 'Unknown user'}
                          </div>
                          <div className="text-[10px] text-slate-400">{row.email || '-'}</div>
                          <div className="text-[10px] text-slate-600 font-mono mt-0.5">
                            {row.user_id}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-100">{row.plan_name}</div>
                          <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                            <MembershipBadge slug={row.badge_slug} size="xs" showIcon={false} />
                            <span className="text-[10px] text-slate-500">
                              {row.billing_period} · {row.duration_days}d
                            </span>
                          </div>
                          <div className="text-[10px] text-purple-300 mt-1 inline-flex items-center gap-1">
                            <Bot className="w-3 h-3" />
                            {row.assistant_days} assistant days
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-mono font-bold text-amber-300">
                            ${fmtUsdt(Number(row.price_usdt || 0))}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            Received:{' '}
                            {row.amount_received_usdt != null
                              ? `$${fmtUsdt(Number(row.amount_received_usdt))}`
                              : '-'}
                          </div>
                          {row.tx_hash && (
                            <a
                              href={`https://bscscan.com/tx/${row.tx_hash}`}
                              target="_blank"
                              rel="noreferrer noopener"
                              className="inline-flex items-center gap-1 text-[10px] font-mono text-sky-300 hover:underline mt-1 max-w-[150px]"
                              title={row.tx_hash}
                            >
                              <span className="truncate">{row.tx_hash}</span>
                              <ExternalLink className="w-2.5 h-2.5 flex-shrink-0" />
                            </a>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex text-[9px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                              statusBadge[row.status] || statusBadge.expired
                            }`}
                          >
                            {row.status.replace('_', ' ')}
                          </span>
                          {row.rejection_reason && (
                            <div className="text-[10px] text-rose-300 mt-1 max-w-[180px]">
                              {row.rejection_reason}
                            </div>
                          )}
                          {row.verified_by && (
                            <div className="text-[10px] text-slate-500 mt-1">
                              By: {row.verified_by}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-[10px] text-slate-400 space-y-1">
                          <div>
                            <span className="text-slate-500">Created:</span> {fmtDate(row.created_at)}
                          </div>
                          <div>
                            <span className="text-slate-500">Started:</span>{' '}
                            {fmtDate(row.started_at)}
                          </div>
                          <div>
                            <span className="text-slate-500">Expires:</span>{' '}
                            {fmtDate(row.expires_at)}
                          </div>
                          {row.assistant_until && (
                            <div className="text-purple-300">
                              Assistant until {fmtDate(row.assistant_until)}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-col items-end gap-1.5 min-w-[140px]">
                            {busy ? (
                              <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                            ) : (
                              <>
                                {!isActive && (
                                  <button
                                    type="button"
                                    onClick={() => void handleReviewPurchase(row, 'active')}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/25 text-[10px] font-bold transition"
                                    title="Activate membership and grant assistant days"
                                  >
                                    <CheckCircle2 className="w-3 h-3" />
                                    Activate
                                  </button>
                                )}
                                {!isActive && row.status !== 'rejected' && (
                                  <button
                                    type="button"
                                    onClick={() => void handleReviewPurchase(row, 'rejected')}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 hover:bg-rose-500/20 text-[10px] font-semibold transition"
                                  >
                                    <Ban className="w-3 h-3" />
                                    Reject
                                  </button>
                                )}
                                {!isActive && row.status !== 'cancelled' && (
                                  <button
                                    type="button"
                                    onClick={() => void handleReviewPurchase(row, 'cancelled')}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 hover:border-slate-600 text-[10px] font-semibold transition"
                                  >
                                    <X className="w-3 h-3" />
                                    Cancel
                                  </button>
                                )}
                                {isActive && (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-300">
                                    <ShieldCheck className="w-3.5 h-3.5" />
                                    Membership active
                                  </span>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredPurchases.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                        No membership purchases match this view.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* Badge modal */}
      {editingBadge && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-3xl bg-slate-900 border border-slate-800 shadow-2xl p-5 space-y-4 my-8">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-white">
                  {editingBadge.id ? 'Edit Badge' : 'Add Badge'}
                </h3>
                <p className="text-[11px] text-slate-400">
                  Badges appear on member profiles, the header, sidebar and membership plans.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingBadge(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                aria-label="Close badge modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {badgeError && (
              <div className="p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-300 text-xs">
                {badgeError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1 sm:col-span-2">
                <span className="text-[11px] font-semibold text-slate-300">Badge name</span>
                <input
                  value={editingBadge.name}
                  onChange={(event) =>
                    setEditingBadge({ ...editingBadge, name: event.target.value })
                  }
                  placeholder="e.g. Diamond"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-300">Slug</span>
                <input
                  value={editingBadge.slug}
                  onChange={(event) =>
                    setEditingBadge({ ...editingBadge, slug: event.target.value })
                  }
                  disabled={editingBadge.slug === 'free'}
                  placeholder="auto from name"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-white focus:outline-none focus:border-amber-500 disabled:opacity-60"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-300">Accent color</span>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={/^#[0-9a-fA-F]{6}$/.test(editingBadge.color) ? editingBadge.color : '#f59e0b'}
                    onChange={(event) =>
                      setEditingBadge({ ...editingBadge, color: event.target.value })
                    }
                    className="w-10 h-9 rounded-lg bg-slate-950 border border-slate-800 cursor-pointer"
                  />
                  <input
                    value={editingBadge.color}
                    onChange={(event) =>
                      setEditingBadge({ ...editingBadge, color: event.target.value })
                    }
                    className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-300">Icon</span>
                <select
                  value={editingBadge.icon}
                  onChange={(event) =>
                    setEditingBadge({ ...editingBadge, icon: event.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                >
                  {ICON_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-300">Sort order</span>
                <input
                  type="number"
                  value={editingBadge.sort_order}
                  onChange={(event) =>
                    setEditingBadge({ ...editingBadge, sort_order: event.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="text-[11px] font-semibold text-slate-300">Description</span>
                <textarea
                  value={editingBadge.description}
                  onChange={(event) =>
                    setEditingBadge({ ...editingBadge, description: event.target.value })
                  }
                  rows={3}
                  placeholder="Perks and benefits shown on the badge and plan cards."
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500 resize-none"
                />
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-200 sm:col-span-2">
                <input
                  type="checkbox"
                  checked={editingBadge.is_active}
                  disabled={editingBadge.slug === 'free'}
                  onChange={(event) =>
                    setEditingBadge({ ...editingBadge, is_active: event.target.checked })
                  }
                  className="w-4 h-4 accent-amber-500"
                />
                Active (visible to members and selectable for new plans)
              </label>
            </div>

            <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-800">
              <div className="text-[10px] text-slate-500">
                Preview: <MembershipBadge slug={editingBadge.slug || editingBadge.name || 'free'} size="sm" />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingBadge(null)}
                  className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs font-semibold text-slate-300 hover:border-slate-600 transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveBadge()}
                  disabled={badgeBusy || !editingBadge.name.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 text-xs font-extrabold disabled:opacity-50 transition"
                >
                  {badgeBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  Save Badge
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Plan modal */}
      {editingPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-3xl bg-slate-900 border border-slate-800 shadow-2xl p-5 space-y-4 my-8">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-white">
                  {editingPlan.id ? 'Edit Membership Plan' : 'Add Membership Plan'}
                </h3>
                <p className="text-[11px] text-slate-400">
                  Set the badge, monthly or yearly fee, membership duration and Mining Assistant
                  access days granted when a purchase activates.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingPlan(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                aria-label="Close plan modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {planError && (
              <div className="p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-300 text-xs">
                {planError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-300">Plan name</span>
                <input
                  value={editingPlan.name}
                  onChange={(event) =>
                    setEditingPlan({ ...editingPlan, name: event.target.value })
                  }
                  placeholder="e.g. Gold Monthly"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-300">Slug</span>
                <input
                  value={editingPlan.slug}
                  onChange={(event) =>
                    setEditingPlan({ ...editingPlan, slug: event.target.value })
                  }
                  placeholder="auto from name"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-white focus:outline-none focus:border-amber-500"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-300">Badge</span>
                <select
                  value={editingPlan.badge_slug}
                  onChange={(event) =>
                    setEditingPlan({ ...editingPlan, badge_slug: event.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                >
                  {(badges.length ? badges : activeBadges).map((badge) => (
                    <option key={badge.slug} value={badge.slug}>
                      {badge.name} ({badge.slug})
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-300">Billing period</span>
                <select
                  value={editingPlan.billing_period}
                  onChange={(event) => {
                    const period = event.target.value as MembershipBillingPeriod;
                    setEditingPlan({
                      ...editingPlan,
                      billing_period: period,
                      duration_days:
                        period === 'yearly' && editingPlan.duration_days === '30'
                          ? '365'
                          : period === 'monthly' && editingPlan.duration_days === '365'
                          ? '30'
                          : editingPlan.duration_days,
                    });
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                >
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-300">Price (USDT)</span>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={editingPlan.price_usdt}
                  onChange={(event) =>
                    setEditingPlan({ ...editingPlan, price_usdt: event.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-300">
                  Compare-at price (optional)
                </span>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={editingPlan.compare_at_price_usdt}
                  onChange={(event) =>
                    setEditingPlan({
                      ...editingPlan,
                      compare_at_price_usdt: event.target.value,
                    })
                  }
                  placeholder="e.g. 29.99"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-300">
                  Membership duration (days)
                </span>
                <input
                  type="number"
                  min="1"
                  max="7300"
                  value={editingPlan.duration_days}
                  onChange={(event) =>
                    setEditingPlan({ ...editingPlan, duration_days: event.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-300">
                  Mining Assistant days granted
                </span>
                <input
                  type="number"
                  min="0"
                  max="7300"
                  value={editingPlan.assistant_days}
                  onChange={(event) =>
                    setEditingPlan({ ...editingPlan, assistant_days: event.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-300">
                  Card badge text (optional)
                </span>
                <input
                  value={editingPlan.badge_text}
                  onChange={(event) =>
                    setEditingPlan({ ...editingPlan, badge_text: event.target.value })
                  }
                  placeholder="e.g. Popular / Save 17%"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-300">Sort order</span>
                <input
                  type="number"
                  value={editingPlan.sort_order}
                  onChange={(event) =>
                    setEditingPlan({ ...editingPlan, sort_order: event.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </label>

              <label className="space-y-1 sm:col-span-2">
                <span className="text-[11px] font-semibold text-slate-300">Description</span>
                <textarea
                  value={editingPlan.description}
                  onChange={(event) =>
                    setEditingPlan({ ...editingPlan, description: event.target.value })
                  }
                  rows={3}
                  placeholder="Short plan benefits shown on the membership plan card."
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500 resize-none"
                />
              </label>

              <label className="flex items-center gap-2 text-xs text-slate-200">
                <input
                  type="checkbox"
                  checked={editingPlan.is_featured}
                  onChange={(event) =>
                    setEditingPlan({ ...editingPlan, is_featured: event.target.checked })
                  }
                  className="w-4 h-4 accent-amber-500"
                />
                Featured plan
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-200">
                <input
                  type="checkbox"
                  checked={editingPlan.is_active}
                  onChange={(event) =>
                    setEditingPlan({ ...editingPlan, is_active: event.target.checked })
                  }
                  className="w-4 h-4 accent-amber-500"
                />
                Active / visible to members
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setEditingPlan(null)}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs font-semibold text-slate-300 hover:border-slate-600 transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleSavePlan()}
                disabled={planBusy || !editingPlan.name.trim() || !editingPlan.badge_slug}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 text-xs font-extrabold disabled:opacity-50 transition"
              >
                {planBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                Save Plan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
