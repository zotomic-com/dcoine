import React, { useEffect, useMemo, useState } from 'react';
import { Lock, ShieldCheck, X, AlertCircle, KeyRound, Eye, EyeOff } from 'lucide-react';
import { UserWallet } from '../types';
import { StorageService } from '../services/storage';
import { hashWalletPassword, verifyWalletPassword } from '../utils/crypto';
import { PinInput } from './PinInput';

interface WalletPasswordModalProps {
  isOpen: boolean;
  wallet: UserWallet | null;
  actionLabel: string;
  onVerified: () => void;
  onClose: () => void;
  /** Ignore an existing (legacy) secret and create a fresh 6-digit PIN. */
  forceSetup?: boolean;
}

const PIN_LENGTH = 6;

function randomSalt(): string {
  const bytes = new Uint8Array(16);
  try {
    crypto.getRandomValues(bytes);
    return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return `${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`;
  }
}

const isSixDigits = (value: string) => /^\d{6}$/.test(value);

/**
 * Shared transaction confirmation dialog. Every value-moving action (deposit,
 * withdraw, swap, P2P transfer, wallet send) must pass through this modal.
 *
 * The wallet PIN is exactly six numeric digits. Only its salted hash is stored
 * (on the wallet row), so it also unlocks the app on a new device.
 */
export const WalletPasswordModal: React.FC<WalletPasswordModalProps> = ({
  isOpen,
  wallet,
  actionLabel,
  onVerified,
  onClose,
  forceSetup = false,
}) => {
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [legacyPassword, setLegacyPassword] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [useLegacy, setUseLegacy] = useState(false);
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
    setPin('');
    setConfirmPin('');
    setLegacyPassword('');
    setShowSecret(false);
    setUseLegacy(false);
    setError('');
    setBusy(false);
  }, [isOpen, wallet]);

  const isSetup = useMemo(() => forceSetup || !existingHash, [forceSetup, existingHash]);

  if (!isOpen || !wallet) return null;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');

    if (isSetup) {
      if (!isSixDigits(pin)) {
        setError('Your wallet PIN must be exactly 6 digits (0–9).');
        return;
      }
      if (pin !== confirmPin) {
        setError('The two PIN entries do not match.');
        return;
      }
      if (/^(\d)\1{5}$/.test(pin)) {
        setError('Choose a less predictable PIN than six identical digits.');
        return;
      }
      if (['123456', '654321', '000000', '111111'].includes(pin)) {
        setError('That PIN is too easy to guess. Choose another 6-digit PIN.');
        return;
      }
      const accountPassword = StorageService.getUser()?.password;
      if (accountPassword && accountPassword === pin) {
        setError('Choose a PIN that differs from your account password.');
        return;
      }
      setBusy(true);
      try {
        const nextSalt = randomSalt();
        const hash = await hashWalletPassword(pin, nextSalt);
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
      setError('This wallet has no PIN salt. Set a new PIN from the wallet security panel.');
      return;
    }

    setBusy(true);
    try {
      if (useLegacy) {
        if (!legacyPassword) {
          setError('Enter your previous wallet password.');
          return;
        }
        const ok = await verifyWalletPassword(legacyPassword, salt, existingHash);
        if (!ok) {
          setError('Incorrect wallet password.');
          return;
        }
        onVerified();
        return;
      }
      if (!isSixDigits(pin)) {
        setError('Enter your 6-digit wallet PIN.');
        return;
      }
      const ok = await verifyWalletPassword(pin, salt, existingHash);
      if (!ok) {
        setError('Incorrect wallet PIN.');
        return;
      }
      onVerified();
    } catch {
      setError('Could not verify the wallet PIN.');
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
                {isSetup ? 'Create your 6-digit wallet PIN' : 'Enter your 6-digit wallet PIN'}
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {isSetup
                  ? 'This PIN confirms every deposit, withdrawal, swap, transfer and send. It also unlocks the installed app.'
                  : actionLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 cursor-pointer"
            aria-label="Close wallet PIN dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-[10px] text-slate-400 flex items-start gap-1.5">
          <KeyRound className="w-3.5 h-3.5 text-amber-400 flex-shrink-0 mt-0.5" />
          <span>
            Six numeric digits only. The PIN is stored as a salted hash and is never sent to the
            server in plain text.
          </span>
        </div>

        {error && (
          <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-[11px] flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {isSetup ? (
          <div className="space-y-3">
            <div>
              <label className="text-[11px] text-slate-300 block mb-1.5 text-center">New PIN</label>
              <PinInput
                value={pin}
                onChange={setPin}
                autoFocus
                disabled={busy}
                ariaLabel="New wallet PIN"
                invalid={Boolean(error) && !isSixDigits(pin)}
                reveal={showSecret}
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-300 block mb-1.5 text-center">Confirm PIN</label>
              <PinInput
                value={confirmPin}
                onChange={setConfirmPin}
                disabled={busy}
                ariaLabel="Confirm wallet PIN"
                invalid={Boolean(error) && confirmPin.length === PIN_LENGTH && confirmPin !== pin}
                reveal={showSecret}
              />
            </div>
            <button
              type="button"
              onClick={() => setShowSecret((v) => !v)}
              className="mx-auto flex items-center gap-1.5 text-[10px] text-slate-500 hover:text-amber-400 transition cursor-pointer"
            >
              {showSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>{showSecret ? 'Hide PIN digits' : 'Show PIN digits'}</span>
            </button>
          </div>
        ) : useLegacy ? (
          <div>
            <label className="text-[11px] text-slate-300 block mb-1">Previous wallet password</label>
            <div className="relative">
              <input
                type={showSecret ? 'text' : 'password'}
                autoFocus
                value={legacyPassword}
                onChange={(event) => setLegacyPassword(event.target.value)}
                placeholder="Your earlier wallet password"
                className="w-full px-3 pr-10 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
              />
              <button
                type="button"
                onClick={() => setShowSecret((v) => !v)}
                aria-label={showSecret ? 'Hide password' : 'Show password'}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-amber-400 transition cursor-pointer"
              >
                {showSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
        ) : (
          <div>
            <label className="text-[11px] text-slate-300 block mb-1.5 text-center">Wallet PIN</label>
            <PinInput
              value={pin}
              onChange={setPin}
              autoFocus
              disabled={busy}
              ariaLabel="Wallet PIN"
              invalid={Boolean(error)}
              reveal={showSecret}
            />
            <button
              type="button"
              onClick={() => setShowSecret((v) => !v)}
              className="mx-auto mt-2 flex items-center gap-1.5 text-[10px] text-slate-500 hover:text-amber-400 transition cursor-pointer"
            >
              {showSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>{showSecret ? 'Hide PIN digits' : 'Show PIN digits'}</span>
            </button>
          </div>
        )}

        {!isSetup && (
          <button
            type="button"
            onClick={() => {
              setUseLegacy((previous) => !previous);
              setError('');
              setPin('');
              setLegacyPassword('');
            }}
            className="w-full text-[10px] text-slate-500 hover:text-amber-400 transition"
          >
            {useLegacy ? 'Use my 6-digit PIN instead' : 'I set a longer password earlier'}
          </button>
        )}

        <div className="flex gap-2 pt-1">
          <button
            type="submit"
            disabled={busy}
            className="flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-bold text-xs shadow-md transition cursor-pointer"
          >
            {busy ? 'Verifying…' : isSetup ? 'Set PIN & Continue' : 'Confirm Transaction'}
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
