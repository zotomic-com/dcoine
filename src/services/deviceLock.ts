import { StorageService } from './storage';

/**
 * Records that this browser/app instance should ask for the wallet PIN before
 * restoring a signed-in session. Only the user + wallet ids are stored here —
 * the PIN itself is a salted hash on the wallet row.
 */
const STORAGE_KEY = 'dcoine_device_pin_lock';

export interface DeviceLockRecord {
  userId: string;
  walletId: string;
  enabledAt: number;
}

export const DeviceLock = {
  get(): DeviceLockRecord | null {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as DeviceLockRecord;
      if (!parsed?.userId || !parsed?.walletId) return null;
      return parsed;
    } catch {
      return null;
    }
  },

  enable(userId: string, walletId: string): void {
    const record: DeviceLockRecord = { userId, walletId, enabledAt: Date.now() };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
    } catch {}
  },

  clear(): void {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {}
  },

  /** True when the app should show the PIN unlock screen on boot. */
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
};
