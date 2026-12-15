import { isSupabaseConfigured, supabase } from './supabaseClient';
import { DeviceLock } from './deviceLock';
import { friendlyError } from '../utils/friendlyError';
import type { TrustedDevice, UserSecuritySettings } from '../types';

/**
 * Per-user device security preferences, backed by Supabase
 * (`user_security_settings` / `user_trusted_devices`) with a local cache so
 * the app can decide whether to lock immediately on boot/offline.
 */

const DEFAULT_SETTINGS: UserSecuritySettings = {
  device_lock_enabled: true,
  inactivity_minutes: 15,
  require_pin_for_transactions: true,
  device_trusted: false,
  trusted_devices: [],
};

export const SecurityService = {
  defaults(): UserSecuritySettings {
    return { ...DEFAULT_SETTINGS, trusted_devices: [] };
  },

  normalize(raw: unknown): UserSecuritySettings {
    const data = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const minutes = Number(data.inactivity_minutes);
    const devices = Array.isArray(data.trusted_devices)
      ? (data.trusted_devices as TrustedDevice[]).filter(
          (device) => device && typeof device.device_id === 'string'
        )
      : [];
    return {
      device_lock_enabled: data.device_lock_enabled !== false,
      inactivity_minutes:
        Number.isFinite(minutes) && minutes >= 1
          ? Math.min(10080, Math.round(minutes))
          : DEFAULT_SETTINGS.inactivity_minutes,
      require_pin_for_transactions: data.require_pin_for_transactions !== false,
      device_trusted: data.device_trusted === true,
      trusted_devices: devices,
    };
  },

  async load(userId: string): Promise<UserSecuritySettings> {
    const cached = DeviceLock.getCachedSettings(userId);
    if (!isSupabaseConfigured || !supabase) {
      return cached ? this.normalize(cached) : this.defaults();
    }
    try {
      const { data, error } = await supabase.rpc('get_user_security_settings', {
        p_device_id: DeviceLock.getDeviceId(),
      });
      if (error) {
        console.warn('[security] load failed:', error.message);
        return cached ? this.normalize(cached) : this.defaults();
      }
      const next = this.normalize(data);
      DeviceLock.cacheSettings(userId, next);
      return next;
    } catch (error) {
      console.warn('[security] load threw:', error);
      return cached ? this.normalize(cached) : this.defaults();
    }
  },

  async save(
    userId: string,
    patch: { device_lock_enabled: boolean; inactivity_minutes: number }
  ): Promise<{ settings: UserSecuritySettings; error?: string }> {
    const cached = DeviceLock.getCachedSettings(userId);
    const base = cached ? this.normalize(cached) : this.defaults();
    const local = this.normalize({
      ...base,
      device_lock_enabled: patch.device_lock_enabled,
      inactivity_minutes: patch.inactivity_minutes,
    });

    if (!isSupabaseConfigured || !supabase) {
      DeviceLock.cacheSettings(userId, local);
      return { settings: local };
    }

    try {
      const { data, error } = await supabase.rpc('save_user_security_settings', {
        p_device_lock_enabled: patch.device_lock_enabled,
        p_inactivity_minutes: patch.inactivity_minutes,
        p_device_id: DeviceLock.getDeviceId(),
      });
      if (error) {
        return {
          settings: base,
          error: friendlyError(error, 'Could not save your security settings. Please try again.'),
        };
      }
      const payload = (data || {}) as Record<string, unknown>;
      if (payload.success === false) {
        return {
          settings: base,
          error: String(payload.error || 'Could not save your security settings.'),
        };
      }
      const next = this.normalize(payload);
      DeviceLock.cacheSettings(userId, next);
      return { settings: next };
    } catch (error) {
      return {
        settings: base,
        error: friendlyError(error, 'Could not save your security settings. Please try again.'),
      };
    }
  },

  async setTrusted(
    userId: string,
    trusted: boolean
  ): Promise<{ settings: UserSecuritySettings; error?: string }> {
    const cached = DeviceLock.getCachedSettings(userId);
    const base = cached ? this.normalize(cached) : this.defaults();
    const local = this.normalize({ ...base, device_trusted: trusted });

    if (!isSupabaseConfigured || !supabase) {
      DeviceLock.cacheSettings(userId, local);
      return { settings: local };
    }

    const deviceId = DeviceLock.getDeviceId();
    let label = 'This device';
    try {
      const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
      label = /mobile|android|iphone|ipad/i.test(ua) ? 'Mobile device' : 'Desktop browser';
    } catch {}

    try {
      const { data, error } = trusted
        ? await supabase.rpc('trust_user_device', {
            p_device_id: deviceId,
            p_label: label,
          })
        : await supabase.rpc('untrust_user_device', { p_device_id: deviceId });
      if (error) {
        return {
          settings: base,
          error: friendlyError(error, 'Could not update this trusted device. Please try again.'),
        };
      }
      const payload = (data || {}) as Record<string, unknown>;
      if (payload.success === false) {
        return {
          settings: base,
          error: String(payload.error || 'Could not update this trusted device.'),
        };
      }
      const next = this.normalize(payload);
      DeviceLock.cacheSettings(userId, next);
      return { settings: next };
    } catch (error) {
      return {
        settings: base,
        error: friendlyError(error, 'Could not update this trusted device. Please try again.'),
      };
    }
  },
};
