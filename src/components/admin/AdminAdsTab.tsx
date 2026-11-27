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
} from 'lucide-react';
import { AdSlotId, AdsManagementConfig } from '../../types';
import { StorageService } from '../../services/storage';

const SLOT_META: Record<AdSlotId, { title: string; hint: string; icon: React.ElementType }> = {
  claim: {
    title: 'Claim Reward Ad',
    hint: 'Rendered directly under the "Claim ... DCOIN Reward" button in Mining.',
    icon: Award,
  },
  start_mining: {
    title: 'Start Mining Ad',
    hint: 'Rendered under the "START 24H MINING SESSION" button in Mining.',
    icon: Pickaxe,
  },
  boost_mining: {
    title: 'Boost Mining Ad',
    hint: 'Rendered under the "Boost Mining" button in Mining.',
    icon: Zap,
  },
};

const SAMPLE_SNIPPET = `<!-- Paste any ad network code or a custom HTML banner -->
<a href="https://example.com" target="_blank" rel="noopener"
   style="display:block;padding:12px;border-radius:12px;background:linear-gradient(90deg,#f59e0b,#fbbf24);color:#020617;font-weight:700;text-align:center;text-decoration:none;font-family:system-ui,sans-serif;">
  🚀 Your ad banner here — click to visit
</a>`;

export const AdminAdsTab: React.FC = () => {
  const [config, setConfig] = useState<AdsManagementConfig>(() => StorageService.getAdsConfig());
  const [activeSlot, setActiveSlot] = useState<AdSlotId>('claim');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const slot = config.slots.find((s) => s.id === activeSlot) || config.slots[0];
  const slotMeta = SLOT_META[activeSlot];

  const updateSlot = (id: AdSlotId, patch: Partial<typeof slot>) => {
    setConfig((prev) => ({
      ...prev,
      slots: prev.slots.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));
  };

  const handleSave = () => {
    const next: AdsManagementConfig = {
      ...config,
      updatedAt: Date.now(),
    };
    StorageService.saveAdsConfig(next);
    try {
      window.dispatchEvent(new Event('dcoine_ads_updated'));
    } catch {}
    setSavedNotice('Ads saved and published live to the Mining page.');
    setTimeout(() => setSavedNotice(null), 3000);
  };

  const handleReset = () => {
    const fresh = StorageService.getAdsConfig();
    setConfig(fresh);
    setSavedNotice('Reloaded the currently published ad configuration.');
    setTimeout(() => setSavedNotice(null), 2500);
  };

  const enabledCount = config.slots.filter((s) => s.enabled && s.code.trim()).length;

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
            Paste ad code for the 3 mining call-to-action slots. Saved, enabled ads render live in the user Mining page.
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
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition shadow-lg shadow-amber-500/20"
          >
            <Save className="w-3.5 h-3.5" />
            Save & Publish
          </button>
        </div>
      </div>

      {savedNotice && (
        <div className="flex items-center gap-2 p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-medium">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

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
          <span className="text-xs text-slate-400 block">Active Slots</span>
          <span className="text-sm font-bold text-amber-300">{enabledCount} / {config.slots.length} enabled</span>
        </div>

        <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800">
          <span className="text-xs text-slate-400 block">Last Updated</span>
          <span className="text-sm font-bold text-slate-200">
            {config.updatedAt ? new Date(config.updatedAt).toLocaleString() : 'Never'}
          </span>
        </div>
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
              Supports scripts, iframes, anchor banners and custom styles. Rendered inside a sandboxed iframe on the frontend.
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
