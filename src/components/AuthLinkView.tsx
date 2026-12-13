import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  MailCheck,
  ShieldCheck,
} from 'lucide-react';
import { AuthService } from '../services/authService';
import { StorageService } from '../services/storage';
import { supabase } from '../services/supabaseClient';
import { friendlyError } from '../utils/friendlyError';

type Stage = 'verifying' | 'success' | 'recovery' | 'password-updated' | 'error';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Landing page for Supabase email links (`/auth/confirm`).
 *
 * Supports both link styles:
 *  - `?token_hash=...&type=signup|invite|recovery` (our branded templates)
 *  - `#access_token=...` (Supabase's default redirect, parsed by detectSessionInUrl)
 *
 * Signup links activate the account; invite and recovery links ask for a new
 * password (an invite is how admins create accounts — the user sets their own).
 */
export const AuthLinkView: React.FC = () => {
  const params = useMemo(() => {
    try {
      return new URLSearchParams(window.location.search);
    } catch {
      return new URLSearchParams();
    }
  }, []);

  const tokenHash = params.get('token_hash') || params.get('token') || '';
  const type = (params.get('type') || 'signup').toLowerCase();
  const isPasswordLink = type === 'recovery' || type === 'invite';
  const linkError = params.get('error_description') || params.get('error') || '';

  const [stage, setStage] = useState<Stage>('verifying');
  const [error, setError] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const branding = StorageService.getSiteBranding();

  useEffect(() => {
    let cancelled = false;

    const finish = (next: Stage) => {
      if (!cancelled) setStage(next);
    };

    (async () => {
      if (linkError) {
        setError(linkError.replace(/\+/g, ' '));
        finish('error');
        return;
      }

      if (!supabase) {
        setError('Email links are unavailable right now. Please try again shortly.');
        finish('error');
        return;
      }

      if (tokenHash) {
        const result = await AuthService.verifyEmailLink(tokenHash, type);
        if (cancelled) return;
        if (!result.success) {
          setError(result.error || 'This link is invalid or has expired.');
          finish('error');
          return;
        }
        finish(isPasswordLink ? 'recovery' : 'success');
        return;
      }

      // Supabase's default redirect places the session tokens in the URL hash.
      // The client parses them on load, so poll briefly for the session.
      for (let attempt = 0; attempt < 14; attempt += 1) {
        const { data } = await supabase.auth.getSession();
        if (cancelled) return;
        if (data.session) {
          finish(isPasswordLink ? 'recovery' : 'success');
          return;
        }
        await sleep(250);
      }

      setError('This link is incomplete or has already been used. Request a new email and try again.');
      finish('error');
    })();

    return () => {
      cancelled = true;
    };
  }, [linkError, tokenHash, type]);

  const cleanUrl = () => {
    try {
      window.history.replaceState({}, '', '/');
    } catch {}
  };

  const goToApp = () => {
    cleanUrl();
    window.location.assign('/');
  };

  const handleSetPassword = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (password.length < 6) {
      setError('Choose a password with at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('The two passwords do not match.');
      return;
    }
    if (!supabase) {
      setError('Password updates are unavailable right now. Please try again shortly.');
      return;
    }

    setBusy(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setError(friendlyError(updateError, 'Could not update the password. Request a new reset link.'));
        return;
      }
      setPassword('');
      setConfirmPassword('');
      cleanUrl();
      setStage('password-updated');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl border border-slate-800 bg-slate-900 p-7 sm:p-8 shadow-2xl text-center">
        <img
          src={branding.authPageLogoUrl || '/logo.png'}
          alt="Dcoine"
          className="w-16 h-16 mx-auto object-contain drop-shadow-[0_0_18px_rgba(245,158,11,0.35)]"
        />
        <p className="mt-3 text-[11px] font-bold uppercase tracking-[0.25em] text-amber-400">
          Dcoine Account Security
        </p>

        <div aria-live="polite" className="mt-5 space-y-4">
          {stage === 'verifying' && (
            <>
              <Loader2 className="w-10 h-10 mx-auto text-amber-400 animate-spin" aria-hidden="true" />
              <h1 className="text-xl font-extrabold text-white">Verifying your secure link</h1>
              <p className="text-xs text-slate-400 leading-relaxed">
                One moment while we confirm this email link with Dcoine.
              </p>
            </>
          )}

          {stage === 'success' && (
            <>
              <span className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30">
                <CheckCircle2 className="w-7 h-7 text-emerald-400" aria-hidden="true" />
              </span>
              <h1 className="text-xl font-extrabold text-white">Email confirmed</h1>
              <p className="text-xs text-slate-400 leading-relaxed">
                Your account is active. You can now sign in, start a 24-hour mining session, and use
                your wallet.
              </p>
              <button
                type="button"
                onClick={goToApp}
                className="w-full py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-yellow-400 hover:from-amber-400 hover:to-yellow-300 text-slate-950 font-bold text-xs shadow-md transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Enter Dcoine</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </>
          )}

          {stage === 'recovery' && (
            <>
              <span className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30">
                <Lock className="w-6 h-6 text-amber-400" aria-hidden="true" />
              </span>
              <h1 className="text-xl font-extrabold text-white">
                {type === 'invite' ? 'Finish creating your account' : 'Set a new password'}
              </h1>
              <p className="text-xs text-slate-400 leading-relaxed">
                {type === 'invite'
                  ? 'Your invitation is verified. Choose a password to activate your Dcoine account and sign in.'
                  : 'Your reset link is verified. Choose a new password for your account.'}
              </p>
              <form onSubmit={handleSetPassword} className="space-y-3 text-left">
                <div>
                  <label htmlFor="new-password" className="text-xs text-slate-300 block mb-1">
                    New password
                  </label>
                  <div className="relative">
                    <input
                      id="new-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder="At least 6 characters"
                      className="w-full px-3.5 py-2.5 pr-10 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-amber-400 transition"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label htmlFor="confirm-password" className="text-xs text-slate-300 block mb-1">
                    Confirm new password
                  </label>
                  <div className="relative">
                    <input
                      id="confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(event) => setConfirmPassword(event.target.value)}
                      placeholder="Repeat the new password"
                      className="w-full px-3.5 py-2.5 pr-10 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((v) => !v)}
                      aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-amber-400 transition"
                    >
                      {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-yellow-400 hover:from-amber-400 hover:to-yellow-300 disabled:opacity-60 text-slate-950 font-bold text-xs shadow-md transition cursor-pointer"
                >
                  {busy ? 'Updating password…' : 'Save new password'}
                </button>
              </form>
            </>
          )}

          {stage === 'password-updated' && (
            <>
              <span className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30">
                <ShieldCheck className="w-7 h-7 text-emerald-400" aria-hidden="true" />
              </span>
              <h1 className="text-xl font-extrabold text-white">Password updated</h1>
              <p className="text-xs text-slate-400 leading-relaxed">
                Your new password is active and you are signed in on this device.
              </p>
              <button
                type="button"
                onClick={goToApp}
                className="w-full py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-yellow-400 hover:from-amber-400 hover:to-yellow-300 text-slate-950 font-bold text-xs shadow-md transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Continue to Dcoine</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </>
          )}

          {stage === 'error' && (
            <>
              <span className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-500/30">
                <AlertCircle className="w-7 h-7 text-rose-400" aria-hidden="true" />
              </span>
              <h1 className="text-xl font-extrabold text-white">Link could not be used</h1>
              <p className="text-xs text-rose-300 leading-relaxed">{error}</p>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Confirmation links expire after one hour. Sign in and choose “Resend confirmation
                email”, or request a new password reset.
              </p>
              <button
                type="button"
                onClick={goToApp}
                className="w-full py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs transition cursor-pointer"
              >
                Back to sign in
              </button>
            </>
          )}
        </div>

        <div className="mt-6 pt-4 border-t border-slate-800 flex items-center justify-center gap-1.5 text-[10px] text-slate-500">
          <MailCheck className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Official account mail is sent from noreply@dcoine.com</span>
        </div>
      </div>
    </div>
  );
};
