import { AdsManagementConfig } from '../types';
import { StorageService } from './storage';
import { supabase } from './supabaseClient';

const TABLE = 'site_ads_config';
const ROW_ID = 'global';
const LOCAL_KEY = 'dcoine_app_ads_management_config';

const hasLocalConfig = (): boolean => {
  try {
    return Boolean(localStorage.getItem(LOCAL_KEY));
  } catch {
    return false;
  }
};

const mergeConfig = (
  local: AdsManagementConfig,
  remote: Partial<AdsManagementConfig>
): AdsManagementConfig => {
  const remoteSlots = Array.isArray(remote.slots) ? remote.slots : [];
  return {
    ...local,
    ...remote,
    isPublished: remote.isPublished ?? local.isPublished,
    headCode: remote.headCode ?? local.headCode ?? '',
    bodyCode: remote.bodyCode ?? local.bodyCode ?? '',
    rewardedCode: remote.rewardedCode ?? local.rewardedCode ?? '',
    interstitialCode: remote.interstitialCode ?? local.interstitialCode ?? '',
    slots: local.slots.map((slot) => {
      const found = remoteSlots.find((s) => s.id === slot.id);
      return found ? { ...slot, ...found } : slot;
    }),
    updatedAt: remote.updatedAt ?? local.updatedAt,
  };
};

/**
 * Persists the admin ad configuration to Supabase so every visitor receives
 * the same Monetag / ad-network code (localStorage alone is per-device).
 */
export const AdsService = {
  /** Fetch the published config and cache it locally. Safe for anonymous visitors. */
  async pull(): Promise<AdsManagementConfig | null> {
    if (!supabase) return null;

    try {
      const { data, error } = await supabase
        .from(TABLE)
        .select('config')
        .eq('id', ROW_ID)
        .maybeSingle();

      if (error || !data?.config) return null;

      const remote = data.config as Partial<AdsManagementConfig>;
      const remoteIsEmpty =
        !remote ||
        (remote.updatedAt == null &&
          !remote.headCode &&
          !remote.bodyCode &&
          (!remote.slots || remote.slots.length === 0));

      if (remoteIsEmpty) return null;

      const local = StorageService.getAdsConfig();
      if (hasLocalConfig() && (remote.updatedAt ?? 0) < local.updatedAt) {
        return local;
      }

      const merged = mergeConfig(local, remote);
      StorageService.saveAdsConfig(merged);
      try {
        window.dispatchEvent(new Event('dcoine_ads_updated'));
      } catch {}
      return merged;
    } catch {
      return null;
    }
  },

  /** Publish the config to Supabase (admin only, enforced by RLS). */
  async push(config: AdsManagementConfig): Promise<boolean> {
    if (!supabase) return false;

    try {
      const { error } = await supabase.from(TABLE).upsert(
        {
          id: ROW_ID,
          config,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      );
      return !error;
    } catch {
      return false;
    }
  },
};
