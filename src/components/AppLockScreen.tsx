import React, { useEffect, useState } from 'react';
import { AlertCircle, Fingerprint, Lock, LogOut } from 'lucide-react';
import { UserProfile, UserWallet } from '../types';
import { StorageService } from '../services/storage';
import { verifyWalletPassword } from '../utils/crypto';
import { PinInput } from './PinInput';

interface AppLockScreenProps {
  user: UserProfile;
  wallet: UserWallet;
  onUnlock: () => void;
  onSignOut: () => void;
}

/**
 * Trust Wallet / SafePal-style unlock screen shown on app launch when the user
 * ticked "Remember me" during email/password login. The six-digit PIN is the
 * same wallet PIN that authorises transactions; only its salted hash is stored.
 */
export const AppLockScreen: React.FC<AppLockScreenProps> = ({
  user,
  wallet,
  onUnlock,
  onSignOut,
}) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const branding = StorageService.getSiteBranding();

  useEffect(() => {
    setPin('');
    setError('');
  }, [wallet.id]);

  const verify = async (value: string) => {
    const record = StorageService.getWalletPassword(wallet.id);
    if (!record?.hash || !record.salt) {
      setError('This device has no wallet PIN on file. Sign in with your password instead.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const ok = await verifyWalletPassword(value, record.salt, record.hash);
      if (ok) {
        onUnlock();
        return;
      }
      setError('Incorrect PIN. Try again.');
      setPin('');
    } catch {
      setError('Could not verify the PIN. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleChange = (value: string) => {
    setPin(value);
    setError('');
    if (value.length === 6) {
      void verify(value);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-6 antialiased selection:bg-amber-500 selection:text-slate-950">
      <div className="w-full max-w-sm rounded-3xl bg-slate-900 border border-slate-800 p-6 shadow-2xl space-y-6 text-center">
        <div className="mx-auto inline-flex p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20">
          <img
            src={branding.logoUrl || '/logo.png'}
            alt={branding.siteName || 'Dcoine'}
            className="w-12 h-12 object-contain drop-shadow"
          />
        </div>

        <div>
          <div className="mx-auto w-10 h-10 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center mb-3">
            <Fingerprint className="w-5 h-5 text-amber-400" />
          </div>
          <h1 className="text-lg font-extrabold text-white">Welcome back</h1>
          <p className="text-xs text-slate-400 mt-1">
            {user.username || user.email}
            <br />
            Enter your 6-digit PIN to unlock Dcoine.
          </p>
        </div>

        <PinInput
          value={pin}
          onChange={handleChange}
          autoFocus
          disabled={busy}
          invalid={Boolean(error)}
          ariaLabel="App unlock PIN"
        />

        {error && (
          <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-[11px] flex items-center justify-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex items-center justify-center gap-1.5 text-[10px] text-slate-500">
          <Lock className="w-3 h-3" />
          <span>Your PIN never leaves this device in plain text.</span>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="w-full py-2.5 rounded-xl bg-slate-950 border border-slate-800 hover:bg-slate-800 text-slate-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition"
        >
          <LogOut className="w-3.5 h-3.5" />
          Not you? Sign in with password
        </button>
      </div>
    </div>
  );
};
