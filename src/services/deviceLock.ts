import { StorageService } from './storage';
import type { UserSecuritySettings } from '../types';

/**
 * Tracks device-level PIN lock state in localStorage while the source of truth
 * for the user's timeout / trusted-device preferences lives in Supabase
 * (`user_security_settings` + `user_trusted_devices`, see SecurityService).
 *
 * Only the user + wallet ids and the last activity timestamp are stored here —
 * the PIN itself is a salted hash on the wallet row.
 */
const STORAGE_KEY = 'dcoine_device_pin_lock';
const DEVICE_ID_KEY = 'dcoine_device_id';
const ACTIVITY_KEY = 'dcoine_device_activity';
const SETTINGS_CACHE_KEY = 'dcoine_user_security_cache';

export interface DeviceLockRecord {
  userId: string;
  walletId: string;
  enabledAt: number;
}

const safeRead = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

const safeWrite = (key: string, value: string): void => {
  try {
    localStorage.setItem(key, value);
  } catch {}
};

const safeRemove = (key: string): void => {
  try {
    localStorage.removeItem(key);
  } catch {}
};

const randomDeviceId = (): string => {
  try {
    const cryptoApi = typeof crypto !== 'undefined' ? crypto : null;
    if (cryptoApi?.randomUUID) return cryptoApi.randomUUID();
    if (cryptoApi?.getRandomValues) {
      const bytes = new Uint8Array(16);
      cryptoApi.getRandomValues(bytes);
      return Array.from(bytes)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {}
  return `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
};

let lastActivityWriteAt = 0;

export const DeviceLock = {
  /** Stable random id for this browser/app install (used for trusted devices). */
  getDeviceId(): string {
    const existing = safeRead(DEVICE_ID_KEY);
    if (existing && existing.trim().length >= 8) return existing.trim();
    const next = randomDeviceId();
    safeWrite(DEVICE_ID_KEY, next);
    return next;
  },

  get(): DeviceLockRecord | null {
    try {
      const raw = safeRead(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as DeviceLockRecord;
      if (!parsed?.userId || !parsed?.walletId) return null;
      return parsed;
    } catch {
      return null;
    }
  },

  enable(userId: string, walletId: string): void {
    const existing = this.get();
    const same =
      existing && existing.userId === userId && existing.walletId === walletId;
    const record: DeviceLockRecord = {
      userId,
      walletId,
      enabledAt: same ? existing.enabledAt : Date.now(),
    };
    safeWrite(STORAGE_KEY, JSON.stringify(record));
  },

  clear(): void {
    safeRemove(STORAGE_KEY);
    safeRemove(ACTIVITY_KEY);
    lastActivityWriteAt = 0;
  },

  /** Last user interaction on this device for the given account. */
  getLastActivity(userId: string): number {
    try {
      const raw = safeRead(ACTIVITY_KEY);
      if (!raw) return 0;
      const parsed = JSON.parse(raw) as { userId?: string; at?: number };
      if (!parsed || parsed.userId !== userId) return 0;
      const at = Number(parsed.at || 0);
      return Number.isFinite(at) ? at : 0;
    } catch {
      return 0;
    }
  },

  markActivity(userId: string, force = false): void {
    if (!userId) return;
    const now = Date.now();
    // Throttle writes while the user is continuously moving/typing.
    if (!force && now - lastActivityWriteAt < 1500) return;
    lastActivityWriteAt = now;
    safeWrite(ACTIVITY_KEY, JSON.stringify({ userId, at: now }));
  },

  /** True when this device has a matching wallet with a 6-digit PIN. */
  isActive(): boolean {
    const record = this.get();
    if (!record) return false;
    const user = StorageService.getUser();
    if (!user || user.id !== record.userId) return false;
    const wallet = StorageService.getWalletById(record.walletId);
    return Boolean(
      wallet &&
        wallet.passwordKind === 'pin' &&
        StorageService.hasWalletPassword(wallet.id)
    );
  },

  /**
   * Whether the app should show the unlock screen now: enabled + not a trusted
   * device + the user has been inactive longer than their configured timeout.
   * A missing activity timestamp (first run after upgrading) is treated as
   * active so a simple refresh never forces an immediate re-entry.
   */
  shouldLockAfterInactivity(userId: string, settings: UserSecuritySettings): boolean {
    if (!settings?.device_lock_enabled) return false;
    if (settings.device_trusted) return false;
    const record = this.get();
    if (!record || record.userId !== userId) return false;
    if (!this.isActive()) return false;
    const last = this.getLastActivity(userId);
    if (!last) return false;
    const minutes = Math.max(1, Number(settings.inactivity_minutes) || 15);
    return Date.now() - last >= minutes * 60 * 1000;
  },

  /** True when installed as an app (used to label the remember-me option). */
  isStandalone(): boolean {
    try {
      if (typeof window === 'undefined') return false;
      const standalone = window.matchMedia?.('(display-mode: standalone)')?.matches;
      const iosStandalone = (window.navigator as { standalone?: boolean }).standalone === true;
      return Boolean(standalone || iosStandalone);
    } catch {
      return false;
    }
  },

  getCachedSettings(userId: string): UserSecuritySettings | null {
    try {
      const raw = safeRead(SETTINGS_CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Record<string, UserSecuritySettings>;
      const entry = parsed?.[userId];
      return entry && typeof entry === 'object' ? entry : null;
    } catch {
      return null;
    }
  },

  cacheSettings(userId: string, settings: UserSecuritySettings): void {
    try {
      const raw = safeRead(SETTINGS_CACHE_KEY);
      const map = raw ? (JSON.parse(raw) as Record<string, UserSecuritySettings>) : {};
      map[userId] = settings;
      safeWrite(SETTINGS_CACHE_KEY, JSON.stringify(map));
    } catch {}
  },
};
