import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bot,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  ExternalLink,
  Gift,
  GripVertical,
  ImageIcon,
  Layers,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  Trophy,
  Users,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { ImageField } from './ImageField';
import { MiningAssistantService } from '../../services/miningAssistant';
import { StorageService } from '../../services/storage';
import {
  MiningAssistantAdminOverview,
  MiningAssistantAdminSubscription,
  MiningAssistantPlan,
  MiningAssistantPrizeTier,
  MiningAssistantPrizeTierKey,
  MiningAssistantPrizeWinner,
  MiningAssistantSection,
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

const toDateTimeLocal = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(
    d.getMinutes()
  )}`;
};

const BUILTIN_BLOCKS: Array<{ key: string; label: string }> = [
  { key: 'hero', label: 'Page header & hero' },
  { key: 'prize', label: 'Prize pools & winners' },
  { key: 'usage', label: 'Live usage count' },
  { key: 'plans', label: 'Price plans' },
  { key: 'payment', label: 'Payment card' },
  { key: 'activations', label: 'Activations & auto-claim log' },
];
const BUILTIN_KEY_SET = new Set(BUILTIN_BLOCKS.map((b) => b.key));

const TIER_KEYS: MiningAssistantPrizeTierKey[] = ['weekly', 'monthly', 'annual'];
const TIER_OPTIONS = [
  { value: '', label: 'No prize tier' },
  { value: 'weekly', label: 'Weekly prize' },
  { value: 'monthly', label: 'Monthly prize' },
  { value: 'annual', label: 'Annual prize' },
];
const PERIOD_UNITS = [
  { value: 'weeks', label: 'Weeks' },
  { value: 'months', label: 'Months' },
  { value: 'years', label: 'Years' },
];
const TIER_LABEL: Record<string, string> = {
  weekly: 'Weekly',
  monthly: 'Monthly',
  annual: 'Annual',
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
  prize_tier: '',
});

const emptySection = (): Partial<MiningAssistantSection> => ({
  title: '',
  body: '',
  image_url: '',
  image_alt: '',
  link_label: '',
  link_url: '',
  is_published: true,
  sort_order: 0,
});

const emptyWinner = (): Partial<MiningAssistantPrizeWinner> => ({
  tier: 'weekly',
  user_id: '',
  winner_name: '',
  prize_amount: 0,
  prize_currency: 'DC',
  plan_name: '',
  round_label: '',
  note: '',
  is_published: true,
  awarded_at: new Date().toISOString(),
});

const defaultTiers = (): MiningAssistantPrizeTier[] => [
  {
    tier: 'weekly',
    label: 'Weekly prize',
    required_cycles: 3,
    period_unit: 'weeks',
    pool_amount: 0,
    currency: 'DC',
    is_active: true,
  },
  {
    tier: 'monthly',
    label: 'Monthly prize',
    required_cycles: 3,
    period_unit: 'months',
    pool_amount: 0,
    currency: 'DC',
    is_active: true,
  },
  {
    tier: 'annual',
    label: 'Annual prize',
    required_cycles: 3,
    period_unit: 'years',
    pool_amount: 0,
    currency: 'DC',
    is_active: true,
  },
];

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
  const [settingsError, setSettingsError] = useState<string | null>(null);

  const [overview, setOverview] = useState<MiningAssistantAdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editingPlan, setEditingPlan] = useState<Partial<MiningAssistantPlan> | null>(null);
  const [planBusy, setPlanBusy] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const [deletingPlan, setDeletingPlan] = useState<MiningAssistantPlan | null>(null);

  const [editingSection, setEditingSection] = useState<Partial<MiningAssistantSection> | null>(
    null
  );
  const [sectionBusy, setSectionBusy] = useState(false);
  const [sectionError, setSectionError] = useState<string | null>(null);
  const [deletingSection, setDeletingSection] = useState<MiningAssistantSection | null>(null);

  const [editingWinner, setEditingWinner] = useState<Partial<MiningAssistantPrizeWinner> | null>(
    null
  );
  const [winnerBusy, setWinnerBusy] = useState(false);
  const [winnerError, setWinnerError] = useState<string | null>(null);
  const [deletingWinner, setDeletingWinner] = useState<MiningAssistantPrizeWinner | null>(null);

  const [drawTier, setDrawTier] = useState<MiningAssistantPrizeTierKey>('weekly');
  const [drawCount, setDrawCount] = useState(3);
  const [drawAmount, setDrawAmount] = useState('');
  const [drawNote, setDrawNote] = useState('');
  const [drawBusy, setDrawBusy] = useState(false);
  const [drawNotice, setDrawNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const [tierDrafts, setTierDrafts] = useState<Record<string, MiningAssistantPrizeTier>>({});
  const [tierBusy, setTierBusy] = useState<string | null>(null);
  const [tierNotice, setTierNotice] = useState<string | null>(null);

  const [selectedSub, setSelectedSub] = useState<MiningAssistantAdminSubscription | null>(null);
  const [subBusy, setSubBusy] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'pending' | 'other'>('all');
  const [copied, setCopied] = useState<string | null>(null);

  const syncTierDrafts = useCallback((tiers?: MiningAssistantPrizeTier[]) => {
    const list = tiers && tiers.length ? tiers : defaultTiers();
    const next: Record<string, MiningAssistantPrizeTier> = {};
    for (const tier of defaultTiers()) {
      const found = list.find((item) => item.tier === tier.tier);
      next[tier.tier] = { ...tier, ...(found || {}) };
    }
    setTierDrafts(next);
  }, []);

  const refresh = useCallback(async () => {
    const data = await MiningAssistantService.adminOverview();
    if (!data) {
      setError(
        'Could not load assistant data. Make sure the latest database migration is applied and you are signed in as an admin.'
      );
    } else {
      setError(null);
      setOverview(data);
      const normalized = StorageService.normalizeMiningAssistantSettings({
        ...StorageService.getMiningAssistantSettings(),
        ...(data.settings || {}),
      });
      setSettings(normalized);
      syncTierDrafts(data.prize_tiers);
    }
    setLoading(false);
  }, [syncTierDrafts]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const sections = overview?.sections || [];
  const winners = overview?.prize_winners || [];
  const members = overview?.members || [];
  const prizeTiers = useMemo(
    () => TIER_KEYS.map((key) => tierDrafts[key]).filter(Boolean),
    [tierDrafts]
  );
  const tierByKey = useMemo(
    () => new Map(prizeTiers.map((tier) => [tier.tier, tier])),
    [prizeTiers]
  );

  const layoutKeys = useMemo(() => {
    const allSections = [...sections].sort(
      (a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at)
    );
    const raw = Array.isArray(settings.pageLayout) ? settings.pageLayout : [];
    const out: string[] = [];
    const seen = new Set<string>();
    for (const key of raw) {
      if (typeof key !== 'string') continue;
      if (BUILTIN_KEY_SET.has(key)) {
        if (!seen.has(key)) {
          out.push(key);
          seen.add(key);
        }
      } else if (key.startsWith('custom:')) {
        const id = key.slice(7);
        if (!seen.has(key) && allSections.some((s) => s.id === id)) {
          out.push(key);
          seen.add(key);
        }
      }
    }
    for (const block of BUILTIN_BLOCKS) {
      if (!seen.has(block.key)) {
        out.push(block.key);
        seen.add(block.key);
      }
    }
    for (const section of allSections) {
      const key = `custom:${section.id}`;
      if (!seen.has(key)) {
        out.push(key);
        seen.add(key);
      }
    }
    return out;
  }, [settings.pageLayout, sections]);

  const layoutLabel = (key: string) => {
    if (BUILTIN_KEY_SET.has(key)) {
      return BUILTIN_BLOCKS.find((b) => b.key === key)?.label || key;
    }
    if (key.startsWith('custom:')) {
      const section = sections.find((s) => s.id === key.slice(7));
      if (section) {
        return `Custom section${section.is_published ? '' : ' (hidden)'}: ${section.title || 'Untitled'}`;
      }
    }
    return key;
  };

  const persistSettings = async (nextSettings: MiningAssistantSettings, label: string) => {
    const normalized = StorageService.normalizeMiningAssistantSettings(nextSettings);
    const result = await MiningAssistantService.adminSaveSettings(normalized);
    if (!result.success) {
      throw new Error(result.error || 'Could not save the assistant settings.');
    }
    const saved = StorageService.normalizeMiningAssistantSettings({
      ...normalized,
      ...(result.settings || {}),
    });
    StorageService.saveMiningAssistantSettings(saved);
    setSettings(saved);
    setSettingsNotice(label);
    setTimeout(() => setSettingsNotice(null), 3500);
    return saved;
  };

  const saveSettings = async () => {
    setSettingsSaving(true);
    setSettingsNotice(null);
    setSettingsError(null);
    try {
      await persistSettings(settings, 'Assistant page content, layout and settings saved to the database.');
      await refresh();
    } catch (err) {
      setSettingsError(err instanceof Error ? err.message : 'Could not save the assistant settings.');
    } finally {
      setSettingsSaving(false);
    }
  };

  const updateSetting = <K extends keyof MiningAssistantSettings>(
    key: K,
    value: MiningAssistantSettings[K]
  ) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  const moveLayoutKey = (key: string, delta: number) => {
    const current = [...layoutKeys];
    const index = current.indexOf(key);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= current.length) return;
    [current[index], current[target]] = [current[target], current[index]];
    updateSetting('pageLayout', current);
  };

  const copyText = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(value);
      setTimeout(() => setCopied(null), 1500);
    } catch {}
  };

  /* ---------------- Plans ---------------- */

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
        prize_tier: editingPlan.prize_tier || '',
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

  /* ---------------- Sections ---------------- */

  const saveSection = async () => {
    if (!editingSection) return;
    setSectionBusy(true);
    setSectionError(null);
    try {
      const result = await MiningAssistantService.adminSaveSection({
        id: editingSection.id,
        title: editingSection.title || '',
        body: editingSection.body || '',
        image_url: editingSection.image_url || '',
        image_alt: editingSection.image_alt || '',
        link_label: editingSection.link_label || '',
        link_url: editingSection.link_url || '',
        is_published: editingSection.is_published !== false,
        sort_order: Number(editingSection.sort_order || 0),
      });
      if (!result.success || !result.section) {
        setSectionError(result.error || 'Could not save the section.');
        return;
      }
      const saved = result.section;
      const wasNew = !editingSection.id;
      setEditingSection(null);
      if (wasNew) {
        const next = { ...settings, pageLayout: [...layoutKeys, `custom:${saved.id}`] };
        try {
          await persistSettings(next, 'Section saved and added to the page.');
        } catch (err) {
          setSectionError(err instanceof Error ? err.message : 'Section saved, but layout update failed.');
        }
      } else {
        setSettings({ ...settings });
      }
      await refresh();
    } finally {
      setSectionBusy(false);
    }
  };

  const removeSection = async () => {
    if (!deletingSection) return;
    setSectionBusy(true);
    try {
      const result = await MiningAssistantService.adminDeleteSection(deletingSection.id);
      if (!result.success) {
        setSectionError(result.error || 'Could not delete the section.');
        return;
      }
      const id = deletingSection.id;
      setDeletingSection(null);
      const nextLayout = layoutKeys.filter((key) => key !== `custom:${id}`);
      try {
        await persistSettings({ ...settings, pageLayout: nextLayout }, 'Section deleted.');
      } catch (err) {
        setSectionError(err instanceof Error ? err.message : 'Could not update the layout.');
      }
      await refresh();
    } finally {
      setSectionBusy(false);
    }
  };

  const moveSection = async (section: MiningAssistantSection, delta: number) => {
    const ordered = [...sections].sort(
      (a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at)
    );
    const index = ordered.findIndex((s) => s.id === section.id);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= ordered.length) return;
    [ordered[index], ordered[target]] = [ordered[target], ordered[index]];
    setSectionBusy(true);
    setSectionError(null);
    try {
      for (let i = 0; i < ordered.length; i += 1) {
        if (Number(ordered[i].sort_order) === i) continue;
        const res = await MiningAssistantService.adminSaveSection({
          ...ordered[i],
          sort_order: i,
        });
        if (!res.success) {
          setSectionError(res.error || 'Could not reorder sections.');
          break;
        }
      }
      await refresh();
    } finally {
      setSectionBusy(false);
    }
  };

  /* ---------------- Prize tiers ---------------- */

  const saveTier = async (tierKey: MiningAssistantPrizeTierKey) => {
    const draft = tierDrafts[tierKey];
    if (!draft) return;
    setTierBusy(tierKey);
    setTierNotice(null);
    try {
      const result = await MiningAssistantService.adminSavePrizeTier({
        tier: tierKey,
        label: draft.label,
        required_cycles: Number(draft.required_cycles || 3),
        period_unit: draft.period_unit,
        pool_amount: Number(draft.pool_amount || 0),
        currency: draft.currency || 'DC',
        is_active: Boolean(draft.is_active),
      });
      if (!result.success) {
        setTierNotice(result.error || 'Could not save the prize tier.');
        return;
      }
      setTierNotice(`${TIER_LABEL[tierKey]} prize settings saved.`);
      setTimeout(() => setTierNotice(null), 3000);
      await refresh();
    } finally {
      setTierBusy(null);
    }
  };

  const updateTierDraft = (
    tierKey: MiningAssistantPrizeTierKey,
    patch: Partial<MiningAssistantPrizeTier>
  ) => {
    setTierDrafts((prev) => ({
      ...prev,
      [tierKey]: { ...prev[tierKey], ...patch },
    }));
  };

  /* ---------------- Winners ---------------- */

  const openWinnerEditor = (winner?: MiningAssistantPrizeWinner) => {
    setWinnerError(null);
    setEditingWinner(winner ? { ...winner } : emptyWinner());
  };

  const saveWinner = async () => {
    if (!editingWinner) return;
    setWinnerBusy(true);
    setWinnerError(null);
    try {
      const result = await MiningAssistantService.adminSavePrizeWinner({
        id: editingWinner.id,
        tier: editingWinner.tier || 'weekly',
        user_id: editingWinner.user_id || null,
        winner_name: editingWinner.winner_name || '',
        prize_amount: Number(editingWinner.prize_amount || 0),
        prize_currency: editingWinner.prize_currency || 'DC',
        plan_name: editingWinner.plan_name || '',
        round_label: editingWinner.round_label || '',
        note: editingWinner.note || '',
        is_published: editingWinner.is_published !== false,
        awarded_at: editingWinner.awarded_at || new Date().toISOString(),
      });
      if (!result.success) {
        setWinnerError(result.error || 'Could not save the prize winner.');
        return;
      }
      setEditingWinner(null);
      await refresh();
    } finally {
      setWinnerBusy(false);
    }
  };

  const removeWinner = async () => {
    if (!deletingWinner) return;
    setWinnerBusy(true);
    try {
      const result = await MiningAssistantService.adminDeletePrizeWinner(deletingWinner.id);
      if (!result.success) {
        setWinnerError(result.error || 'Could not delete the prize winner.');
        return;
      }
      setDeletingWinner(null);
      await refresh();
    } finally {
      setWinnerBusy(false);
    }
  };

  const runLottery = async () => {
    setDrawBusy(true);
    setDrawNotice(null);
    try {
      const result = await MiningAssistantService.adminDrawLottery(
        drawTier,
        Number(drawCount || 3),
        drawAmount.trim() === '' ? null : Number(drawAmount),
        drawNote.trim() || undefined
      );
      if (!result.success) {
        setDrawNotice({ tone: 'err', text: result.error || 'Could not run the lottery draw.' });
        return;
      }
      setDrawNotice({
        tone: 'ok',
        text:
          result.message ||
          `Drew ${result.drawn_count || 0} winner${(result.drawn_count || 0) === 1 ? '' : 's'}.`,
      });
      await refresh();
    } finally {
      setDrawBusy(false);
    }
  };

  /* ---------------- Activations ---------------- */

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

  const eligibleUsers = overview?.eligible_users || [];
  const drawTierInfo = tierByKey.get(drawTier);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-white flex items-center gap-2">
            <Bot className="w-5 h-5 text-purple-400" />
            Mining Assistant
          </h1>
          <p className="text-xs text-slate-400">
            Build the assistant page, publish prize pools & winners, manage plans and review every
            activation.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refresh()}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-200 hover:border-amber-500/40 transition"
        >
          {loading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <RefreshCw className="w-3.5 h-3.5" />
          )}
          Refresh
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
          {error}
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2">
        {[
          { label: 'Total', value: stats?.total_subscriptions ?? 0, icon: Users },
          { label: 'Active', value: stats?.active_subscriptions ?? 0, icon: CheckCircle2 },
          { label: 'Active users', value: stats?.active_users ?? 0, icon: Sparkles },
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

      {/* Global publish toggle + page content settings */}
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
            onClick={() => updateSetting('enabled', !settings.enabled)}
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

        <div className="space-y-3">
          <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-amber-400" />
            Page header
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-300">Eyebrow label</span>
              <input
                value={settings.pageHeaderLabel}
                onChange={(e) => updateSetting('pageHeaderLabel', e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-300">Header title</span>
              <input
                value={settings.pageHeaderTitle}
                onChange={(e) => updateSetting('pageHeaderTitle', e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="text-[11px] font-semibold text-slate-300">Header subtitle</span>
              <input
                value={settings.pageHeaderSubtitle}
                onChange={(e) => updateSetting('pageHeaderSubtitle', e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
              />
            </label>
          </div>
        </div>

        <div className="space-y-3 pt-3 border-t border-slate-800/70">
          <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-purple-400" />
            Hero block
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-300">Hero badge</span>
              <input
                value={settings.heroBadge}
                onChange={(e) => updateSetting('heroBadge', e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-300">Hero headline</span>
              <input
                value={settings.headline}
                onChange={(e) => updateSetting('headline', e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="text-[11px] font-semibold text-slate-300">Hero tagline</span>
              <input
                value={settings.tagline}
                onChange={(e) => updateSetting('tagline', e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-300">Hero CTA label</span>
              <input
                value={settings.heroCtaLabel}
                onChange={(e) => updateSetting('heroCtaLabel', e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-300">Hero CTA link</span>
              <input
                value={settings.heroCtaUrl}
                onChange={(e) => updateSetting('heroCtaUrl', e.target.value)}
                placeholder="#assistant-plans"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
              />
            </label>
            <div className="sm:col-span-2">
              <ImageField
                label="Hero image"
                value={settings.heroImageUrl}
                onChange={(value) => updateSetting('heroImageUrl', value)}
                previewClassName="h-16 w-16 rounded-xl object-contain bg-slate-950 border border-slate-800 p-1"
              />
            </div>
          </div>
        </div>

        <div className="space-y-3 pt-3 border-t border-slate-800/70">
          <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
            <Trophy className="w-3.5 h-3.5 text-amber-400" />
            Prize & usage sections
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-300">Prize section title</span>
              <input
                value={settings.prizeSectionTitle}
                onChange={(e) => updateSetting('prizeSectionTitle', e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-300">Prize section subtitle</span>
              <input
                value={settings.prizeSectionSubtitle}
                onChange={(e) => updateSetting('prizeSectionSubtitle', e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="text-[11px] font-semibold text-slate-300">Prize rules text</span>
              <textarea
                rows={3}
                value={settings.prizeRulesText}
                onChange={(e) => updateSetting('prizeRulesText', e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500 resize-y"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-300">Usage section title</span>
              <input
                value={settings.usageSectionTitle}
                onChange={(e) => updateSetting('usageSectionTitle', e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-300">Usage section subtitle</span>
              <input
                value={settings.usageSectionSubtitle}
                onChange={(e) => updateSetting('usageSectionSubtitle', e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
              />
            </label>
          </div>
        </div>

        <div className="space-y-3 pt-3 border-t border-slate-800/70">
          <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
            <Gift className="w-3.5 h-3.5 text-emerald-400" />
            Price plans block
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-300">Plans title</span>
              <input
                value={settings.plansTitle}
                onChange={(e) => updateSetting('plansTitle', e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-300">Plans subtitle</span>
              <input
                value={settings.plansSubtitle}
                onChange={(e) => updateSetting('plansSubtitle', e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
              />
            </label>
          </div>
        </div>

        <div className="space-y-3 pt-3 border-t border-slate-800/70">
          <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
            <Wallet className="w-3.5 h-3.5 text-amber-400" />
            Payment card & payment settings
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-300">Payment card title</span>
              <input
                value={settings.paymentCardTitle}
                onChange={(e) => updateSetting('paymentCardTitle', e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-300">Payment card subtitle</span>
              <input
                value={settings.paymentCardSubtitle}
                onChange={(e) => updateSetting('paymentCardSubtitle', e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="text-[11px] font-semibold text-slate-300">Payment card footer note</span>
              <input
                value={settings.paymentCardFooterNote}
                onChange={(e) => updateSetting('paymentCardFooterNote', e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
              />
            </label>
            <div className="sm:col-span-2">
              <ImageField
                label="Payment card image"
                value={settings.paymentCardImageUrl}
                onChange={(value) => updateSetting('paymentCardImageUrl', value)}
                previewClassName="h-16 w-24 rounded-xl object-cover bg-slate-950 border border-slate-800"
              />
            </div>
            <label className="space-y-1 sm:col-span-2">
              <span className="text-[11px] font-semibold text-slate-300">
                USDT (BEP20) receiving address
              </span>
              <input
                value={settings.payAddress}
                onChange={(e) => updateSetting('payAddress', e.target.value.trim())}
                spellCheck={false}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-amber-300 focus:outline-none focus:border-amber-500"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-300">USDT contract (BEP20)</span>
              <input
                value={settings.tokenContract}
                onChange={(e) => updateSetting('tokenContract', e.target.value.trim())}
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
                  updateSetting('minConfirmations', Number(e.target.value) || 1)
                }
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="text-[11px] font-semibold text-slate-300">Payment instructions</span>
              <textarea
                rows={3}
                value={settings.instructions}
                onChange={(e) => updateSetting('instructions', e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500 resize-y"
              />
            </label>
          </div>
        </div>

        {/* Page section order */}
        <div className="space-y-3 pt-3 border-t border-slate-800/70">
          <div>
            <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-sky-400" />
              Page section order
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Use the arrows to reorder built-in blocks and custom sections. Save & publish settings
              to apply the order to the assistant page.
            </p>
          </div>
          <div className="space-y-2">
            {layoutKeys.map((key, index) => (
              <div
                key={key}
                className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-950 border border-slate-800"
              >
                <GripVertical className="w-3.5 h-3.5 text-slate-600 flex-shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-white truncate">
                    {layoutLabel(key)}
                  </div>
                  <div className="text-[10px] text-slate-500 font-mono truncate">{key}</div>
                </div>
                <button
                  type="button"
                  onClick={() => moveLayoutKey(key, -1)}
                  disabled={index === 0}
                  title="Move up"
                  className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-amber-300 disabled:opacity-30"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => moveLayoutKey(key, 1)}
                  disabled={index === layoutKeys.length - 1}
                  title="Move down"
                  className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-amber-300 disabled:opacity-30"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {settingsError && (
          <p className="text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl p-2">
            {settingsError}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void saveSettings()}
            disabled={settingsSaving}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 font-bold text-xs hover:from-amber-400 hover:to-yellow-300 transition disabled:opacity-60"
          >
            {settingsSaving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            Save & publish settings
          </button>
          {settingsNotice && <span className="text-[11px] text-emerald-400">{settingsNotice}</span>}
        </div>
      </div>

      {/* Custom sections */}
      <div className="rounded-3xl bg-slate-900 border border-slate-800 p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-white flex items-center gap-1.5">
              <ImageIcon className="w-4 h-4 text-sky-400" />
              Custom page sections
            </h2>
            <p className="text-[11px] text-slate-400">
              Add, edit, reorder or delete sections with an image, text and optional link. Hidden
              sections stay saved but are not shown on the assistant page.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setSectionError(null);
              setEditingSection(emptySection());
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400 transition"
          >
            <Plus className="w-3.5 h-3.5" />
            Add section
          </button>
        </div>

        {sectionError && (
          <p className="text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl p-2">
            {sectionError}
          </p>
        )}

        {sections.length === 0 ? (
          <p className="text-[11px] text-slate-500 text-center py-4">
            No custom sections yet. Use "Add section" to create your first one.
          </p>
        ) : (
          <div className="space-y-2">
            {[...sections]
              .sort(
                (a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at)
              )
              .map((section, index, arr) => (
                <div
                  key={section.id}
                  className="flex flex-col sm:flex-row sm:items-center gap-3 p-3 rounded-2xl bg-slate-950 border border-slate-800"
                >
                  {section.image_url ? (
                    <img
                      src={section.image_url}
                      alt={section.image_alt || section.title}
                      className="w-full sm:w-24 h-24 sm:h-16 rounded-xl object-cover border border-slate-800 flex-shrink-0"
                    />
                  ) : (
                    <div className="w-full sm:w-24 h-24 sm:h-16 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-600 flex-shrink-0">
                      <ImageIcon className="w-4 h-4" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <div className="text-xs font-semibold text-white truncate">
                        {section.title || 'Untitled section'}
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[9px] font-semibold ${
                          section.is_published
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                            : 'bg-slate-800 text-slate-400 border-slate-700'
                        }`}
                      >
                        {section.is_published ? 'Published' : 'Hidden'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 line-clamp-2 mt-0.5">
                      {section.body || 'No text yet.'}
                    </div>
                    {section.link_url && (
                      <div className="text-[10px] text-amber-300 truncate mt-0.5">
                        {section.link_label || 'Link'}: {section.link_url}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => void moveSection(section, -1)}
                      disabled={sectionBusy || index === 0}
                      title="Move up"
                      className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-amber-300 disabled:opacity-30"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void moveSection(section, 1)}
                      disabled={sectionBusy || index === arr.length - 1}
                      title="Move down"
                      className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-amber-300 disabled:opacity-30"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSectionError(null);
                        setEditingSection({ ...section });
                      }}
                      title="Edit section"
                      className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-amber-300"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingSection(section)}
                      title="Delete section"
                      className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-rose-300"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
          </div>
        )}
      </div>

      {/* Prize pools & lottery */}
      <div className="rounded-3xl bg-slate-900 border border-slate-800 p-4 sm:p-5 space-y-4">
        <div>
          <h2 className="text-sm font-bold text-white flex items-center gap-1.5">
            <Trophy className="w-4 h-4 text-amber-400" />
            Prize pools & lottery
          </h2>
          <p className="text-[11px] text-slate-400">
            Set the prize pool shown on the assistant price cards (e.g. 0000) and the number of
            consecutive paid cycles needed to qualify. Missing a cycle resets the streak.
          </p>
        </div>

        {tierNotice && <p className="text-[11px] text-emerald-400">{tierNotice}</p>}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          {TIER_KEYS.map((tierKey) => {
            const draft = tierDrafts[tierKey];
            if (!draft) return null;
            return (
              <div
                key={tierKey}
                className="p-3 rounded-2xl bg-slate-950 border border-slate-800 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold text-white">{TIER_LABEL[tierKey]} prize</div>
                  <label className="inline-flex items-center gap-1.5 text-[10px] text-slate-300">
                    <input
                      type="checkbox"
                      checked={draft.is_active}
                      onChange={(e) =>
                        updateTierDraft(tierKey, { is_active: e.target.checked })
                      }
                      className="h-3.5 w-3.5 accent-amber-500"
                    />
                    Active
                  </label>
                </div>
                <label className="block space-y-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    Label
                  </span>
                  <input
                    value={draft.label}
                    onChange={(e) => updateTierDraft(tierKey, { label: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                  />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="block space-y-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                      Prize pool
                    </span>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={draft.pool_amount}
                      onChange={(e) =>
                        updateTierDraft(tierKey, { pool_amount: Number(e.target.value) || 0 })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                      Currency
                    </span>
                    <input
                      value={draft.currency}
                      onChange={(e) =>
                        updateTierDraft(tierKey, { currency: e.target.value.toUpperCase() })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                      Consecutive cycles
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={120}
                      value={draft.required_cycles}
                      onChange={(e) =>
                        updateTierDraft(tierKey, {
                          required_cycles: Number(e.target.value) || 1,
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                      Period unit
                    </span>
                    <select
                      value={draft.period_unit}
                      onChange={(e) =>
                        updateTierDraft(tierKey, {
                          period_unit: e.target.value as MiningAssistantPrizeTier['period_unit'],
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                    >
                      {PERIOD_UNITS.map((unit) => (
                        <option key={unit.value} value={unit.value}>
                          {unit.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <p className="text-[10px] text-slate-500">
                  Price-card line: "Use assistant for the next {draft.required_cycles} consecutive{' '}
                  {draft.required_cycles === 1
                    ? draft.period_unit.replace(/s$/, '')
                    : draft.period_unit}{' '}
                  continuously and join the {Number(draft.pool_amount) > 0
                    ? `${fmt(draft.pool_amount)} ${draft.currency}`
                    : draft.currency}{' '}
                  prize pool."
                </p>
                <button
                  type="button"
                  onClick={() => void saveTier(tierKey)}
                  disabled={tierBusy === tierKey}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-[11px] hover:bg-amber-400 transition disabled:opacity-60"
                >
                  {tierBusy === tierKey ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  Save {TIER_LABEL[tierKey].toLowerCase()} pool
                </button>
              </div>
            );
          })}
        </div>

        {/* Lottery draw */}
        <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              Run lottery draw
            </h3>
            <span className="text-[10px] text-slate-500">
              Only users with consecutive paid cycles qualify.
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <label className="space-y-1">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                Tier
              </span>
              <select
                value={drawTier}
                onChange={(e) => setDrawTier(e.target.value as MiningAssistantPrizeTierKey)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
              >
                {TIER_KEYS.map((key) => (
                  <option key={key} value={key}>
                    {TIER_LABEL[key]} prize
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                Winners
              </span>
              <input
                type="number"
                min={1}
                max={20}
                value={drawCount}
                onChange={(e) => setDrawCount(Number(e.target.value) || 1)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                Prize amount (optional)
              </span>
              <input
                type="number"
                min={0}
                step="0.01"
                value={drawAmount}
                onChange={(e) => setDrawAmount(e.target.value)}
                placeholder={String(drawTierInfo?.pool_amount ?? 0)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                Round label / note
              </span>
              <input
                value={drawNote}
                onChange={(e) => setDrawNote(e.target.value)}
                placeholder="Lottery draw winner"
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
              />
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void runLottery()}
              disabled={drawBusy}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 font-bold text-xs hover:from-amber-400 hover:to-yellow-300 transition disabled:opacity-60"
            >
              {drawBusy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Trophy className="w-3.5 h-3.5" />
              )}
              Draw winners
            </button>
            {drawNotice && (
              <span
                className={`text-[11px] ${
                  drawNotice.tone === 'ok' ? 'text-emerald-400' : 'text-rose-300'
                }`}
              >
                {drawNotice.text}
              </span>
            )}
          </div>
          {eligibleUsers.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <div className="text-[10px] uppercase tracking-wide text-slate-500 font-semibold">
                User streaks
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto pr-1">
                {eligibleUsers.map((u) => (
                  <div
                    key={u.user_id}
                    className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-[10px] text-slate-300"
                  >
                    <div className="font-semibold text-white truncate">
                      {u.username || u.email || u.user_id}
                    </div>
                    <div className="mt-0.5 space-y-0.5">
                      {u.tiers.map((t) => (
                        <div key={t.tier} className="flex items-center justify-between gap-2">
                          <span className="text-slate-400">
                            {TIER_LABEL[t.tier]}: {t.streak}/{t.required_cycles}
                          </span>
                          <span
                            className={
                              t.eligible ? 'text-emerald-300 font-semibold' : 'text-slate-500'
                            }
                          >
                            {t.eligible ? 'Contestant' : 'Not yet'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Winners list */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
              <Crown className="w-3.5 h-3.5 text-amber-400" />
              Prize winners
            </h3>
            <button
              type="button"
              onClick={() => openWinnerEditor()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-[11px] hover:bg-amber-400 transition"
            >
              <Plus className="w-3.5 h-3.5" />
              Add winner
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-[10px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="py-2 pr-3">Winner</th>
                  <th className="py-2 pr-3">Tier</th>
                  <th className="py-2 pr-3">Prize</th>
                  <th className="py-2 pr-3">Round / date</th>
                  <th className="py-2 pr-3">State</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {winners.map((winner) => (
                  <tr key={winner.id} className="border-t border-slate-800/80">
                    <td className="py-2.5 pr-3">
                      <div className="font-semibold text-white">
                        {winner.winner_name || 'Winner'}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {winner.user_username || winner.user_email || 'No linked account'}
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 text-slate-300">
                      {TIER_LABEL[winner.tier] || winner.tier}
                    </td>
                    <td className="py-2.5 pr-3 text-emerald-300 font-semibold">
                      {fmt(winner.prize_amount)} {winner.prize_currency}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-400">
                      <div>{winner.round_label || '—'}</div>
                      <div className="text-[10px] text-slate-500">{fmtDate(winner.awarded_at)}</div>
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${
                          winner.is_published
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                            : 'bg-slate-800 text-slate-400 border-slate-700'
                        }`}
                      >
                        {winner.is_published ? 'Published' : 'Hidden'}
                      </span>
                    </td>
                    <td className="py-2.5 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => openWinnerEditor(winner)}
                          className="p-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 hover:text-amber-300"
                          title="Edit winner"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingWinner(winner)}
                          className="p-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 hover:text-rose-300"
                          title="Delete winner"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {winners.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-4 text-center text-slate-500">
                      No prize winners yet. Run a lottery draw or add a winner manually.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Plans */}
      <div className="rounded-3xl bg-slate-900 border border-slate-800 p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-white">Price plans</h2>
            <p className="text-[11px] text-slate-400">
              First purchase price applies once per plan; renewals use the regular price. Link a
              plan to a prize tier to show that tier's prize-pool line on the plan card.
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
                <th className="py-2 pr-3">Prize tier</th>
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
                  <td className="py-2.5 pr-3 text-slate-300">
                    {plan.prize_tier ? TIER_LABEL[plan.prize_tier] || plan.prize_tier : '—'}
                  </td>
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
                  <td colSpan={7} className="py-4 text-center text-slate-500">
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
                    {sub.prize_tier ? (
                      <div className="text-[10px] text-slate-500">
                        {TIER_LABEL[sub.prize_tier] || sub.prize_tier} prize tier
                      </div>
                    ) : null}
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
                <span className="text-[11px] font-semibold text-slate-300">Prize tier</span>
                <select
                  value={editingPlan.prize_tier || ''}
                  onChange={(e) =>
                    setEditingPlan({ ...editingPlan, prize_tier: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                >
                  {TIER_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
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
                onClick={() => void savePlan()}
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

      {/* Section editor */}
      {editingSection && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-3xl bg-slate-900 border border-slate-800 p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-sky-400" />
                {editingSection.id ? 'Edit custom section' : 'New custom section'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingSection(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <ImageField
                label="Section image"
                value={editingSection.image_url || ''}
                onChange={(value) => setEditingSection({ ...editingSection, image_url: value })}
                previewClassName="h-20 w-28 rounded-xl object-cover bg-slate-950 border border-slate-800"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-300">Title</span>
                  <input
                    value={editingSection.title || ''}
                    onChange={(e) => setEditingSection({ ...editingSection, title: e.target.value })}
                    placeholder="Section heading"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-300">
                    Image alt text
                  </span>
                  <input
                    value={editingSection.image_alt || ''}
                    onChange={(e) =>
                      setEditingSection({ ...editingSection, image_alt: e.target.value })
                    }
                    placeholder="Describe the image"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-300">Text / body</span>
                <textarea
                  rows={5}
                  value={editingSection.body || ''}
                  onChange={(e) => setEditingSection({ ...editingSection, body: e.target.value })}
                  placeholder="Write the section content…"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500 resize-y"
                />
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-300">Link label</span>
                  <input
                    value={editingSection.link_label || ''}
                    onChange={(e) =>
                      setEditingSection({ ...editingSection, link_label: e.target.value })
                    }
                    placeholder="Learn more"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-300">Link URL</span>
                  <input
                    value={editingSection.link_url || ''}
                    onChange={(e) =>
                      setEditingSection({ ...editingSection, link_url: e.target.value })
                    }
                    placeholder="https://… or /mining"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-300">Sort order</span>
                  <input
                    type="number"
                    value={editingSection.sort_order ?? 0}
                    onChange={(e) =>
                      setEditingSection({ ...editingSection, sort_order: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                  />
                </label>
                <label className="inline-flex items-center gap-2 text-[11px] text-slate-300 sm:mt-5">
                  <input
                    type="checkbox"
                    checked={editingSection.is_published !== false}
                    onChange={(e) =>
                      setEditingSection({ ...editingSection, is_published: e.target.checked })
                    }
                    className="h-3.5 w-3.5 accent-amber-500"
                  />
                  Published on the assistant page
                </label>
              </div>
            </div>

            {sectionError && (
              <p className="text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl p-2">
                {sectionError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setEditingSection(null)}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void saveSection()}
                disabled={sectionBusy}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400 transition disabled:opacity-60"
              >
                {sectionBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                Save section
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Winner editor */}
      {editingWinner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl bg-slate-900 border border-slate-800 p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-400" />
                {editingWinner.id ? 'Edit prize winner' : 'Add prize winner'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingWinner(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-300">Prize tier</span>
                <select
                  value={editingWinner.tier || 'weekly'}
                  onChange={(e) =>
                    setEditingWinner({
                      ...editingWinner,
                      tier: e.target.value as MiningAssistantPrizeTierKey,
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                >
                  {TIER_KEYS.map((key) => (
                    <option key={key} value={key}>
                      {TIER_LABEL[key]} prize
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-300">Linked member</span>
                <select
                  value={editingWinner.user_id || ''}
                  onChange={(e) => {
                    const id = e.target.value;
                    const member = members.find((m) => m.id === id);
                    setEditingWinner({
                      ...editingWinner,
                      user_id: id || null,
                      winner_name:
                        editingWinner.winner_name || member?.username || member?.email || '',
                    });
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                >
                  <option value="">No linked account</option>
                  {members.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.username || member.email || member.id}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-300">Winner name</span>
                <input
                  value={editingWinner.winner_name || ''}
                  onChange={(e) =>
                    setEditingWinner({ ...editingWinner, winner_name: e.target.value })
                  }
                  placeholder="Display name"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-300">Plan name</span>
                <input
                  value={editingWinner.plan_name || ''}
                  onChange={(e) =>
                    setEditingWinner({ ...editingWinner, plan_name: e.target.value })
                  }
                  placeholder="Weekly plan"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-300">Prize amount</span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={editingWinner.prize_amount ?? 0}
                  onChange={(e) =>
                    setEditingWinner({ ...editingWinner, prize_amount: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-300">Currency</span>
                <input
                  value={editingWinner.prize_currency || 'DC'}
                  onChange={(e) =>
                    setEditingWinner({
                      ...editingWinner,
                      prize_currency: e.target.value.toUpperCase(),
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </label>
              <label className="col-span-2 space-y-1">
                <span className="text-[11px] font-semibold text-slate-300">Round label</span>
                <input
                  value={editingWinner.round_label || ''}
                  onChange={(e) =>
                    setEditingWinner({ ...editingWinner, round_label: e.target.value })
                  }
                  placeholder="2026-12-15 Weekly draw"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </label>
              <label className="col-span-2 space-y-1">
                <span className="text-[11px] font-semibold text-slate-300">Note</span>
                <textarea
                  rows={2}
                  value={editingWinner.note || ''}
                  onChange={(e) => setEditingWinner({ ...editingWinner, note: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500 resize-y"
                />
              </label>
              <label className="col-span-2 space-y-1">
                <span className="text-[11px] font-semibold text-slate-300">Awarded at</span>
                <input
                  type="datetime-local"
                  value={toDateTimeLocal(editingWinner.awarded_at)}
                  onChange={(e) => {
                    const value = e.target.value;
                    const date = value ? new Date(value) : new Date();
                    setEditingWinner({
                      ...editingWinner,
                      awarded_at: Number.isNaN(date.getTime())
                        ? editingWinner.awarded_at
                        : date.toISOString(),
                    });
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </label>
            </div>

            <label className="inline-flex items-center gap-2 text-[11px] text-slate-300">
              <input
                type="checkbox"
                checked={editingWinner.is_published !== false}
                onChange={(e) =>
                  setEditingWinner({ ...editingWinner, is_published: e.target.checked })
                }
                className="h-3.5 w-3.5 accent-amber-500"
              />
              Published on the assistant page
            </label>

            {winnerError && (
              <p className="text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl p-2">
                {winnerError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setEditingWinner(null)}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void saveWinner()}
                disabled={winnerBusy}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400 transition disabled:opacity-60"
              >
                {winnerBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                Save winner
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete plan confirm */}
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
                onClick={() => void removePlan()}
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

      {/* Delete section confirm */}
      {deletingSection && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-3xl bg-slate-900 border border-slate-800 p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">
              Delete "{deletingSection.title || 'Untitled section'}"?
            </h3>
            <p className="text-[11px] text-slate-400">
              This removes the section from the assistant page and from the page layout.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingSection(null)}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void removeSection()}
                disabled={sectionBusy}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 text-white font-bold text-xs hover:bg-rose-500 disabled:opacity-60"
              >
                {sectionBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete winner confirm */}
      {deletingWinner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-3xl bg-slate-900 border border-slate-800 p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">
              Delete winner "{deletingWinner.winner_name}"?
            </h3>
            <p className="text-[11px] text-slate-400">
              This removes the winner from the assistant prize section.
            </p>
            {winnerError && (
              <p className="text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl p-2">
                {winnerError}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingWinner(null)}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void removeWinner()}
                disabled={winnerBusy}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 text-white font-bold text-xs hover:bg-rose-500 disabled:opacity-60"
              >
                {winnerBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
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
                  {selectedSub.mining_active &&
                  selectedSub.mining_end_time &&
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
                  onClick={() => void copyText(selectedSub.tx_hash || '')}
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
                {selectedSub.prize_tier && (
                  <div className="text-[11px] text-slate-500">
                    Prize tier: {TIER_LABEL[selectedSub.prize_tier] || selectedSub.prize_tier}
                  </div>
                )}
                {selectedSub.rejection_reason && (
                  <div className="text-[11px] text-rose-300">{selectedSub.rejection_reason}</div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-800 pt-3">
              <button
                type="button"
                onClick={() => void review(selectedSub, 'rejected')}
                disabled={subBusy}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-rose-500/30 text-rose-300 text-xs font-semibold hover:bg-rose-500/10 disabled:opacity-60"
              >
                Reject
              </button>
              <button
                type="button"
                onClick={() => void review(selectedSub, 'active')}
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
