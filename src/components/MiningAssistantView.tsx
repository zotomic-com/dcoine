import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Crown,
  Gift,
  History,
  Loader2,
  Lock,
  Pickaxe,
  PlayCircle,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wallet,
  Zap,
} from 'lucide-react';
import { AddressQr } from './AddressQr';
import { WalletPasswordModal } from './WalletPasswordModal';
import { MiningAssistantService } from '../services/miningAssistant';
import { StorageService } from '../services/storage';
import {
  MiningAssistantPaymentRequest,
  MiningAssistantSettings,
  MiningAssistantState,
  MiningAssistantSubscription,
  UserProfile,
} from '../types';

interface MiningAssistantViewProps {
  user: UserProfile | null;
  onOpenAuthModal?: (mode: 'login' | 'signup') => void;
  onNavigateTab?: (tab: string) => void;
}

const fmtUsdt = (value: number) =>
  Number(value || 0).toLocaleString('en-US', {
    minimumFractionDigits: Number(value || 0) % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });

const fmtDate = (iso?: string | null) => {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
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

const shortHash = (hash?: string | null) =>
  hash ? `${hash.slice(0, 10)}…${hash.slice(-8)}` : '—';

export const MiningAssistantView: React.FC<MiningAssistantViewProps> = ({
  user,
  onOpenAuthModal,
  onNavigateTab,
}) => {
  const [settings] = useState<MiningAssistantSettings>(() =>
    StorageService.getMiningAssistantSettings()
  );
  const branding = useMemo(() => StorageService.getSiteBranding(), []);
  const [state, setState] = useState<MiningAssistantState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyPlanId, setBusyPlanId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'err' | 'info'; text: string } | null>(null);
  const [payment, setPayment] = useState<MiningAssistantPaymentRequest | null>(null);
  const [txHash, setTxHash] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [ticking, setTicking] = useState(false);
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
  const [historyBusyId, setHistoryBusyId] = useState<string | null>(null);
  const [authAction, setAuthAction] = useState<{ label: string; run: () => void } | null>(null);
  const paymentPanelRef = useRef<HTMLDivElement | null>(null);
  const wallet = useMemo(
    () => (user ? StorageService.getWallets()[0] || null : null),
    [user?.id]
  );

  const requireAssistantAuth = (label: string, run: () => void) => {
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
    if (!user) {
      setLoading(false);
      return;
    }
    const next = await MiningAssistantService.getState();
    setState(next);
    setLoading(false);
  }, [user?.id]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!user) return;
    const timer = setInterval(() => {
      void MiningAssistantService.tick();
    }, 5 * 60 * 1000);
    return () => clearInterval(timer);
  }, [user?.id]);

  const copy = async (value: string, key: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(key);
      setTimeout(() => setCopied(null), 1800);
    } catch {
      setNotice({ tone: 'err', text: 'Copy failed. Select the address and copy it manually.' });
    }
  };

  const runTick = async () => {
    if (ticking) return;
    setTicking(true);
    try {
      const result = await MiningAssistantService.tick();
      if (result?.active) {
        setNotice({
          tone: 'ok',
          text:
            Number(result.claimed_now || 0) > 0
              ? `Assistant claimed ${Number(result.claimed_now).toFixed(4)} DCOIN and restarted mining.`
              : 'Assistant is running. Mining will be claimed automatically when the 24h cycle ends.',
        });
      } else {
        setNotice({ tone: 'info', text: 'No active assistant subscription was found.' });
      }
      await refresh();
    } finally {
      setTicking(false);
    }
  };

  const performTrial = async () => {
    setBusyPlanId('trial');
    setNotice(null);
    try {
      const result = await MiningAssistantService.startTrial();
      if (!result.success) {
        setNotice({ tone: 'err', text: result.error || 'Could not start the trial.' });
      } else {
        setNotice({
          tone: 'ok',
          text: `Free trial active until ${fmtDate(result.expires_at)}. Mining now runs automatically.`,
        });
      }
      await refresh();
    } finally {
      setBusyPlanId(null);
    }
  };

  const handleTrial = () => {
    if (!user) {
      onOpenAuthModal?.('signup');
      return;
    }
    requireAssistantAuth(
      'Enter your 6-digit wallet PIN to start the free 3-day Mining Assistant trial.',
      () => {
        void performTrial();
      }
    );
  };

  const handleBuy = async (planId: string) => {
    if (!user) {
      onOpenAuthModal?.('signup');
      return;
    }
    setBusyPlanId(planId);
    setNotice(null);
    setTxHash('');
    try {
      const result = await MiningAssistantService.requestPayment(planId);
      if (!result || !result.success) {
        setNotice({
          tone: 'err',
          text: result?.error || 'Could not start this plan. Please try again.',
        });
        return;
      }
      setPayment(result);
      setTxHash(result.existing_tx_hash || '');
      scrollToPaymentPanel();
    } finally {
      setBusyPlanId(null);
    }
  };

  const performVerify = async (hash: string) => {
    if (!payment) return;
    setVerifying(true);
    setNotice({ tone: 'info', text: 'Checking the BSC transaction on-chain…' });
    try {
      const submitted = await MiningAssistantService.submitPayment(
        payment.subscription_id,
        hash
      );
      if (!submitted.success) {
        setNotice({ tone: 'err', text: submitted.error || 'Could not submit this transaction.' });
        return;
      }

      let last: Awaited<ReturnType<typeof MiningAssistantService.verifyPayment>> | null = null;
      for (let attempt = 0; attempt < 5; attempt += 1) {
        last = await MiningAssistantService.verifyPayment(payment.subscription_id, hash);
        if (last.status === 'active') break;
        if (last.status !== 'pending') break;
        await new Promise((resolve) => setTimeout(resolve, 4000));
      }

      if (last?.status === 'active') {
        setNotice({
          tone: 'ok',
          text: `Payment verified. Assistant active until ${fmtDate(last.expiresAt)}. Mining started automatically.`,
        });
        setPayment(null);
        setTxHash('');
        await refresh();
      } else {
        setNotice({
          tone: last?.status === 'pending' ? 'info' : 'err',
          text: last?.message || 'The transaction could not be verified yet. Try again in a moment.',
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
    requireAssistantAuth(
      `Enter your 6-digit wallet PIN to verify and activate ${payment.plan_name}.`,
      () => {
        void performVerify(hash);
      }
    );
  };

  const handleResumePayment = async (row: MiningAssistantSubscription) => {
    setHistoryBusyId(row.id);
    setNotice(null);
    try {
      const result = await MiningAssistantService.resumePayment(row.id);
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

  const handleClearHistory = async (row: MiningAssistantSubscription) => {
    setHistoryBusyId(row.id);
    setNotice(null);
    try {
      const result = await MiningAssistantService.clearSubscription(row.id);
      if (!result.success) {
        setNotice({ tone: 'err', text: result.error || 'Could not clear this item.' });
        return;
      }
      if (payment?.subscription_id === row.id) {
        setPayment(null);
        setTxHash('');
      }
      if (expandedHistoryId === row.id) setExpandedHistoryId(null);
      const pending =
        row.status === 'awaiting_payment' ||
        row.status === 'verifying' ||
        row.status === 'rejected';
      setNotice({
        tone: 'info',
        text: pending
          ? 'Payment request cancelled and cleared from your activations.'
          : 'Cleared from your activations.',
      });
      await refresh();
    } finally {
      setHistoryBusyId(null);
    }
  };

  const handleClearPayment = async () => {
    if (!payment) return;
    const targetId = payment.subscription_id;
    setHistoryBusyId(targetId);
    setNotice(null);
    try {
      const result = await MiningAssistantService.clearSubscription(targetId);
      if (!result.success) {
        setNotice({ tone: 'err', text: result.error || 'Could not clear this payment request.' });
        return;
      }
      setPayment(null);
      setTxHash('');
      if (expandedHistoryId === targetId) setExpandedHistoryId(null);
      setNotice({ tone: 'info', text: 'Payment request cancelled and cleared.' });
      await refresh();
    } finally {
      setHistoryBusyId(null);
    }
  };

  const active = state?.active || null;
  const plans = state?.plans || [];
  const history = state?.history || [];
  const claims = state?.claims || [];

  if (!settings.enabled) {
    return (
      <div className="max-w-3xl mx-auto px-3 sm:px-4 pb-24">
        <div className="rounded-3xl bg-slate-900 border border-slate-800 p-8 text-center space-y-3">
          <Bot className="w-10 h-10 mx-auto text-slate-500" />
          <h1 className="text-lg font-bold text-white">Mining Assistant is paused</h1>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            The assistant is temporarily hidden by the platform team. Normal mining is unaffected —
            you can still start and claim your 24h session manually.
          </p>
          <button
            type="button"
            onClick={() => onNavigateTab?.('mining')}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-sm hover:bg-amber-400 transition"
          >
            <Pickaxe className="w-4 h-4" />
            Go to Mining
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-3 sm:px-4 pb-24 space-y-5">
      {/* Hero / status */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900 to-purple-950/40 border border-slate-800 p-5 sm:p-7 shadow-2xl">
        <div className="absolute -top-14 -right-14 w-56 h-56 bg-purple-500/15 rounded-full blur-3xl pointer-events-none" />
        <div className="relative flex flex-col sm:flex-row sm:items-center gap-4 justify-between">
          <div className="flex items-start gap-3">
            <div className="w-12 h-12 rounded-2xl bg-purple-500/15 border border-purple-500/30 flex items-center justify-center text-purple-300 flex-shrink-0">
              <Bot className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
                  {settings.headline || 'Mining Assistant'}
                </h1>
                {active && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    ACTIVE
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-xl">
                {settings.tagline ||
                  'The assistant claims your DCOIN and restarts mining every day, automatically.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {branding.miningCoinImageUrl && (
              <img
                src={branding.miningCoinImageUrl}
                alt=""
                className="w-12 h-12 object-contain drop-shadow-[0_0_12px_rgba(168,85,247,0.45)]"
              />
            )}
          </div>
        </div>

        {active ? (
          <div className="relative mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800">
              <span className="text-[10px] uppercase tracking-wide text-slate-500 font-semibold">Plan</span>
              <div className="text-sm font-bold text-white truncate">{active.plan_name || 'Assistant'}</div>
            </div>
            <div className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800">
              <span className="text-[10px] uppercase tracking-wide text-slate-500 font-semibold">Expires</span>
              <div className="text-sm font-bold text-amber-300">{fmtDate(active.expires_at)}</div>
            </div>
            <div className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800">
              <span className="text-[10px] uppercase tracking-wide text-slate-500 font-semibold">Auto-claims</span>
              <div className="text-sm font-bold text-white">{active.auto_claim_count || 0}</div>
            </div>
            <div className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800">
              <span className="text-[10px] uppercase tracking-wide text-slate-500 font-semibold">Claimed</span>
              <div className="text-sm font-bold text-emerald-300">
                {Number(active.auto_claimed_total || 0).toFixed(2)} DC
              </div>
            </div>
            <div className="col-span-2 sm:col-span-4 flex flex-col sm:flex-row sm:items-center gap-2 justify-between p-3 rounded-2xl bg-slate-950/50 border border-slate-800">
              <p className="text-[11px] text-slate-400 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-amber-400" />
                Next automatic claim around {fmtDate(state?.mining_end_time || active.expires_at)}
              </p>
              <button
                type="button"
                onClick={runTick}
                disabled={ticking}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-500/20 border border-purple-500/40 text-purple-200 text-xs font-bold hover:bg-purple-500/30 transition disabled:opacity-60"
              >
                {ticking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                Run assistant now
              </button>
            </div>
          </div>
        ) : (
          <div className="relative mt-5 flex flex-wrap items-center gap-3 text-[11px] text-slate-300">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950/70 border border-slate-800">
              <Zap className="w-3.5 h-3.5 text-amber-400" /> Claims every 24h
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950/70 border border-slate-800">
              <CalendarClock className="w-3.5 h-3.5 text-sky-400" /> Restarts mining automatically
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950/70 border border-slate-800">
              <Lock className="w-3.5 h-3.5 text-emerald-400" /> USDT (BEP20) payment
            </span>
          </div>
        )}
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
          <button type="button" onClick={() => setNotice(null)} className="opacity-70 hover:opacity-100">
            ×
          </button>
        </div>
      )}

      {/* Payment panel */}
      {payment && (
        <div
          ref={paymentPanelRef}
          className="rounded-3xl bg-slate-900 border border-amber-500/30 p-5 space-y-4 shadow-xl"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Wallet className="w-4 h-4 text-amber-400" />
                Pay {fmtUsdt(payment.price_usdt)} USDT
              </h2>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {payment.plan_name} · {payment.duration_days} days · {payment.network_label}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPayment(null)}
              title="Close payment panel (you can resume it from Activations later)"
              aria-label="Close payment panel"
              className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800"
            >
              ×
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
                    onClick={() => copy(payment.pay_address, 'address')}
                    className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-amber-300"
                    title="Copy address"
                  >
                    {copied === 'address' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                <div>
                  <div className="text-[10px] uppercase tracking-wide text-slate-500 font-semibold">
                    Exact amount
                  </div>
                  <div className="text-lg font-extrabold text-white">
                    {fmtUsdt(payment.price_usdt)} <span className="text-xs text-amber-400">USDT</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => copy(String(payment.price_usdt), 'amount')}
                  className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-amber-300"
                  title="Copy amount"
                >
                  {copied === 'amount' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          </div>

          <p className="text-[11px] leading-relaxed text-slate-400">{settings.instructions}</p>

          <div className="space-y-2">
            <label className="text-[11px] font-semibold text-slate-300 block">
              Transaction hash (TxID)
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                value={txHash}
                onChange={(event) => setTxHash(event.target.value.trim())}
                placeholder="0x…"
                spellCheck={false}
                className="flex-1 px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-white placeholder-slate-600 focus:outline-none focus:border-amber-500"
              />
              <button
                type="button"
                onClick={handleVerify}
                disabled={verifying}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 font-bold text-xs hover:from-amber-400 hover:to-yellow-300 transition disabled:opacity-60"
              >
                {verifying ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                {verifying ? 'Verifying…' : 'Verify & activate'}
              </button>
            </div>
            <p className="text-[10px] text-slate-500">
              Activation is automatic. The assistant starts mining for you as soon as the transfer is
              confirmed ({payment.min_confirmations}+ confirmation).
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/70">
            <p className="text-[10px] text-slate-500">
              Closed early? Re-open this request from Activations below, or cancel it now.
            </p>
            <button
              type="button"
              onClick={() => void handleClearPayment()}
              disabled={historyBusyId === payment.subscription_id || verifying}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 hover:bg-rose-500/20 text-[11px] font-semibold disabled:opacity-50 transition"
            >
              {historyBusyId === payment.subscription_id ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Trash2 className="w-3.5 h-3.5" />
              )}
              Cancel request &amp; clear
            </button>
          </div>
        </div>
      )}

      {/* Plans */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-400" />
              Plans
            </h2>
            <p className="text-[11px] text-slate-400">
              Every plan includes automatic daily claims and mining restarts.
            </p>
          </div>
          {loading && <Loader2 className="w-4 h-4 text-amber-400 animate-spin" />}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {plans.map((plan) => {
            const isTrial = plan.is_trial;
            const busy = busyPlanId === plan.id || (isTrial && busyPlanId === 'trial');
            const price = Number(plan.price_usdt || 0);
            const showFirst = !isTrial && price !== Number(plan.regular_price_usdt || 0);
            return (
              <div
                key={plan.id}
                className={`relative rounded-3xl border p-4 sm:p-5 space-y-3 shadow-lg ${
                  isTrial
                    ? 'bg-gradient-to-br from-emerald-500/10 to-slate-900 border-emerald-500/30'
                    : 'bg-slate-900 border-slate-800'
                }`}
              >
                {plan.badge && (
                  <span className="absolute -top-2 right-4 px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-extrabold shadow">
                    {plan.badge}
                  </span>
                )}
                <div className="flex items-center gap-2">
                  {isTrial ? (
                    <Gift className="w-5 h-5 text-emerald-400" />
                  ) : plan.duration_days >= 365 ? (
                    <Crown className="w-5 h-5 text-amber-400" />
                  ) : (
                    <Bot className="w-5 h-5 text-purple-300" />
                  )}
                  <h3 className="text-sm font-bold text-white">{plan.name}</h3>
                </div>

                <div className="flex items-end gap-1.5">
                  <span className="text-2xl font-extrabold text-white">
                    {price === 0 ? 'Free' : `$${fmtUsdt(price)}`}
                  </span>
                  {price > 0 && <span className="text-[11px] text-slate-400 mb-1">USDT</span>}
                  <span className="text-[11px] text-slate-500 mb-1">/ {plan.duration_days}d</span>
                </div>

                {showFirst && (
                  <p className="text-[11px] text-amber-300/90">
                    First purchase price · renews at ${fmtUsdt(plan.regular_price_usdt)}
                  </p>
                )}
                {!showFirst && !isTrial && (
                  <p className="text-[11px] text-slate-500">
                    Regular price (first-time discount already used)
                  </p>
                )}

                <p className="text-[11px] text-slate-400 leading-relaxed">{plan.description}</p>

                <button
                  type="button"
                  onClick={() => (isTrial ? handleTrial() : handleBuy(plan.id))}
                  disabled={
                    busy || verifying || Boolean(payment) || (isTrial && !plan.available)
                  }
                  className={`w-full py-2.5 rounded-xl font-bold text-xs transition inline-flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed ${
                    isTrial
                      ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                      : 'bg-gradient-to-r from-amber-500 to-yellow-400 hover:from-amber-400 hover:to-yellow-300 text-slate-950'
                  }`}
                >
                  {busy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : isTrial ? (
                    <Gift className="w-4 h-4" />
                  ) : (
                    <Zap className="w-4 h-4" />
                  )}
                  {isTrial
                    ? plan.available
                      ? 'Start free 3-day trial'
                      : 'Trial already used'
                    : active
                    ? 'Extend with this plan'
                    : `Activate for ${price === 0 ? 'free' : `$${fmtUsdt(price)}`}`}
                </button>
              </div>
            );
          })}
        </div>

        {!user && (
          <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
            <p className="text-xs text-amber-200">
              Sign in to activate the assistant. The free 3-day trial is available once per account.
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
      </div>

      {/* History */}
      {user && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-3xl bg-slate-900 border border-slate-800 p-4 space-y-3">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <History className="w-4 h-4 text-slate-400" />
              Activations
            </h2>
            <p className="text-[10px] text-slate-500">
              Tap an activation to view full details, continue an unpaid request, or clear it.
            </p>
            {history.length === 0 ? (
              <p className="text-[11px] text-slate-500 py-3 text-center">No activations yet.</p>
            ) : (
              <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                {history.map((row) => {
                  const isOpen = expandedHistoryId === row.id;
                  const rowBusy = historyBusyId === row.id;
                  const isPending =
                    row.status === 'awaiting_payment' ||
                    row.status === 'verifying' ||
                    row.status === 'rejected';
                  const canResume =
                    isPending && !row.is_trial && Number(row.price_usdt || 0) > 0;
                  const clearable = row.status !== 'active';
                  return (
                    <div
                      key={row.id}
                      className="rounded-xl bg-slate-950 border border-slate-800/80 overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedHistoryId(isOpen ? null : row.id)}
                        aria-expanded={isOpen}
                        className="w-full p-2.5 flex items-center justify-between gap-2 text-left hover:bg-slate-900/60 transition cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white truncate">
                            {row.plan_name || 'Assistant'}
                            {row.is_trial && (
                              <span className="text-emerald-400"> (trial)</span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {fmtDate(row.created_at)} ·{' '}
                            {row.price_usdt > 0
                              ? `$${fmtUsdt(row.price_usdt)} USDT`
                              : 'Free'}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 flex-shrink-0">
                          <span
                            className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold capitalize ${
                              statusStyles[row.status] || statusStyles.expired
                            }`}
                          >
                            {row.status.replace('_', ' ')}
                          </span>
                          {isOpen ? (
                            <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                          )}
                        </div>
                      </button>

                      {isOpen && (
                        <div className="px-3 pb-3 pt-2 border-t border-slate-800/80 space-y-2">
                          <div className="grid grid-cols-2 gap-2 text-[10px]">
                            <div className="p-2 rounded-lg bg-slate-900/70 border border-slate-800/70">
                              <div className="text-slate-500 uppercase tracking-wide font-semibold">
                                Plan
                              </div>
                              <div className="text-slate-200 font-semibold mt-0.5 break-words">
                                {row.plan_name || 'Assistant'}
                                {row.is_trial ? ' (trial)' : ''}
                              </div>
                            </div>
                            <div className="p-2 rounded-lg bg-slate-900/70 border border-slate-800/70">
                              <div className="text-slate-500 uppercase tracking-wide font-semibold">
                                Status
                              </div>
                              <div className="text-slate-200 font-semibold mt-0.5 capitalize">
                                {row.status.replace('_', ' ')}
                              </div>
                            </div>
                            <div className="p-2 rounded-lg bg-slate-900/70 border border-slate-800/70">
                              <div className="text-slate-500 uppercase tracking-wide font-semibold">
                                Duration
                              </div>
                              <div className="text-slate-200 font-semibold mt-0.5">
                                {row.duration_days} days
                              </div>
                            </div>
                            <div className="p-2 rounded-lg bg-slate-900/70 border border-slate-800/70">
                              <div className="text-slate-500 uppercase tracking-wide font-semibold">
                                Price
                              </div>
                              <div className="text-slate-200 font-semibold mt-0.5">
                                {row.price_usdt > 0
                                  ? `$${fmtUsdt(row.price_usdt)} USDT`
                                  : 'Free'}
                              </div>
                            </div>
                            <div className="p-2 rounded-lg bg-slate-900/70 border border-slate-800/70">
                              <div className="text-slate-500 uppercase tracking-wide font-semibold">
                                Requested
                              </div>
                              <div className="text-slate-200 font-semibold mt-0.5">
                                {fmtDate(row.created_at)}
                              </div>
                            </div>
                            <div className="p-2 rounded-lg bg-slate-900/70 border border-slate-800/70">
                              <div className="text-slate-500 uppercase tracking-wide font-semibold">
                                {row.status === 'active' ? 'Expires' : 'Started'}
                              </div>
                              <div className="text-slate-200 font-semibold mt-0.5">
                                {row.status === 'active'
                                  ? fmtDate(row.expires_at)
                                  : fmtDate(row.started_at)}
                              </div>
                            </div>
                            {row.amount_received_usdt != null &&
                              Number(row.amount_received_usdt) > 0 && (
                                <div className="p-2 rounded-lg bg-slate-900/70 border border-slate-800/70">
                                  <div className="text-slate-500 uppercase tracking-wide font-semibold">
                                    Received
                                  </div>
                                  <div className="text-emerald-300 font-semibold mt-0.5">
                                    ${fmtUsdt(Number(row.amount_received_usdt))} USDT
                                  </div>
                                </div>
                              )}
                            {row.verified_at && (
                              <div className="p-2 rounded-lg bg-slate-900/70 border border-slate-800/70">
                                <div className="text-slate-500 uppercase tracking-wide font-semibold">
                                  Verified
                                </div>
                                <div className="text-slate-200 font-semibold mt-0.5">
                                  {fmtDate(row.verified_at)}
                                </div>
                              </div>
                            )}
                            {row.pay_address && (
                              <div className="col-span-2 p-2 rounded-lg bg-slate-900/70 border border-slate-800/70">
                                <div className="text-slate-500 uppercase tracking-wide font-semibold">
                                  Payment address (USDT BEP20)
                                </div>
                                <div className="flex items-start gap-1.5 mt-0.5">
                                  <code className="text-[10px] font-mono text-amber-300 break-all flex-1">
                                    {row.pay_address}
                                  </code>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void copy(row.pay_address || '', `hist-${row.id}-addr`)
                                    }
                                    className="p-1 rounded text-slate-400 hover:text-amber-300"
                                    title="Copy address"
                                  >
                                    {copied === `hist-${row.id}-addr` ? (
                                      <Check className="w-3 h-3 text-emerald-400" />
                                    ) : (
                                      <Copy className="w-3 h-3" />
                                    )}
                                  </button>
                                </div>
                              </div>
                            )}
                            {row.tx_hash && (
                              <div className="col-span-2 p-2 rounded-lg bg-slate-900/70 border border-slate-800/70">
                                <div className="text-slate-500 uppercase tracking-wide font-semibold">
                                  Transaction hash
                                </div>
                                <div className="flex items-start gap-1.5 mt-0.5">
                                  <code className="text-[10px] font-mono text-sky-300 break-all flex-1">
                                    {row.tx_hash}
                                  </code>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void copy(row.tx_hash || '', `hist-${row.id}-tx`)
                                    }
                                    className="p-1 rounded text-slate-400 hover:text-amber-300"
                                    title="Copy transaction hash"
                                  >
                                    {copied === `hist-${row.id}-tx` ? (
                                      <Check className="w-3 h-3 text-emerald-400" />
                                    ) : (
                                      <Copy className="w-3 h-3" />
                                    )}
                                  </button>
                                </div>
                              </div>
                            )}
                            {row.rejection_reason && (
                              <div className="col-span-2 p-2 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-300">
                                <div className="font-semibold uppercase tracking-wide text-[9px] text-rose-400">
                                  Note
                                </div>
                                <div className="mt-0.5 break-words">
                                  {row.rejection_reason}
                                </div>
                              </div>
                            )}
                          </div>

                          {(canResume || clearable) && (
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              {canResume && (
                                <button
                                  type="button"
                                  onClick={() => void handleResumePayment(row)}
                                  disabled={rowBusy}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 text-[11px] font-bold hover:from-amber-400 hover:to-yellow-300 disabled:opacity-50 transition"
                                >
                                  {rowBusy ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <PlayCircle className="w-3.5 h-3.5" />
                                  )}
                                  {row.status === 'awaiting_payment'
                                    ? 'Pay this plan'
                                    : 'Continue payment'}
                                </button>
                              )}
                              {clearable && (
                                <button
                                  type="button"
                                  onClick={() => void handleClearHistory(row)}
                                  disabled={rowBusy}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 hover:bg-rose-500/20 text-[11px] font-semibold disabled:opacity-50 transition"
                                >
                                  {rowBusy ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Trash2 className="w-3.5 h-3.5" />
                                  )}
                                  {isPending ? 'Cancel & clear' : 'Clear'}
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
          </div>

          <div className="rounded-3xl bg-slate-900 border border-slate-800 p-4 space-y-3">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              Auto-claim log
            </h2>
            {claims.length === 0 ? (
              <p className="text-[11px] text-slate-500 py-3 text-center">No automatic claims yet.</p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {claims.map((claim) => (
                  <div
                    key={claim.id}
                    className="p-2.5 rounded-xl bg-slate-950 border border-slate-800/80 flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="text-xs font-semibold text-emerald-300">
                        +{Number(claim.claimed_amount).toFixed(4)} DCOIN
                      </div>
                      <div className="text-[10px] text-slate-500">{fmtDate(claim.created_at)}</div>
                    </div>
                    <span className="text-[10px] text-slate-400 capitalize">{claim.status}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <p className="text-center text-[10px] text-slate-500 flex items-center justify-center gap-1.5">
        <ShieldCheck className="w-3 h-3 text-emerald-500" />
        Payments are verified on BNB Smart Chain. The assistant never touches your wallet keys.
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
