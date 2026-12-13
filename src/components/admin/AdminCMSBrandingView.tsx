import React, { useState } from 'react';
import { CheckCircle, Save, Sparkles, ShieldCheck } from 'lucide-react';
import { StorageService } from '../../services/storage';
import { applyBranding } from '../../services/branding';
import { SiteBranding } from '../../types';
import { ImageField } from './ImageField';

export const AdminCMSBrandingView: React.FC = () => {
  const [branding, setBranding] = useState<SiteBranding>(() => StorageService.getSiteBranding());
  const [saved, setSaved] = useState(false);

  const update = (patch: Partial<SiteBranding>) => setBranding((prev) => ({ ...prev, ...patch }));

  const handleSave = (event: React.FormEvent) => {
    event.preventDefault();
    const next: SiteBranding = {
      siteName: branding.siteName.trim() || 'Dcoine',
      tagline: branding.tagline.trim(),
      logoUrl: branding.logoUrl.trim(),
      faviconUrl: branding.faviconUrl.trim(),
      pwaIconUrl: branding.pwaIconUrl.trim(),
      miningCoinImageUrl: branding.miningCoinImageUrl.trim() || branding.logoUrl.trim(),
      authCoinImageUrl: branding.authCoinImageUrl.trim() || branding.logoUrl.trim(),
      qrCenterLogoUrl: branding.qrCenterLogoUrl.trim() || branding.logoUrl.trim(),
      coinSelectorLogoUrl: branding.coinSelectorLogoUrl.trim() || branding.logoUrl.trim(),
      authPageLogoUrl: branding.authPageLogoUrl.trim() || branding.logoUrl.trim(),
      emailLogoUrl: branding.emailLogoUrl.trim() || branding.logoUrl.trim(),
    };
    StorageService.saveSiteBranding(next);
    applyBranding(next);
    setBranding(next);
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex items-center justify-between pb-3 border-b border-slate-800">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-bold text-white">
            <Sparkles className="w-4 h-4 text-amber-400" />
            Brand Assets & App Icons
          </h3>
          <p className="text-xs text-slate-400">
            Update the site logo, browser favicon and installable PWA icon. Upload a file or paste a URL.
          </p>
        </div>
        <button
          type="submit"
          className="flex items-center gap-2 px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs transition shadow-lg shadow-amber-500/20"
        >
          {saved ? <CheckCircle className="w-4 h-4" /> : <Save className="w-4 h-4" />}
          <span>{saved ? 'Published!' : 'Publish Branding'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-4 p-5 rounded-2xl bg-slate-900/80 border border-slate-800 shadow-xl">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-300">Site Name</label>
              <input
                type="text"
                value={branding.siteName}
                onChange={(e) => update({ siteName: e.target.value })}
                className="w-full mt-1.5 p-2.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-white"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-300">Tagline</label>
              <input
                type="text"
                value={branding.tagline}
                onChange={(e) => update({ tagline: e.target.value })}
                className="w-full mt-1.5 p-2.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-white"
              />
            </div>
          </div>

          <ImageField
            label="Site Logo"
            value={branding.logoUrl}
            onChange={(url) => update({ logoUrl: url })}
            help="Shown in the header. PNG or SVG with a transparent background works best."
          />

          <ImageField
            label="Favicon"
            value={branding.faviconUrl}
            onChange={(url) => update({ faviconUrl: url })}
            help="Browser tab icon. A square PNG (32×32 to 512×512) is recommended."
            previewClassName="h-12 w-12 rounded-lg object-contain bg-slate-950 border border-slate-800 p-1"
          />

          <ImageField
            label="PWA / App Icon"
            value={branding.pwaIconUrl}
            onChange={(url) => update({ pwaIconUrl: url })}
            help="Used for the installable app icon. Use a square image, ideally 512×512."
          />

          <ImageField
            label="Mining Coin Image"
            value={branding.miningCoinImageUrl}
            onChange={(url) => update({ miningCoinImageUrl: url })}
            help="Coin artwork shown in the mining reactor and lifetime-mined counter. A round PNG works best."
          />

          <ImageField
            label="Login / Signup Coin Image"
            value={branding.authCoinImageUrl}
            onChange={(url) => update({ authCoinImageUrl: url })}
            help="Coin artwork shown above the login, signup and password-reset forms."
          />

          <ImageField
            label="QR Code Centre Logo"
            value={branding.qrCenterLogoUrl}
            onChange={(url) => update({ qrCenterLogoUrl: url })}
            help="Brand mark embedded in the middle of deposit QR codes. Use a square image."
            previewClassName="h-12 w-12 rounded-full object-contain bg-white border border-slate-800 p-1"
          />

          <ImageField
            label="Coin Selector Logo (DCOIN)"
            value={branding.coinSelectorLogoUrl}
            onChange={(url) => update({ coinSelectorLogoUrl: url })}
            help="DCOIN artwork shown in deposit, withdrawal, send, swap and P2P wallet coin selectors."
            previewClassName="h-12 w-12 rounded-full object-contain bg-slate-950 border border-slate-800 p-1"
          />

          <ImageField
            label="Secure Link Page Logo"
            value={branding.authPageLogoUrl}
            onChange={(url) => update({ authPageLogoUrl: url })}
            help="Logo shown on the invite, email-confirmation and password-reset pages (/auth/confirm)."
            previewClassName="h-12 w-12 rounded-full object-contain bg-slate-950 border border-slate-800 p-1"
          />

          <ImageField
            label="Email Logo"
            value={branding.emailLogoUrl}
            onChange={(url) => update({ emailLogoUrl: url })}
            help="Logo embedded in confirmation, invite and password-reset emails. Emails load it from /api/email-logo, so changes apply to new mail immediately."
            previewClassName="h-12 w-12 rounded-full object-contain bg-white border border-slate-800 p-1"
          />
        </div>

        <div className="p-6 rounded-2xl bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 border border-slate-800 shadow-2xl space-y-5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            Live Brand Preview
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-950/80 p-4 flex items-center gap-3">
            {branding.logoUrl ? (
              <img
                src={branding.logoUrl}
                alt="Logo preview"
                className="h-11 w-11 rounded-xl object-contain bg-slate-900 border border-slate-800 p-1"
              />
            ) : (
              <div className="h-11 w-11 rounded-xl bg-slate-900 border border-slate-800" />
            )}
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-white truncate">{branding.siteName || 'Site name'}</div>
              <div className="text-[11px] text-slate-400 truncate">{branding.tagline || 'Tagline'}</div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-950/80 p-4">
            <div className="text-[11px] font-semibold text-slate-300 mb-2">Browser Tab</div>
            <div className="flex items-center gap-2 rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-2">
              {branding.faviconUrl ? (
                <img src={branding.faviconUrl} alt="Favicon preview" className="h-4 w-4 object-contain" />
              ) : (
                <div className="h-4 w-4 rounded bg-slate-700" />
              )}
              <span className="text-[11px] text-slate-300 truncate">{branding.siteName || 'Dcoine'}</span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-950/80 p-4">
            <div className="text-[11px] font-semibold text-slate-300 mb-2">App Icon</div>
            <div className="flex items-center gap-3">
              {branding.pwaIconUrl ? (
                <img
                  src={branding.pwaIconUrl}
                  alt="PWA icon preview"
                  className="h-14 w-14 rounded-2xl object-cover border border-slate-800"
                />
              ) : (
                <div className="h-14 w-14 rounded-2xl bg-slate-900 border border-slate-800" />
              )}
              <p className="text-[11px] text-slate-500">
                Installing the site will use this icon on supported browsers.
              </p>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
};
