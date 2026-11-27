import React, { useEffect, useState } from 'react';
import { Megaphone } from 'lucide-react';
import { AdsManagementConfig, AdSlotId } from '../types';
import { StorageService } from '../services/storage';

interface AdSlotProps {
  slotId: AdSlotId;
  className?: string;
}

/**
 * Renders an admin-managed ad snippet in a sandboxed iframe.
 * The admin pastes raw HTML/JS ad code in Admin -> Ads Management.
 */
export const AdSlot: React.FC<AdSlotProps> = ({ slotId, className = '' }) => {
  const [config, setConfig] = useState<AdsManagementConfig>(() => StorageService.getAdsConfig());

  useEffect(() => {
    const refresh = () => setConfig(StorageService.getAdsConfig());
    refresh();
    window.addEventListener('storage', refresh);
    window.addEventListener('dcoine_ads_updated', refresh);

    let bus: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bus = new BroadcastChannel('dcoine_ads_bus');
        bus.onmessage = (event) => {
          if (event.data?.type === 'ADS_UPDATED') refresh();
        };
      }
    } catch {}

    return () => {
      window.removeEventListener('storage', refresh);
      window.removeEventListener('dcoine_ads_updated', refresh);
      if (bus) bus.close();
    };
  }, []);

  const slot = config.slots.find((s) => s.id === slotId);
  if (!config.isPublished || !slot || !slot.enabled || !slot.code.trim()) return null;

  return (
    <div className={`rounded-2xl overflow-hidden border border-slate-800 bg-slate-950/70 ${className}`}>
      <div className="flex items-center gap-1.5 px-2.5 py-1 border-b border-slate-800/80 text-[9px] uppercase tracking-wider text-slate-500">
        <Megaphone className="w-3 h-3" />
        <span>Sponsored</span>
      </div>
      <iframe
        title={`ad-${slotId}`}
        srcDoc={`<!DOCTYPE html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:transparent;overflow:hidden;font-family:system-ui,sans-serif;}a{color:#f59e0b;}</style></head><body>${slot.code}</body></html>`}
        sandbox="allow-scripts allow-popups allow-forms allow-same-origin allow-popups-to-escape-sandbox"
        style={{ width: '100%', height: `${slot.height}px`, border: '0', display: 'block', background: 'transparent' }}
        loading="lazy"
      />
    </div>
  );
};
