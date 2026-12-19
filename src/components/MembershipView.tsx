import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BadgeCheck,
  Bot,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  History,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { AddressQr } from './AddressQr';
import { MembershipBadge } from './MembershipBadge';
import { WalletPasswordModal } from './WalletPasswordModal';
import {
  MembershipService,
  cacheMembershipBadges,
  getCachedMembershipBadges,
  resolveMembershipBadge,
} from '../services/membership';
import { StorageService } from '../services/storage';
import {
  MembershipBillingPeriod,
  MembershipPaymentRequest,
  MembershipPlan,
  MembershipPurchase,
  MembershipState,
  MembershipStatus,
  UserProfile,
} from '../types';

interface MembershipViewProps {
  user: UserProfile | null;
  onOpenAuthModal?: (mode: 'login' | 'signup') => void;
  onNavigateTab?: (tab: string) => void;
  onUserUpdated?: (user: UserProfile) => void;
}

const fmtUsdt = (value: number) =>
  Number(value || 0).toLocaleString('en-US', {
    minimumFractionDigits: Number(value || 0) % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });

const fmtDate = (iso?: string | null) => {
  if (!iso) return '-';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const statusStyles: Record<string, string> = {
  active: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  awaiting_payment: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  verifying: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  expired: 'bg-slate-800 text-slate-400 border-slate-700',
  rejected: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  cancelled: 'bg-slate-800 text-slate-400 border-slate-700',
};

export const MembershipView: React.FC<MembershipViewProps> = ({
  user,
  onOpenAuthModal,
  onNavigateTab,
  onUserUpdated,
}) => {
  const [state, setState] = useState<MembershipState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyPlanId, setBusyPlanId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'err' | 'info'; text: string } | null>(
    null
  );
  const [payment, setPayment] = useState<MembershipPaymentRequest | null>(null);
  const [txHash, setTxHash] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [historyBusyId, setHistoryBusyId] = useState<string | null>(null);
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
  const [periodFilter, setPeriodFilter] = useState<MembershipBillingPeriod>('monthly');
  const [authAction, setAuthAction] = useState<{ label: string; run: () => void } | null>(null);
  const paymentPanelRef = useRef<HTMLDivElement | null>(null);

  const wallet = useMemo(
    () => (user ? StorageService.getWallets()[0] || null : null),
    [user?.id]
  );

  const requireAuth = (label: string, run: () => void) => {
    if (wallet && StorageService.hasWalletPassword(wallet.id)) {
      setAuthAction({ label, run });
      return;
    }
    run();
  };

  const scrollToPaymentPanel = () => {
    setTimeout(() => {
      paymentPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const refresh = useCallback(async () => {
    const next = await MembershipService.getState();
    if (next) {
      setState(next);
      if (next.badges?.length) cacheMembershipBadges(next.badges);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh, user?.id]);

  const copy = async (value: string, key: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(key);
      setTimeout(() => setCopied(null), 1800);
    } catch {
      setNotice({ tone: 'err', text: 'Copy failed. Select the value and copy it manually.' });
    }
  };

  const syncProfileMembership = (badgeSlug?: string | null, expiresAt?: string | null) => {
    if (!user || !onUserUpdated) return;
    const parsedExpiry = expiresAt ? Date.parse(expiresAt) : NaN;
    onUserUpdated({
      ...user,
      membershipBadge: badgeSlug || user.membershipBadge || 'free',
      membershipExpiresAt: Number.isFinite(parsedExpiry)
        ? parsedExpiry
        : user.membershipExpiresAt ?? null,
    });
  };

  const handleBuy = async (plan: MembershipPlan) => {
    if (!user) {
      onOpenAuthModal?.('signup');
      return;
    }
    setBusyPlanId(plan.id);
    setNotice(null);
    try {
      const result = await MembershipService.requestPayment(plan.id);
      if (!result || !result.success) {
        setNotice({
          tone: 'err',
          text: result?.error || 'Could not start this membership plan. Please try again.',
        });
        return;
      }
      if (result.activated || plan.price_usdt <= 0) {
        setNotice({
          tone: 'ok',
          text: `Membership active until ${fmtDate(result.expires_at || null)}${
            Number(result.assistant_days || 0) > 0
              ? ` · ${Number(result.assistant_days || 0)} days of Mining Assistant access added.`
              : '.'
          }`,
        });
        syncProfileMembership(result.badge_slug || plan.badge_slug, result.expires_at || null);
        await refresh();
        return;
      }
      setTxHash(result.existing_tx_hash || '');
      setPayment(result);
      scrollToPaymentPanel();
    } finally {
      setBusyPlanId(null);
    }
  };

  const performVerify = async (hash: string) => {
    if (!payment) return;
    setVerifying(true);
    setNotice({ tone: 'info', text: 'Checking the BSC transaction on-chain...' });
    try {
      const submitted = await MembershipService.submitPayment(payment.purchase_id, hash);
      if (!submitted.success) {
        setNotice({
          tone: 'err',
          text: submitted.error || 'Could not submit this transaction.',
        });
        return;
      }

      let last: Awaited<ReturnType<typeof MembershipService.verifyPayment>> | null = null;
      for (let attempt = 0; attempt < 5; attempt += 1) {
        last = await MembershipService.verifyPayment(payment.purchase_id, hash);
        if (last.status === 'active') break;
        if (last.status !== 'pending') break;
        await new Promise((resolve) => setTimeout(resolve, 4000));
      }

      if (last?.status === 'active') {
        setNotice({
          tone: 'ok',
          text: `Payment verified. Membership active until ${fmtDate(
            last.expiresAt || null
          )}${
            Number(payment.assistant_days || 0) > 0
              ? ` and ${payment.assistant_days} days of Mining Assistant access added.`
              : '.'
          }`,
        });
        syncProfileMembership(last.badgeSlug || payment.badge_slug, last.expiresAt || null);
        setPayment(null);
        setTxHash('');
        await refresh();
      } else {
        setNotice({
          tone: last?.status === 'pending' ? 'info' : 'err',
          text:
            last?.message ||
            'The transaction could not be verified yet. Try again in a moment.',
        });
      }
    } finally {
      setVerifying(false);
    }
  };

  const handleVerify = () => {
    if (!payment) return;
    const hash = txHash.trim().toLowerCase();
    if (!/^0x[0-9a-f]{64}$/.test(hash)) {
      setNotice({
        tone: 'err',
        text: 'Enter the BEP20 transaction hash (0x followed by 64 hex characters).',
      });
      return;
    }
    requireAuth(
      `Enter your 6-digit wallet PIN to verify and activate ${payment.plan_name}.`,
      () => {
        void performVerify(hash);
      }
    );
  };

  const handleResumePayment = async (row: MembershipPurchase) => {
    setHistoryBusyId(row.id);
    setNotice(null);
    try {
      const result = await MembershipService.resumePayment(row.id);
      if (!result || !result.success) {
        setNotice({
          tone: 'err',
          text: result?.error || 'Could not re-open this payment request. Please try again.',
        });
        return;
      }
      setPayment(result);
      setTxHash(result.existing_tx_hash || '');
      scrollToPaymentPanel();
    } finally {
      setHistoryBusyId(null);
    }
  };

  const handleClearPayment = async (targetId?: string) => {
    const purchaseId = targetId || payment?.purchase_id;
    if (!purchaseId) return;
    setHistoryBusyId(purchaseId);
    setNotice(null);
    try {
      const result = await MembershipService.clearPayment(purchaseId);
      if (!result.success) {
        setNotice({ tone: 'err', text: result.error || 'Could not cancel this request.' });
        return;
      }
      if (payment?.purchase_id === purchaseId) {
        setPayment(null);
        setTxHash('');
      }
      if (expandedHistoryId === purchaseId) setExpandedHistoryId(null);
      setNotice({ tone: 'info', text: 'Payment request cancelled and cleared.' });
      await refresh();
    } finally {
      setHistoryBusyId(null);
    }
  };

  const cachedBadges = getCachedMembershipBadges();
  const badges = state?.badges?.length ? state.badges : cachedBadges;
  const plans = state?.plans || [];
  const history = state?.history || [];
  const filteredPlans = useMemo(
    () => plans.filter((plan) => plan.billing_period === periodFilter),
    [plans, periodFilter]
  );

  // Default to a billing period that actually has plans, but keep the user's
  // selected period once they switch tabs.
  useEffect(() => {
    if (plans.length === 0) return;
    const hasMonthly = plans.some((plan) => plan.billing_period === 'monthly');
    const hasYearly = plans.some((plan) => plan.billing_period === 'yearly');
    if (periodFilter === 'monthly' && !hasMonthly && hasYearly) {
      setPeriodFilter('yearly');
    } else if (periodFilter === 'yearly' && !hasYearly && hasMonthly) {
      setPeriodFilter('monthly');
    }
  }, [plans, periodFilter]);

  const fallbackBadge = resolveMembershipBadge(user?.membershipBadge);
  const membership: MembershipStatus =
    state?.membership ||
    ({
      badge_slug: user?.membershipBadge || 'free',
      name: fallbackBadge.name,
      description: fallbackBadge.description,
      color: fallbackBadge.color,
      icon: fallbackBadge.icon,
      active: Boolean(
        (user?.membershipBadge || 'free') !== 'free' &&
          user?.membershipExpiresAt &&
          user.membershipExpiresAt > Date.now()
      ),
      started_at: user?.membershipStartedAt
        ? new Date(user.membershipStartedAt).toISOString()
        : null,
      expires_at: user?.membershipExpiresAt
        ? new Date(user.membershipExpiresAt).toISOString()
        : null,
    } as MembershipStatus);

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-4 pb-24 space-y-5">
      {/* Header + current membership */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900 to-amber-950/30 border border-slate-800 p-5 sm:p-6 shadow-2xl">
        <div className="absolute -top-16 -right-16 w-56 h-56 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-amber-400">
              <Sparkles className="w-3 h-3" />
              Dcoine Membership
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Membership &amp; Badges
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 max-w-xl">
              Upgrade your account with a VIP, Platinum or Gold badge. Every paid plan can also
              include days of hands-free Mining Assistant access.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <MembershipBadge slug={membership.badge_slug} size="md" />
              {membership.active ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold">
                  <CheckCircle2 className="w-3 h-3" />
                  ACTIVE
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700 text-[10px] font-bold">
                  FREE PLAN
                </span>
              )}
              {user && membership.expires_at && (
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                  <CalendarClock className="w-3.5 h-3.5 text-amber-400" />
                  {membership.active ? 'Expires' : 'Ended'} {fmtDate(membership.expires_at)}
                </span>
              )}
            </div>
          </div>

          <div className="w-full lg:w-80 rounded-2xl bg-slate-950/70 border border-slate-800 p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Your current tier
              </span>
              <button
                type="button"
                onClick={() => void refresh()}
                className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-400 hover:text-amber-300 transition"
                title="Refresh membership"
              >
                <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <BadgeCheck className="w-5 h-5 text-amber-400 flex-shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white truncate">{membership.name}</div>
                  <div className="text-[10px] text-slate-400 truncate">
                    {membership.description || 'Standard member account'}
                  </div>
                </div>
              </div>
              <MembershipBadge slug={membership.badge_slug} size="sm" showIcon={false} />
            </div>
            {membership.active && (
              <button
                type="button"
                onClick={() => onNavigateTab?.('assistant')}
                className="w-full mt-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-purple-500/15 hover:bg-purple-500/25 border border-purple-500/30 text-purple-200 text-[11px] font-bold transition"
              >
                <Bot className="w-3.5 h-3.5" />
                Open Mining Assistant
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {notice && (
        <div
          className={`flex items-start gap-2 p-3 rounded-2xl border text-xs ${
            notice.tone === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : notice.tone === 'err'
              ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
              : 'bg-sky-500/10 border-sky-500/30 text-sky-300'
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

      {!user && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
          <p className="text-xs text-amber-200">
            Sign in to purchase a membership plan and activate your badge.
          </p>
          <button
            type="button"
            onClick={() => onOpenAuthModal?.('signup')}
            className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400 transition"
          >
            Create account
          </button>
        </div>
      )}

      {/* Badge tiers */}
      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-bold text-white">Membership Badges</h2>
          <p className="text-[11px] text-slate-400">
            Free is the default badge. Paid badges are assigned when a membership plan activates.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {badges.map((badge) => {
            const isCurrent =
              String(badge.slug).toLowerCase() ===
              String(membership.badge_slug || 'free').toLowerCase();
            return (
              <div
                key={badge.slug}
                className={`rounded-2xl bg-slate-900 border p-4 space-y-2 transition ${
                  isCurrent ? 'border-amber-500/50 shadow-lg shadow-amber-500/10' : 'border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <MembershipBadge slug={badge.slug} size="sm" />
                  {isCurrent && (
                    <span className="text-[9px] font-bold uppercase tracking-wider text-amber-300">
                      Current
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  {badge.description || 'Dcoine membership tier.'}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Plans */}
      <section id="membership-plans" className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-white">Membership Plans</h2>
            <p className="text-[11px] text-slate-400">
              Pay monthly or yearly in USDT (BEP20). Plans can include Mining Assistant access.
            </p>
          </div>
          <div className="inline-flex p-1 rounded-xl bg-slate-900 border border-slate-800 self-start">
            {(
              [
                { id: 'monthly', label: 'Monthly' },
                { id: 'yearly', label: 'Yearly' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPeriodFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition ${
                  periodFilter === tab.id
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {loading && plans.length === 0 ? (
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-8 flex items-center justify-center gap-2 text-xs text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin" />
            Loading membership plans...
          </div>
        ) : filteredPlans.length === 0 ? (
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-8 text-center text-xs text-slate-400">
            {plans.length === 0
              ? 'No membership plans are available right now. Please check back soon.'
              : `No ${periodFilter} membership plans are available right now. Please check the other billing option.`}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {filteredPlans.map((plan) => {
              const planBadge = resolveMembershipBadge(plan.badge_slug);
              const isBusy = busyPlanId === plan.id;
              const savePercent =
                plan.compare_at_price_usdt && plan.compare_at_price_usdt > plan.price_usdt
                  ? Math.round((1 - plan.price_usdt / plan.compare_at_price_usdt) * 100)
                  : 0;
              return (
                <div
                  key={plan.id}
                  className={`relative flex flex-col rounded-2xl bg-slate-900 border p-4 space-y-3 transition ${
                    plan.is_featured
                      ? 'border-amber-500/50 shadow-lg shadow-amber-500/10'
                      : 'border-slate-800 hover:border-slate-700'
                  }`}
                >
                  {plan.is_featured && (
                    <span className="absolute -top-2 right-3 px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[9px] font-extrabold uppercase tracking-wide">
                      Featured
                    </span>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <MembershipBadge slug={plan.badge_slug} size="sm" />
                    <span className="text-[10px] font-semibold text-slate-400 capitalize">
                      {plan.billing_period} · {plan.duration_days} days
                    </span>
                  </div>

                  <div>
                    <h3 className="text-sm font-bold text-white">{plan.name}</h3>
                    <p className="text-[11px] text-slate-400 leading-relaxed mt-1">
                      {plan.description}
                    </p>
                  </div>

                  <div className="flex items-end gap-2 flex-wrap">
                    <span className="text-2xl font-extrabold text-white">
                      {plan.price_usdt > 0 ? `$${fmtUsdt(plan.price_usdt)}` : 'Free'}
                    </span>
                    {plan.price_usdt > 0 && (
                      <span className="text-[10px] font-semibold text-slate-400 mb-1">USDT</span>
                    )}
                    {plan.compare_at_price_usdt && plan.compare_at_price_usdt > plan.price_usdt && (
                      <span className="text-xs text-slate-500 line-through mb-1">
                        ${fmtUsdt(plan.compare_at_price_usdt)}
                      </span>
                    )}
                    {savePercent > 0 && (
                      <span className="text-[10px] font-bold text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-full px-1.5 py-0.5 mb-1">
                        Save {savePercent}%
                      </span>
                    )}
                  </div>

                  <ul className="text-[11px] text-slate-300 space-y-1.5 flex-1">
                    <li className="flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                      {planBadge.name} badge on your account
                    </li>
                    <li className="flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                      {plan.duration_days} days of membership benefits
                    </li>
                    <li className="flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
                      {plan.assistant_days > 0
                        ? `${plan.assistant_days} days of Mining Assistant access`
                        : 'Mining Assistant access not included'}
                    </li>
                  </ul>

                  {plan.badge_text && (
                    <span
                      className="inline-flex w-fit items-center rounded-full border px-2 py-0.5 text-[10px] font-bold"
                      style={{
                        color: planBadge.color,
                        borderColor: `${planBadge.color}55`,
                        backgroundColor: `${planBadge.color}1f`,
                      }}
                    >
                      {plan.badge_text}
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleBuy(plan)}
                    disabled={isBusy || verifying}
                    className={`w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-extrabold transition disabled:opacity-60 ${
                      plan.is_featured
                        ? 'bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 hover:from-amber-400 hover:to-yellow-300'
                        : 'bg-slate-800 text-white hover:bg-slate-700 border border-slate-700'
                    }`}
                  >
                    {isBusy ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <BadgeCheck className="w-4 h-4" />
                    )}
                    {!user
                      ? 'Sign in to purchase'
                      : plan.price_usdt <= 0
                      ? 'Activate free'
                      : membership.active &&
                        membership.badge_slug === plan.badge_slug
                      ? 'Extend this plan'
                      : 'Purchase plan'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Payment panel */}
      {payment && (
        <div
          ref={paymentPanelRef}
          id="membership-payment"
          className="rounded-3xl bg-slate-900 border border-amber-500/30 p-5 space-y-4 shadow-xl"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-amber-400">
                Complete your payment
              </div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Wallet className="w-4 h-4 text-amber-400" />
                Pay {fmtUsdt(payment.price_usdt)} USDT
              </h2>
              <p className="text-[11px] text-slate-400">
                Send USDT (BEP20) and confirm the transaction below.
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <MembershipBadge slug={payment.badge_slug} size="xs" />
                <span className="text-[11px] text-slate-400">
                  {payment.plan_name} · {payment.duration_days} days · {payment.network_label}
                </span>
                {payment.assistant_days > 0 && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-purple-200 bg-purple-500/15 border border-purple-500/30 rounded-full px-2 py-0.5">
                    <Bot className="w-3 h-3" />
                    +{payment.assistant_days} assistant days
                  </span>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setPayment(null)}
              title="Close payment panel (you can resume it from History later)"
              aria-label="Close payment panel"
              className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-4 items-center">
            <div className="bg-white rounded-2xl p-2">
              <AddressQr value={payment.pay_address} size={132} alt="USDT BEP20 payment" />
            </div>
            <div className="flex-1 w-full space-y-2">
              <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800">
                <div className="text-[10px] uppercase tracking-wide text-slate-500 font-semibold">
                  USDT (BEP20) address
                </div>
                <div className="flex items-center gap-2 mt-1">
                  <code className="text-[11px] sm:text-xs font-mono text-amber-300 break-all flex-1">
                    {payment.pay_address}
                  </code>
                  <button
                    type="button"
                    onClick={() => void copy(payment.pay_address, 'address')}
                    className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-amber-300"
                    title="Copy address"
                  >
                    {copied === 'address' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                <div>
                  <div className="text-[10px] uppercase tracking-wide text-slate-500 font-semibold">
                    Exact amount
                  </div>
                  <div className="text-lg font-extrabold text-white">
                    {fmtUsdt(payment.price_usdt)}{' '}
                    <span className="text-xs text-amber-400">USDT</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void copy(String(payment.price_usdt), 'amount')}
                  className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-amber-300"
                  title="Copy amount"
                >
                  {copied === 'amount' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>
          </div>

          <p className="text-[11px] leading-relaxed text-slate-400">
            Send only USDT on BNB Smart Chain (BEP20) to this address. Activation is automatic once
            the transfer is confirmed on-chain.
          </p>

          <div className="space-y-2">
            <label className="text-[11px] font-semibold text-slate-300 block">
              Transaction hash (TxID)
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                value={txHash}
                onChange={(event) => setTxHash(event.target.value.trim())}
                placeholder="0x..."
                spellCheck={false}
                className="flex-1 px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-white placeholder-slate-600 focus:outline-none focus:border-amber-500"
              />
              <button
                type="button"
                onClick={handleVerify}
                disabled={verifying}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 font-bold text-xs hover:from-amber-400 hover:to-yellow-300 transition disabled:opacity-60"
              >
                {verifying ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ShieldCheck className="w-4 h-4" />
                )}
                {verifying ? 'Verifying...' : 'Verify & activate'}
              </button>
            </div>
            <p className="text-[10px] text-slate-500">
              Confirmed ({payment.min_confirmations}+ confirmation). Your badge and any Mining
              Assistant days are applied immediately after verification.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/70">
            <p className="text-[10px] text-slate-500 max-w-md">
              Closed early? Re-open this request from History later, or cancel it now.
            </p>
            <button
              type="button"
              onClick={() => void handleClearPayment()}
              disabled={historyBusyId === payment.purchase_id || verifying}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 hover:bg-rose-500/20 text-[11px] font-semibold disabled:opacity-50 transition"
            >
              {historyBusyId === payment.purchase_id ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Trash2 className="w-3.5 h-3.5" />
              )}
              Cancel request
            </button>
          </div>
        </div>
      )}

      {/* History */}
      {user && (
        <section className="rounded-3xl bg-slate-900 border border-slate-800 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <History className="w-4 h-4 text-slate-400" />
              Membership History
            </h2>
            {history.length > 0 && (
              <span className="text-[10px] text-slate-500">{history.length} record(s)</span>
            )}
          </div>
          {history.length === 0 ? (
            <p className="text-[11px] text-slate-500 py-3 text-center">
              No membership purchases yet.
            </p>
          ) : (
            <div className="space-y-2">
              {history.map((row) => {
                const open = expandedHistoryId === row.id;
                const busy = historyBusyId === row.id;
                const isPending =
                  row.status === 'awaiting_payment' ||
                  row.status === 'verifying' ||
                  row.status === 'rejected';
                const canResume = isPending && Number(row.price_usdt || 0) > 0;
                const canClear = row.status !== 'active';
                return (
                  <div
                    key={row.id}
                    className="rounded-xl bg-slate-950 border border-slate-800/80 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedHistoryId(open ? null : row.id)}
                      aria-expanded={open}
                      className="w-full p-3 flex items-center justify-between gap-2 text-left hover:bg-slate-900/60 transition"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <MembershipBadge
                            slug={row.badge_slug || row.badge_name}
                            size="xs"
                            showIcon={false}
                          />
                          <span className="text-xs font-semibold text-white truncate">
                            {row.plan_name}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-500 mt-1">
                          {fmtDate(row.created_at)} · {row.billing_period} · {row.duration_days}{' '}
                          days · ${fmtUsdt(row.price_usdt)} USDT
                        </div>
                      </div>
                      <span
                        className={`text-[9px] font-bold uppercase px-2 py-0.5 rounded-full border flex-shrink-0 ${
                          statusStyles[row.status] || statusStyles.cancelled
                        }`}
                      >
                        {row.status.replace('_', ' ')}
                      </span>
                    </button>
                    {open && (
                      <div className="px-3 pb-3 pt-1 border-t border-slate-800/70 space-y-2 text-[11px] text-slate-400">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div>
                            <span className="text-slate-500">Membership expires:</span>{' '}
                            <span className="text-slate-200">
                              {row.expires_at ? fmtDate(row.expires_at) : '-'}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-500">Membership started:</span>{' '}
                            <span className="text-slate-200">
                              {row.started_at ? fmtDate(row.started_at) : '-'}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-500">Assistant days:</span>{' '}
                            <span className="text-slate-200">{row.assistant_days}</span>
                            {row.assistant_until && (
                              <span className="text-slate-500">
                                {' '}
                                (until {fmtDate(row.assistant_until)})
                              </span>
                            )}
                          </div>
                          <div>
                            <span className="text-slate-500">Received:</span>{' '}
                            <span className="text-slate-200">
                              {row.amount_received_usdt != null
                                ? `${fmtUsdt(Number(row.amount_received_usdt))} USDT`
                                : '-'}
                            </span>
                          </div>
                        </div>
                        {row.tx_hash && (
                          <div className="flex items-center gap-1.5">
                            <span className="text-slate-500">Tx:</span>
                            <a
                              href={`https://bscscan.com/tx/${row.tx_hash}`}
                              target="_blank"
                              rel="noreferrer noopener"
                              className="font-mono text-amber-300 hover:underline truncate max-w-[220px] sm:max-w-md"
                            >
                              {row.tx_hash}
                            </a>
                            <ExternalLink className="w-3 h-3 text-slate-500 flex-shrink-0" />
                          </div>
                        )}
                        {row.rejection_reason && (
                          <p className="text-rose-300">Reason: {row.rejection_reason}</p>
                        )}
                        {(canResume || canClear) && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            {canResume && (
                              <button
                                type="button"
                                onClick={() => void handleResumePayment(row)}
                                disabled={busy}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-200 hover:bg-amber-500/25 text-[11px] font-bold disabled:opacity-50 transition"
                              >
                                {busy ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Zap className="w-3.5 h-3.5" />
                                )}
                                {row.status === 'awaiting_payment'
                                  ? 'Complete payment'
                                  : 'Continue payment'}
                              </button>
                            )}
                            {canClear && (
                              <button
                                type="button"
                                onClick={() => void handleClearPayment(row.id)}
                                disabled={busy}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 hover:bg-rose-500/20 text-[11px] font-semibold disabled:opacity-50 transition"
                              >
                                {busy ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="w-3.5 h-3.5" />
                                )}
                                Clear
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      <p className="text-center text-[10px] text-slate-500 flex items-center justify-center gap-1.5">
        <ShieldCheck className="w-3 h-3 text-emerald-500" />
        Membership payments are verified on BNB Smart Chain. Your wallet keys stay on your device.
      </p>

      {authAction && (
        <WalletPasswordModal
          isOpen
          wallet={wallet}
          actionLabel={authAction.label}
          onClose={() => setAuthAction(null)}
          onVerified={() => {
            const action = authAction;
            setAuthAction(null);
            action?.run();
          }}
        />
      )}
    </div>
  );
};
