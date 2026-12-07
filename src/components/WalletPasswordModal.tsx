import React, { useEffect, useMemo, useState } from 'react';
import { Lock, ShieldCheck, X, AlertCircle, KeyRound } from 'lucide-react';
import { UserWallet } from '../types';
import { StorageService } from '../services/storage';
import { hashWalletPassword, verifyWalletPassword } from '../utils/crypto';

interface WalletPasswordModalProps {
  isOpen: boolean;
  wallet: UserWallet | null;
  actionLabel: string;
  onVerified: () => void;
  onClose: () => void;
}

function randomSalt(): string {
  const bytes = new Uint8Array(16);
  try {
    crypto.getRandomValues(bytes);
    return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return `${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`;
  }
}

/**
 * Shared transaction confirmation dialog. Every value-moving action (withdraw,
 * swap, P2P transfer/order/escrow) must pass through this modal first.
 *
 * On first use the user creates a wallet password that is deliberately
 * separate from their account login password. The wallet password never leaves
 * the device; only its salted hash is persisted with the wallet.
 */
export const WalletPasswordModal: React.FC<WalletPasswordModalProps> = ({
  isOpen,
  wallet,
  actionLabel,
  onVerified,
  onClose,
}) => {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [existingHash, setExistingHash] = useState('');
  const [salt, setSalt] = useState('');

  useEffect(() => {
    if (!isOpen || !wallet) return;
    const fresh = StorageService.getWalletById(wallet.id) || wallet;
    const record = StorageService.getWalletPassword(wallet.id);
    setExistingHash(record?.hash || fresh.passwordHash || '');
    setSalt(record?.salt || fresh.passwordSalt || '');
    setPassword('');
    setConfirmPassword('');
    setError('');
  }, [isOpen, wallet]);

  const isSetup = useMemo(() => !existingHash, [existingHash]);

  if (!isOpen || !wallet) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (isSetup) {
      if (password.length < 6) {
        setError('Wallet password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('The two wallet passwords do not match.');
        return;
      }
      const accountPassword = StorageService.getUser()?.password;
      if (accountPassword && accountPassword === password) {
        setError('Choose a different password from your account login password.');
        return;
      }
      setBusy(true);
      try {
        const nextSalt = randomSalt();
        const hash = await hashWalletPassword(password, nextSalt);
        StorageService.setWalletPassword(wallet.id, hash, nextSalt);
        onVerified();
      } catch {
        setError('Could not secure the wallet. Please try again.');
      } finally {
        setBusy(false);
      }
      return;
    }

    if (!salt) {
      setError('This wallet has no password salt. Set a new wallet password from the wallet security panel.');
      return;
    }

    setBusy(true);
    try {
      const ok = await verifyWalletPassword(password, salt, existingHash);
      if (!ok) {
        setError('Incorrect wallet password.');
        return;
      }
      onVerified();
    } catch {
      setError('Could not verify the wallet password.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/85 backdrop-blur-sm p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-3xl bg-slate-900 border border-slate-800 p-5 shadow-2xl space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/30">
              {isSetup ? (
                <ShieldCheck className="w-5 h-5 text-amber-400" />
              ) : (
                <Lock className="w-5 h-5 text-amber-400" />
              )}
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">
                {isSetup ? 'Create your wallet password' : 'Confirm with wallet password'}
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {isSetup
                  ? 'Your wallet password is separate from your account login password and is required for every transaction.'
                  : actionLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 cursor-pointer"
            aria-label="Close wallet password dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-[10px] text-slate-400 flex items-start gap-1.5">
          <KeyRound className="w-3.5 h-3.5 text-amber-400 flex-shrink-0 mt-0.5" />
          <span>
            Wallet password is stored locally as a salted hash. It is never the same as your
            account login password and is never sent to the server.
          </span>
        </div>

        {error && (
          <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-[11px] flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <label className="text-[11px] text-slate-300 block mb-1">
            {isSetup ? 'New wallet password' : 'Wallet password'}
          </label>
          <input
            type="password"
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter wallet password"
            className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
          />
        </div>

        {isSetup && (
          <div>
            <label className="text-[11px] text-slate-300 block mb-1">Confirm wallet password</label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Repeat wallet password"
              className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
            />
          </div>
        )}

        <div className="flex gap-2 pt-1">
          <button
            type="submit"
            disabled={busy}
            className="flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-bold text-xs shadow-md transition cursor-pointer"
          >
            {busy ? 'Verifying…' : isSetup ? 'Set Password & Continue' : 'Confirm Transaction'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs transition cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
};
