import React, { useState } from 'react';
import {
  Megaphone,
  Save,
  Eye,
  Code2,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  MousePointerClick,
  Pickaxe,
  Zap,
  Award,
  Globe,
  Info,
  Sparkles,
  Loader2,
  ExternalLink,
} from 'lucide-react';
import { AdSlotId, AdsManagementConfig } from '../../types';
import { StorageService } from '../../services/storage';
import { AdsService } from '../../services/adsService';

const SLOT_META: Record<AdSlotId, { title: string; hint: string; icon: React.ElementType }> = {
  claim: {
    title: 'Claim Reward Ad (legacy)',
    hint: 'Not rendered inline anymore. Use the Claim/Start interstitial bridge above.',
    icon: Award,
  },
  start_mining: {
    title: 'Start Mining Ad (legacy)',
    hint: 'Not rendered inline anymore. Use the Claim/Start interstitial bridge above.',
    icon: Pickaxe,
  },
  boost_mining: {
    title: 'Boost Mining Ad (legacy)',
    hint: 'Not rendered inline anymore. Use the Boost rewarded bridge above.',
    icon: Zap,
  },
};

const SAMPLE_SNIPPET = `<!-- Paste any ad network code or a custom HTML banner -->
<a href="https://example.com" target="_blank" rel="noopener"
   style="display:block;padding:12px;border-radius:12px;background:linear-gradient(90deg,#f59e0b,#fbbf24);color:#020617;font-weight:700;text-align:center;text-decoration:none;font-family:system-ui,sans-serif;">
  🚀 Your ad banner here — click to visit
</a>`;

const MONETAG_HEAD_TEMPLATE = `<!-- Monetag Multitag — replace ZONE_ID with your real zone id from the Monetag dashboard -->
<script src="https://libtl.com/sdk.js" data-zone="ZONE_ID" data-sdk="show-ZONE_ID"></script>`;

const MONETAG_BODY_TEMPLATE = `<!-- Optional: paste a second Monetag zone (in-page push / vignette / interstitial) here.
     Replace ZONE_ID with the matching zone id. -->
<script src="https://libtl.com/sdk.js" data-zone="ZONE_ID" data-sdk="show-ZONE_ID"></script>`;

const INTERSTITIAL_TEMPLATE = `<!-- Must define window.dcoineShowInterstitial(slot, done) -->
<script>
  window.dcoineShowInterstitial = function (slot, done) {
    // slot === 'claim' or 'start_mining'
    // Show your network's interstitial here, then call:
    //   done('skipped')     -> ad closed (claim/start continues)
    //   done('unavailable') -> no fill / ad blocker (claim/start continues)
    //
    // Example shape (replace with your zone's real function):
    //   show_INTERSTITIAL_ZONE();
    //   setTimeout(function () { done('skipped'); }, 5000);
    done('unavailable');
  };
</script>`;

const REWARDED_TEMPLATE = `<!-- Must define window.dcoineShowRewardedAd(done) -->
<script>
  window.dcoineShowRewardedAd = function (done) {
    // Show your network's rewarded ad here.
    // Call done('rewarded') ONLY after the ad finishes and the user earned it.
    //   done('skipped')     -> user closed early (no bonus)
    //   done('unavailable') -> no fill / ad blocker (no bonus)
    //
    // Example shape (replace with your zone's real callbacks):
    //   show_REWARDED_ZONE({
    //     onComplete: function () { done('rewarded'); },
    //     onClose:    function () { done('skipped'); },
    //     onError:    function () { done('unavailable'); }
    //   });
    done('unavailable');
  };
</script>`;

const REWARDED_TEST_BRIDGE = `<!-- TEST BRIDGE — remove before going live -->
<script>
  window.dcoineShowRewardedAd = function (done) {
    var ok = window.confirm('TEST REWARDED AD\n\nOK = ad completed (grant bonus)\nCancel = skipped');
    done(ok ? 'rewarded' : 'skipped');
  };
</script>`;

const INTERSTITIAL_TEST_BRIDGE = `<!-- TEST BRIDGE — remove before going live -->
<script>
  window.dcoineShowInterstitial = function (slot, done) {
    setTimeout(function () { done('skipped'); }, 1500);
  };
</script>`;

export const AdminAdsTab: React.FC = () => {
  const [config, setConfig] = useState<AdsManagementConfig>(() => StorageService.getAdsConfig());
  const [activeSlot, setActiveSlot] = useState<AdSlotId>('claim');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [savedOk, setSavedOk] = useState(true);
  const [isPublishing, setIsPublishing] = useState(false);

  const slot = config.slots.find((s) => s.id === activeSlot) || config.slots[0];
  const slotMeta = SLOT_META[activeSlot];

  const updateSlot = (id: AdSlotId, patch: Partial<typeof slot>) => {
    setConfig((prev) => ({
      ...prev,
      slots: prev.slots.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));
  };

  const handleSave = async () => {
    const next: AdsManagementConfig = {
      ...config,
      updatedAt: Date.now(),
    };

    // Instant local publish (same browser), then push to Supabase for every visitor.
    StorageService.saveAdsConfig(next);
    setConfig(next);
    try {
      window.dispatchEvent(new Event('dcoine_ads_updated'));
    } catch {}

    setIsPublishing(true);
    const published = await AdsService.push(next);
    setIsPublishing(false);

    setSavedOk(published);
    setSavedNotice(
      published
        ? 'Published live. All visitors now receive this ad code.'
        : 'Saved on this device. Sign in as the admin with internet access to publish globally.'
    );
    setTimeout(() => setSavedNotice(null), 4500);
  };

  const handleReset = () => {
    const fresh = StorageService.getAdsConfig();
    setConfig(fresh);
    setSavedNotice('Reloaded the currently published ad configuration.');
    setSavedOk(true);
    setTimeout(() => setSavedNotice(null), 2500);
  };

  const enabledCount = config.slots.filter((s) => s.enabled && s.code.trim()).length;
  const globalBlocks = [config.headCode, config.bodyCode].filter((c) => c && c.trim()).length;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-amber-400" />
            Ads Management
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Paste Monetag (or any ad network) code for the whole frontend, plus per-button mining ads.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 hover:text-white text-xs font-semibold transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Reload
          </button>
          <button
            onClick={handleSave}
            disabled={isPublishing}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 disabled:cursor-wait text-slate-950 text-xs font-bold transition shadow-lg shadow-amber-500/20"
          >
            {isPublishing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            <span>{isPublishing ? 'Publishing…' : 'Save & Publish'}</span>
          </button>
        </div>
      </div>

      {savedNotice && (
        <div
          className={`flex items-center gap-2 p-3 rounded-2xl border text-xs font-medium ${
            savedOk
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
          }`}
        >
          {savedOk ? (
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
          )}
          <span>{savedNotice}</span>
        </div>
      )}

      {/* ============================================================
          FRONTEND / MONETAG AD CODE — the main paste area
         ============================================================ */}
      <div className="rounded-2xl border border-amber-500/40 bg-gradient-to-br from-amber-500/10 via-slate-950 to-slate-950 p-4 sm:p-5 space-y-4 shadow-lg shadow-amber-500/5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-400 shrink-0">
              <Globe className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                Frontend Ad Code — Paste Monetag Here
                <Sparkles className="w-4 h-4 text-amber-400" />
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Runs on the real page for every visitor (not inside an iframe). Supports scripts,
                verification meta tags, in-page push and vignette zones.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[10px] font-mono px-2 py-1 rounded-md bg-slate-900 border border-slate-800 text-slate-400">
              {globalBlocks}/2 blocks filled
            </span>
            <span
              className={`text-[10px] font-bold px-2 py-1 rounded-md border ${
                config.isPublished
                  ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                  : 'bg-rose-500/10 text-rose-300 border-rose-500/30'
              }`}
            >
              {config.isPublished ? 'LIVE' : 'OFF'}
            </span>
          </div>
        </div>

        <div className="grid lg:grid-cols-2 gap-3">
          {/* Head code */}
          <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                <Code2 className="w-3.5 h-3.5 text-amber-400" />
                1. Head Code (Monetag Multitag / Meta verification)
              </label>
              <button
                type="button"
                onClick={() =>
                  setConfig((prev) => ({ ...prev, headCode: MONETAG_HEAD_TEMPLATE }))
                }
                className="text-[10px] font-semibold text-amber-400 hover:text-amber-300 shrink-0"
              >
                Insert Monetag template
              </button>
            </div>
            <textarea
              value={config.headCode || ''}
              onChange={(e) => setConfig((prev) => ({ ...prev, headCode: e.target.value }))}
              placeholder={'<!-- Paste the <script> tag from your Monetag dashboard here -->\n<script src="https://libtl.com/sdk.js" data-zone="ZONE_ID" data-sdk="show-ZONE_ID"></script>'}
              spellCheck={false}
              className="w-full h-40 px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-[11px] font-mono text-emerald-200 focus:outline-none focus:border-amber-500 resize-y"
            />
            <p className="text-[10px] text-slate-500">
              Injected into <span className="font-mono text-slate-400">&lt;head&gt;</span>. Use this for
              Monetag Multitag, Google/Facebook verification meta tags and analytics.
            </p>
          </div>

          {/* Body code */}
          <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                <Code2 className="w-3.5 h-3.5 text-cyan-400" />
                2. Body Code (In-Page Push / Vignette)
              </label>
              <button
                type="button"
                onClick={() =>
                  setConfig((prev) => ({ ...prev, bodyCode: MONETAG_BODY_TEMPLATE }))
                }
                className="text-[10px] font-semibold text-cyan-400 hover:text-cyan-300 shrink-0"
              >
                Insert template
              </button>
            </div>
            <textarea
              value={config.bodyCode || ''}
              onChange={(e) => setConfig((prev) => ({ ...prev, bodyCode: e.target.value }))}
              placeholder={'<!-- Optional second zone: in-page push / vignette / interstitial -->'}
              spellCheck={false}
              className="w-full h-40 px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-[11px] font-mono text-cyan-200 focus:outline-none focus:border-cyan-500 resize-y"
            />
            <p className="text-[10px] text-slate-500">
              Injected at the end of <span className="font-mono text-slate-400">&lt;body&gt;</span>. Leave
              empty if your Monetag tag already covers every format.
            </p>
          </div>
        </div>

        {/* How-to */}
        <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-200 mb-2">
            <Info className="w-3.5 h-3.5 text-amber-400" />
            How to monetize with Monetag
          </div>
          <ol className="list-decimal list-inside space-y-1 text-[11px] text-slate-400">
            <li>
              Open your{' '}
              <a
                href="https://monetag.com"
                target="_blank"
                rel="noopener noreferrer"
                className="text-amber-400 hover:underline inline-flex items-center gap-0.5"
              >
                Monetag dashboard <ExternalLink className="w-3 h-3" />
              </a>{' '}
              → create a Zone and choose the format (Multitag, In-Page Push, Vignette, etc.).
            </li>
            <li>Copy the generated <span className="font-mono text-slate-300">&lt;script&gt;</span> tag.</li>
            <li>
              Paste it in <strong className="text-slate-200">Head Code</strong> above (replace{' '}
              <span className="font-mono text-amber-300">ZONE_ID</span> if you used the template).
            </li>
            <li>
              Keep the <strong className="text-slate-200">Master Switch</strong> below ON, then click{' '}
              <strong className="text-slate-200">Save &amp; Publish</strong>.
            </li>
            <li>
              Reload the public site in a normal tab to confirm the ad appears. The admin panel itself
              is excluded from the mining-slot previews only; global code runs everywhere.
            </li>
          </ol>
        </div>
      </div>

      {/* ============================================================
          CLICK-TRIGGERED ADS — the only places ads may appear
         ============================================================ */}
      <div className="rounded-2xl border border-purple-500/40 bg-gradient-to-br from-purple-500/10 via-slate-950 to-slate-950 p-4 sm:p-5 space-y-4 shadow-lg shadow-purple-500/5">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-2xl bg-purple-500/15 border border-purple-500/30 text-purple-300 shrink-0">
            <MousePointerClick className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-white">
              Click-Triggered Ads (Claim · Start Mining · Boost)
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              These scripts only run when the user presses one of the three buttons. They must
              define the bridge globals below — no auto-playing ads anywhere else.
            </p>
          </div>
        </div>

        <div className="grid lg:grid-cols-2 gap-3">
          {/* Interstitial bridge */}
          <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5 text-emerald-400" />
                Claim / Start Mining (interstitial)
              </label>
              <button
                type="button"
                onClick={() =>
                  setConfig((prev) => ({
                    ...prev,
                    interstitialCode: INTERSTITIAL_TEMPLATE,
                  }))
                }
                className="text-[10px] font-semibold text-purple-300 hover:text-purple-200 shrink-0"
              >
                Insert template
              </button>
            </div>
            <textarea
              value={config.interstitialCode || ''}
              onChange={(e) =>
                setConfig((prev) => ({ ...prev, interstitialCode: e.target.value }))
              }
              placeholder={`window.dcoineShowInterstitial = function (slot, done) {\n  // slot is 'claim' or 'start_mining'\n  // call done('skipped') or done('unavailable') when the ad closes\n};`}
              spellCheck={false}
              className="w-full h-44 px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-[11px] font-mono text-emerald-200 focus:outline-none focus:border-purple-500 resize-y"
            />
            <p className="text-[10px] text-slate-500">
              Max <strong className="text-slate-300">1 completed ad per rolling 24h</strong> per
              button, enforced in Supabase. If no ad fills, the claim/start still completes.
            </p>
          </div>

          {/* Rewarded bridge */}
          <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-fuchsia-400" />
                Boost (rewarded)
              </label>
              <button
                type="button"
                onClick={() =>
                  setConfig((prev) => ({ ...prev, rewardedCode: REWARDED_TEMPLATE }))
                }
                className="text-[10px] font-semibold text-purple-300 hover:text-purple-200 shrink-0"
              >
                Insert template
              </button>
            </div>
            <textarea
              value={config.rewardedCode || ''}
              onChange={(e) =>
                setConfig((prev) => ({ ...prev, rewardedCode: e.target.value }))
              }
              placeholder={`window.dcoineShowRewardedAd = function (done) {\n  // call done('rewarded') ONLY after the ad completes\n  // done('skipped') if closed early, done('unavailable') if no fill\n};`}
              spellCheck={false}
              className="w-full h-44 px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-[11px] font-mono text-fuchsia-200 focus:outline-none focus:border-purple-500 resize-y"
            />
            <p className="text-[10px] text-slate-500">
              Max <strong className="text-slate-300">3 completed ads per rolling 24h</strong> →
              +1 DC/24h for that session. Reward is confirmed server-side; skipping costs nothing.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setConfig((prev) => ({
                ...prev,
                rewardedCode: REWARDED_TEST_BRIDGE,
                interstitialCode: INTERSTITIAL_TEST_BRIDGE,
              }))
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 border border-purple-500/30 text-purple-200 hover:text-white text-[11px] font-semibold transition"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Insert test bridges
          </button>
          <span className="text-[10px] text-slate-500">
            Test bridges use a confirm dialog / short timer. Remove them before going live.
          </span>
        </div>

        <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-200 mb-2">
            <Info className="w-3.5 h-3.5 text-purple-300" />
            Bridge contract
          </div>
          <ul className="list-disc list-inside space-y-1 text-[11px] text-slate-400">
            <li>
              <span className="font-mono text-slate-300">done('rewarded')</span> — ad finished; the
              bonus is granted (Boost only).
            </li>
            <li>
              <span className="font-mono text-slate-300">done('skipped')</span> — closed early; no
              bonus, no penalty.
            </li>
            <li>
              <span className="font-mono text-slate-300">done('unavailable')</span> — no fill or
              ad blocker; the app continues without an ad.
            </li>
            <li>
              Call <span className="font-mono text-slate-300">done</span> exactly once. The bridge
              also accepts a Promise that resolves to one of those strings.
            </li>
          </ul>
        </div>
      </div>

      {/* Master publish + summary */}
      <div className="grid sm:grid-cols-3 gap-3">
        <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-3">
          <div>
            <span className="text-xs text-slate-400 block">Master Switch</span>
            <span className={`text-sm font-bold ${config.isPublished ? 'text-emerald-400' : 'text-rose-400'}`}>
              {config.isPublished ? 'Published Live' : 'Hidden'}
            </span>
          </div>
          <button
            onClick={() => setConfig((prev) => ({ ...prev, isPublished: !prev.isPublished }))}
            className={`relative w-12 h-6 rounded-full transition ${config.isPublished ? 'bg-emerald-500' : 'bg-slate-700'}`}
            title="Toggle all ads on the frontend"
          >
            <span
              className={`absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all ${
                config.isPublished ? 'left-6' : 'left-0.5'
              }`}
            />
          </button>
        </div>

        <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800">
          <span className="text-xs text-slate-400 block">Global Frontend Code</span>
          <span className="text-sm font-bold text-amber-300">{globalBlocks} / 2 blocks</span>
        </div>

        <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800">
          <span className="text-xs text-slate-400 block">Mining Slot Ads</span>
          <span className="text-sm font-bold text-amber-300">
            {enabledCount} / {config.slots.length} enabled
          </span>
        </div>
      </div>

      {/* Divider */}
      <div className="flex items-center gap-3 pt-1">
        <div className="h-px flex-1 bg-slate-800" />
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
          Mining button ad slots (legacy — not rendered)
        </span>
        <div className="h-px flex-1 bg-slate-800" />
      </div>

      <div className="grid lg:grid-cols-[240px_1fr] gap-4">
        {/* Slot list */}
        <div className="space-y-2">
          {config.slots.map((s) => {
            const meta = SLOT_META[s.id];
            const Icon = meta.icon;
            const isActive = activeSlot === s.id;
            return (
              <button
                key={s.id}
                onClick={() => setActiveSlot(s.id)}
                className={`w-full text-left p-3 rounded-2xl border transition flex items-start gap-2.5 ${
                  isActive
                    ? 'bg-amber-500/10 border-amber-500/40'
                    : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                }`}
              >
                <div
                  className={`p-2 rounded-xl flex-shrink-0 ${
                    isActive ? 'bg-amber-500/20 text-amber-400' : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-white truncate">{meta.title}</span>
                    <span
                      className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
                        s.enabled && s.code.trim() ? 'bg-emerald-400' : 'bg-slate-600'
                      }`}
                    />
                  </div>
                  <span className="text-[10px] text-slate-500 line-clamp-2">{meta.hint}</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Editor */}
        <div className="rounded-2xl bg-slate-950 border border-slate-800 p-4 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-white">{slotMeta.title}</h3>
              <p className="text-[11px] text-slate-500">{slotMeta.hint}</p>
            </div>
            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <span className="text-xs text-slate-300 font-medium">Enabled</span>
              <input
                type="checkbox"
                checked={slot.enabled}
                onChange={(e) => updateSlot(slot.id, { enabled: e.target.checked })}
                className="w-4 h-4 accent-amber-500"
              />
            </label>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                <Code2 className="w-3.5 h-3.5 text-amber-400" />
                Ad Code (HTML / JS / network snippet)
              </label>
              <button
                onClick={() => updateSlot(slot.id, { code: SAMPLE_SNIPPET })}
                className="text-[10px] font-semibold text-amber-400 hover:text-amber-300"
              >
                Insert sample
              </button>
            </div>
            <textarea
              value={slot.code}
              onChange={(e) => updateSlot(slot.id, { code: e.target.value })}
              placeholder="Paste your ad code here..."
              spellCheck={false}
              className="w-full h-52 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-[11px] font-mono text-emerald-200 focus:outline-none focus:border-amber-500 resize-y"
            />
            <p className="text-[10px] text-slate-500 mt-1">
              Supports scripts, iframes, anchor banners and custom styles. Rendered inside a sandboxed
              iframe on the frontend. For Monetag, prefer the global Head/Body code above.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-1.5">Frame Height (px)</label>
              <input
                type="number"
                min={40}
                max={400}
                value={slot.height}
                onChange={(e) => updateSlot(slot.id, { height: Math.max(40, Math.min(400, Number(e.target.value) || 90)) })}
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm text-white focus:outline-none focus:border-amber-500"
              />
            </div>
            <div className="flex items-end">
              <div className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-400">
                {slot.enabled && slot.code.trim() ? (
                  <span className="inline-flex items-center gap-1.5 text-emerald-400 font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Will render on frontend
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-amber-400 font-semibold">
                    <AlertCircle className="w-3.5 h-3.5" /> Hidden until enabled + code added
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Live preview */}
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300 mb-1.5">
              <Eye className="w-3.5 h-3.5 text-amber-400" />
              Live Preview
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
              {slot.code.trim() ? (
                <iframe
                  title={`ad-preview-${slot.id}`}
                  srcDoc={`<!DOCTYPE html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:#0f172a;font-family:system-ui,sans-serif;}a{color:#f59e0b;}</style></head><body>${slot.code}</body></html>`}
                  sandbox="allow-scripts allow-popups allow-forms allow-same-origin allow-popups-to-escape-sandbox"
                  style={{ width: '100%', height: `${slot.height}px`, border: '0', display: 'block' }}
                />
              ) : (
                <div className="h-24 flex flex-col items-center justify-center text-slate-600 text-xs gap-1">
                  <MousePointerClick className="w-5 h-5" />
                  <span>Paste ad code to preview it here</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
