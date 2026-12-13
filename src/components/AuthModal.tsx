import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Lock,
  Mail,
  User,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { UserProfile, AuthContentSection } from '../types';
import { StorageService } from '../services/storage';
import { UserSession } from '../services/userSession';
import { ServerSync } from '../services/serverSync';
import { verifyTwoFactorCode } from '../utils/twoFactor';
import { friendlyError } from '../utils/friendlyError';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserProfile | null;
  onLoginSuccess: (
    user: UserProfile,
    isAdmin: boolean,
    options?: { rememberMe?: boolean }
  ) => void;
  initialMode?: 'login' | 'signup' | 'admin_login';
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  onLoginSuccess,
  initialMode = 'login',
}) => {
  const [mode, setMode] = useState<'login' | 'signup' | 'forgot' | 'admin_step1' | 'admin_step2'>(
    initialMode === 'admin_login' ? 'admin_step1' : initialMode
  );

  const branding = StorageService.getSiteBranding();
  const authCoinImage = branding.authCoinImageUrl || branding.logoUrl || '/logo.png';

  // Form Fields
  const [emailOrUsername, setEmailOrUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [pendingConfirmationEmail, setPendingConfirmationEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [pendingAdminUser, setPendingAdminUser] = useState<UserProfile | null>(null);
  const [remoteReferralCheck, setRemoteReferralCheck] = useState<{
    valid: boolean;
    referrerName?: string;
  } | null>(null);
  const [authSections, setAuthSections] = useState<AuthContentSection[]>(() =>
    StorageService.getAuthContentSections()
  );

  useEffect(() => {
    if (!isOpen) return;
    const load = () => setAuthSections(StorageService.getAuthContentSections());
    load();
    let bc: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel('dcoine_auth_content_bus');
        bc.onmessage = () => load();
      }
    } catch {}
    window.addEventListener('storage', load);
    return () => {
      if (bc) bc.close();
      window.removeEventListener('storage', load);
    };
  }, [isOpen]);

  // Live referral code validation feedback (server first, local cache fallback)
  const referralCheck = useMemo(() => {
    const clean = StorageService.normalizeReferralCode(referralCode);
    if (!clean) return null;
    // Sample / placeholder codes like the old DCOIN-ROOT example are never valid.
    if (StorageService.isReservedReferralCode(clean)) {
      return { valid: false, code: clean };
    }
    if (remoteReferralCheck?.valid) {
      return {
        valid: true,
        referrerName: remoteReferralCheck.referrerName,
        code: clean,
      };
    }
    return StorageService.validateReferralCode(clean);
  }, [referralCode, remoteReferralCheck]);

  // Resolve referral codes against Supabase so a fresh browser can validate
  // the inviter before the local registry has ever seen them.
  useEffect(() => {
    const clean = StorageService.normalizeReferralCode(referralCode);
    setRemoteReferralCheck(null);
    if (!clean || clean.length < 6) return;

    let cancelled = false;
    const timer = setTimeout(async () => {
      const result = await ServerSync.validateReferralRemote(clean);
      if (!cancelled && result.valid) {
        setRemoteReferralCheck(result);
      }
    }, 450);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [referralCode]);

  // Auto-detect referral code from URL parameter e.g. ?ref=DCOIN-ABCD
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const storedRef = (() => {
      try {
        return localStorage.getItem('dcoine_pending_ref') || '';
      } catch {
        return '';
      }
    })();
    const refParam = params.get('ref') || storedRef;
    if (!refParam) return;
    const clean = StorageService.normalizeReferralCode(refParam);
    if (!clean) return;
    setReferralCode(clean);
    try {
      localStorage.setItem('dcoine_pending_ref', clean);
    } catch {}
    if (mode === 'login') {
      setMode('signup');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialMode]);

  useEffect(() => {
    if (initialMode === 'admin_login') {
      setMode('admin_step1');
    } else {
      setMode(initialMode);
    }
    setErrorMsg('');
    setInfoMsg('');
    setPendingConfirmationEmail('');
  }, [initialMode, isOpen]);

  if (!isOpen) return null;

  // Handle Standard Login (Detects role and routes accordingly)
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    setPendingConfirmationEmail('');

    if (!emailOrUsername.trim() || !password.trim()) {
      setErrorMsg('Please enter your email or username, and password.');
      return;
    }

    setBusy(true);
    try {
      const result = await UserSession.signIn(emailOrUsername.trim(), password.trim());
      if (!result.success || !result.user) {
        const message = friendlyError(result.error, 'Invalid credentials.');
        setErrorMsg(message);
        if (/confirm your email/i.test(message) && emailOrUsername.includes('@')) {
          setPendingConfirmationEmail(emailOrUsername.trim().toLowerCase());
        }
        return;
      }

      const authenticatedUser = result.user;

      // Admin accounts only require a TOTP challenge when 2FA is enabled with a real secret.
      if (
        authenticatedUser.role === 'admin' &&
        authenticatedUser.twoFactorEnabled &&
        authenticatedUser.twoFactorSecret
      ) {
        setPendingAdminUser(authenticatedUser);
        setEmail(authenticatedUser.email);
        setMode('admin_step2');
        return;
      }

      // Regular user (or admin without 2FA) -> route straight in
      StorageService.saveUser(authenticatedUser);
      onLoginSuccess(authenticatedUser, authenticatedUser.role === 'admin', { rememberMe });
      onClose();
      confetti({ particleCount: 35, spread: 60 });
    } finally {
      setBusy(false);
    }
  };

  // Handle Signup with MANDATORY referral code
  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    setPendingConfirmationEmail('');

    if (!username.trim() || !email.trim() || !password.trim()) {
      setErrorMsg('All fields are required.');
      return;
    }

    if (password.trim().length < 6) {
      setErrorMsg('Password must be at least 6 characters long.');
      return;
    }

    if (!referralCode.trim()) {
      setErrorMsg('A valid Referral Code is required to create a mining account.');
      return;
    }

    if (StorageService.isReservedReferralCode(referralCode)) {
      setErrorMsg('That sample referral code cannot be used. Ask your inviter for their real code.');
      return;
    }

    setBusy(true);
    try {
      const result = await UserSession.signUp({
        username: username.trim(),
        email: email.trim(),
        password: password.trim(),
        referralCode: StorageService.normalizeReferralCode(referralCode),
      });

      if (!result.success || !result.user) {
        if (result.needsEmailConfirmation) {
          const address = email.trim().toLowerCase();
          setPendingConfirmationEmail(address);
          setInfoMsg(
            result.error ||
              `We emailed a confirmation link from noreply@dcoine.com to ${address}. Open it to activate your account, then sign in.`
          );
        } else {
          setErrorMsg(friendlyError(result.error, 'Registration failed. Please try again.'));
        }
        return;
      }

      try {
        localStorage.removeItem('dcoine_pending_ref');
      } catch {}

      // New user successfully created and credited to referrer
      onLoginSuccess(result.user, false);
      onClose();

      confetti({
        particleCount: 80,
        spread: 75,
        colors: ['#f59e0b', '#22c55e', '#3b82f6'],
      });
    } finally {
      setBusy(false);
    }
  };

  // Handle Forgot Password (sends a real Supabase recovery email)
  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    setPendingConfirmationEmail('');

    if (!email.trim()) {
      setErrorMsg('Please enter your registered email address.');
      return;
    }

    setBusy(true);
    try {
      const result = await UserSession.requestPasswordReset(email.trim());
      if (!result.success && result.error) {
        setErrorMsg(result.error);
        return;
      }
      setInfoMsg(
        `If an account exists for ${email.trim()}, a password reset link is on its way from noreply@dcoine.com. Check your inbox and spam folder.`
      );
    } finally {
      setBusy(false);
    }
  };

  // Resend the activation email when a signup is awaiting confirmation.
  const handleResendConfirmation = async () => {
    const target = pendingConfirmationEmail.trim();
    if (!target) {
      setErrorMsg('Enter the email address you signed up with, then try again.');
      return;
    }

    setBusy(true);
    setErrorMsg('');
    setInfoMsg('');
    try {
      const result = await UserSession.resendConfirmation(target);
      if (!result.success) {
        setErrorMsg(result.error || 'Could not resend the email. Please wait a minute and try again.');
        return;
      }
      setInfoMsg(
        `A new confirmation link was sent to ${target}. Check your inbox and spam folder, then open the link to activate your account.`
      );
    } finally {
      setBusy(false);
    }
  };

  // Handle Admin Portal Step 1
  const handleAdminStep1 = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!email.trim() || !password.trim()) {
      setErrorMsg('Please enter master administrator credentials.');
      return;
    }

    setBusy(true);
    try {
      const result = await UserSession.signInAdmin(email.trim(), password.trim());
      if (!result.success || !result.user) {
        setErrorMsg(friendlyError(result.error, 'Admin account not found or invalid master password.'));
        return;
      }

      if (result.user.role !== 'admin') {
        setErrorMsg('Access denied. This account does not possess administrator credentials.');
        return;
      }

      // Only ask for a TOTP code when 2FA is actually enabled with a real secret.
      if (result.user.twoFactorEnabled && result.user.twoFactorSecret) {
        setPendingAdminUser(result.user);
        setEmail(result.user.email);
        setMode('admin_step2');
        return;
      }

      StorageService.saveUser(result.user);
      onLoginSuccess(result.user, true);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  // Handle Admin Portal Step 2 (Google Authenticator TOTP)
  const handleAdminStep2 = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const adminUser =
      pendingAdminUser ||
      StorageService.getUser() ||
      StorageService.getUsersRegistry().find((u) => u.role === 'admin');

    if (!adminUser || adminUser.role !== 'admin') {
      setErrorMsg('Administrator session expired. Please sign in again.');
      setMode('admin_step1');
      return;
    }

    const secret =
      adminUser.twoFactorSecret || StorageService.getAdminProfileSettings().twoFactorSecret;

    if (!verifyTwoFactorCode(twoFactorCode, secret)) {
      setErrorMsg('Invalid Authenticator code. Enter the current 6-digit code from your app.');
      return;
    }

    StorageService.saveUser(adminUser);
    onLoginSuccess(adminUser, true);
    onClose();

    confetti({
      particleCount: 80,
      spread: 80,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-3xl bg-slate-900 border border-slate-800 p-6 shadow-2xl relative">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-5 right-5 text-slate-400 hover:text-white p-1 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header */}
        <div className="text-center mb-5">
          <div className="inline-flex p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 mb-2">
            <img src={authCoinImage} alt="Dcoine" className="w-10 h-10 object-contain drop-shadow" />
          </div>
          <h2 className="text-xl font-extrabold text-white">
            {mode === 'login' && 'Sign In to Dcoine'}
            {mode === 'signup' && 'Create Mining Account'}
            {mode === 'forgot' && 'Reset Password'}
            {mode === 'admin_step1' && 'Administrator Portal'}
            {mode === 'admin_step2' && 'Google Authenticator 2FA'}
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            {mode === 'signup' && 'Mandatory referral code required to participate in 24h cloud mining'}
            {mode === 'admin_step2' && 'Enter the 6-digit verification code from your Google Authenticator app'}
            {mode === 'login' && 'Access your multi-chain vault, 24h mining sessions, and P2P escrow'}
            {mode === 'admin_step1' && 'Protected control console for system administrators only'}
          </p>
        </div>

        {/* Error / Info messages */}
        {errorMsg && (
          <div className="mb-4 p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs space-y-2">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0 text-rose-400 mt-0.5" />
              <span className="leading-relaxed">{errorMsg}</span>
            </div>
            {pendingConfirmationEmail && mode !== 'forgot' && (
              <button
                type="button"
                onClick={handleResendConfirmation}
                disabled={busy}
                className="w-full py-2 rounded-lg border border-rose-400/40 text-[11px] font-bold text-rose-200 hover:bg-rose-500/10 disabled:opacity-60 transition cursor-pointer"
              >
                {busy ? 'Sending…' : 'Resend confirmation email'}
              </button>
            )}
          </div>
        )}
        {infoMsg && (
          <div className="mb-4 p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs space-y-2">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 flex-shrink-0 text-emerald-400 mt-0.5" />
              <span className="leading-relaxed">{infoMsg}</span>
            </div>
            {pendingConfirmationEmail && mode !== 'forgot' && (
              <button
                type="button"
                onClick={handleResendConfirmation}
                disabled={busy}
                className="w-full py-2 rounded-lg border border-emerald-500/40 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/10 disabled:opacity-60 transition cursor-pointer"
              >
                {busy ? 'Sending…' : 'Resend confirmation email'}
              </button>
            )}
          </div>
        )}

        {/* 1. LOGIN FORM */}
        {mode === 'login' && (
          <form onSubmit={handleLogin} className="space-y-3.5">
            <div>
              <label className="text-xs text-slate-300 block mb-1">Email or Username</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={emailOrUsername}
                  onChange={(e) => setEmailOrUsername(e.target.value)}
                  placeholder="Username or email address"
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between items-center text-xs mb-1">
                <label className="text-slate-300">Password</label>
                <button
                  type="button"
                  onClick={() => setMode('forgot')}
                  className="text-amber-400 hover:underline text-[11px] cursor-pointer"
                >
                  Forgot Password?
                </button>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-9 pr-10 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-amber-400 transition cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <label className="flex items-start gap-2 text-[11px] leading-relaxed text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-amber-500"
              />
              <span>
                Remember me — unlock this device with my 6-digit PIN next time instead of my
                password.
              </span>
            </label>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-bold text-xs shadow-md transition mt-2 cursor-pointer"
            >
              {busy ? 'Signing In…' : 'Sign In to Account'}
            </button>

            <div className="pt-2 text-center text-xs text-slate-400">
              Don&apos;t have an account yet?{' '}
              <button
                type="button"
                onClick={() => setMode('signup')}
                className="text-amber-400 font-semibold hover:underline cursor-pointer"
              >
                Sign Up for Mining
              </button>
            </div>
          </form>
        )}

        {/* 2. SIGNUP FORM (WITH MANDATORY REFERRAL CODE ATTRIBUTION) */}
        {mode === 'signup' && (
          <form onSubmit={handleSignup} className="space-y-3">
            <div>
              <label className="text-xs text-slate-300 block mb-1">Choose Username *</label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g. SatoshiMiner"
                  className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>

            <div>
              <label className="text-xs text-slate-300 block mb-1">Email Address *</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>

            <div>
              <label className="text-xs text-slate-300 block mb-1">Password *</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 6 characters"
                  className="w-full pl-9 pr-10 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-amber-400 transition cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* MANDATORY REFERRAL CODE INPUT */}
            <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label className="font-bold text-amber-300 flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Mandatory Referral Code</span>
                </label>
                <span className="text-[10px] text-amber-400 font-bold uppercase tracking-wider">Required</span>
              </div>
              <input
                type="text"
                required
                value={referralCode}
                onChange={(e) => setReferralCode(StorageService.normalizeReferralCode(e.target.value))}
                placeholder="Enter your inviter's code"
                className={`w-full px-3 py-2 rounded-xl bg-slate-950 text-xs font-mono font-bold uppercase placeholder-slate-600 focus:outline-none ${
                  referralCheck === null
                    ? 'border border-slate-800 text-amber-300 focus:border-amber-400'
                    : referralCheck.valid
                    ? 'border border-emerald-500/60 text-emerald-300 focus:border-emerald-400'
                    : 'border border-rose-500/60 text-rose-300 focus:border-rose-400'
                }`}
              />
              {referralCheck === null ? null : referralCheck.valid ? (
                <span className="text-[10px] text-emerald-400 font-semibold flex items-center gap-1 leading-tight">
                  <CheckCircle2 className="w-3 h-3" />
                  Valid code — invited by {referralCheck.referrerName}
                </span>
              ) : (
                <span className="text-[10px] text-rose-400 font-semibold flex items-center gap-1 leading-tight">
                  <AlertCircle className="w-3 h-3" />
                  Code not found. Ask your inviter for their exact referral code.
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 text-[10px] text-emerald-400/90 px-1">
              <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
              <span>New accounts receive a fixed joining bonus of 10 DC.</span>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-yellow-400 hover:from-amber-400 hover:to-yellow-300 disabled:opacity-60 text-slate-950 font-bold text-xs shadow-md transition mt-2 cursor-pointer"
            >
              {busy ? 'Creating Account…' : 'Sign Up & Unlock Mining Pool'}
            </button>

            <p className="text-[10px] text-slate-500 text-center leading-relaxed px-1">
              We&apos;ll email a confirmation link from{' '}
              <span className="font-mono text-amber-300/90">noreply@dcoine.com</span>. Open it to
              activate your account before signing in.
            </p>

            <div className="pt-1 text-center text-xs text-slate-400">
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => setMode('login')}
                className="text-amber-400 font-semibold hover:underline cursor-pointer"
              >
                Sign In
              </button>
            </div>
          </form>
        )}

        {/* 3. FORGOT PASSWORD */}
        {mode === 'forgot' && (
          <form onSubmit={handleForgot} className="space-y-3.5">
            <div>
              <label className="text-xs text-slate-300 block mb-1">Registered Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-bold text-xs shadow-md transition cursor-pointer"
            >
              {busy ? 'Sending Reset Link…' : 'Send Reset Link'}
            </button>
            <button
              type="button"
              onClick={() => setMode('login')}
              className="w-full text-xs text-slate-400 hover:text-white cursor-pointer"
            >
              Back to Sign In
            </button>
          </form>
        )}

        {/* 4. ADMIN LOGIN STEP 1 */}
        {mode === 'admin_step1' && (
          <form onSubmit={handleAdminStep1} className="space-y-3.5">
            <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800 text-xs text-slate-400">
              Step 1 of 2: Verify Master Administrator Email and Password.
            </div>
            <div>
              <label className="text-xs text-slate-300 block mb-1">Admin Email / Username</label>
              <input
                type="text"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@dcoine.com"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
              />
            </div>
            <div>
              <label className="text-xs text-slate-300 block mb-1">Master Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 pr-10 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-amber-400 transition cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 rounded-2xl bg-red-500 hover:bg-red-400 disabled:opacity-60 text-white font-bold text-xs shadow-md transition flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>{busy ? 'Verifying…' : 'Continue to 2-Step Verification'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setMode('login')}
              className="w-full text-xs text-slate-400 hover:text-white cursor-pointer"
            >
              Back to Standard Login
            </button>
          </form>
        )}

        {/* 5. ADMIN LOGIN STEP 2 (GOOGLE AUTHENTICATOR 2FA) */}
        {mode === 'admin_step2' && (
          <form onSubmit={handleAdminStep2} className="space-y-4 text-center">
            <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300 text-left">
              <strong>Step 2 of 2: Google Authenticator 2FA</strong>
              <p className="mt-1 text-slate-300">
                Please enter the 6-digit verification code from your Google Authenticator app for account{' '}
                <strong>{email || 'admin@dcoine.com'}</strong>.
              </p>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-2">Google Authenticator Code</label>
              <input
                type="text"
                required
                maxLength={6}
                value={twoFactorCode}
                onChange={(e) => setTwoFactorCode(e.target.value)}
                placeholder="••••••"
                className="w-full text-center py-3 rounded-xl bg-slate-950 border border-slate-800 font-mono text-xl tracking-widest text-amber-400 focus:outline-none focus:border-amber-500"
                autoFocus
              />
              <span className="text-[11px] text-slate-500 block mt-1">
                Enter your 6-digit authenticator code (e.g. Google Authenticator)
              </span>
            </div>
            <button
              type="submit"
              className="w-full py-3 rounded-2xl bg-red-500 hover:bg-red-400 text-white font-bold text-xs shadow-lg shadow-red-500/25 transition cursor-pointer"
            >
              Verify Code &amp; Enter Admin Control Console
            </button>
            <button
              type="button"
              onClick={() => setMode('login')}
              className="text-xs text-slate-400 hover:text-white cursor-pointer"
            >
              Cancel
            </button>
          </form>
        )}

        {/* Admin-managed auth content sections (text / link / button) */}
        {(mode === 'login' || mode === 'signup' || mode === 'forgot') &&
          authSections
            .filter(
              (section) =>
                section.isPublished &&
                (!section.placement || section.placement === 'both' || section.placement === mode)
            )
            .map((section) => (
              <div
                key={section.id}
                className="mt-4 p-3 rounded-2xl bg-slate-950/70 border border-slate-800 text-center space-y-2"
              >
                {section.title && (
                  <h3 className="text-xs font-bold text-white">{section.title}</h3>
                )}
                {(section.kind === 'text' || section.kind === 'both') && section.text && (
                  <p className="text-[11px] text-slate-400 leading-relaxed whitespace-pre-line">
                    {section.text}
                  </p>
                )}
                {(section.kind === 'link' || section.kind === 'both') && section.linkUrl && (
                  <a
                    href={section.linkUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] text-amber-400 hover:underline inline-flex items-center gap-1"
                  >
                    {section.linkLabel || 'Learn more'}
                    <ArrowRight className="w-3 h-3" />
                  </a>
                )}
                {(section.kind === 'button' || section.kind === 'both') && section.buttonLabel && (
                  <a
                    href={section.linkUrl || '#'}
                    target={section.linkUrl ? '_blank' : undefined}
                    rel={section.linkUrl ? 'noopener noreferrer' : undefined}
                    className="block w-full py-2 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-300 text-xs font-semibold hover:bg-amber-500/25 transition"
                  >
                    {section.buttonLabel}
                  </a>
                )}
              </div>
            ))}
      </div>
    </div>
  );
};
