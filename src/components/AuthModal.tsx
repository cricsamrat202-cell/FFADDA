import React, { useEffect, useState } from 'react';
import {
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile,
} from 'firebase/auth';
import {
  X,
  ShieldCheck,
  Mail,
  Lock,
  User,
  Hash,
  AlertCircle,
  Gift,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import { SIGNUP_BONUS_AMOUNT } from '../lib/constants';
import { useLanguage } from '../lib/i18n';

export const PENDING_SIGNUP_KEY = 'ff_adda_pending_signup';
const LOGIN_RATE_KEY = 'ff_adda_login_rate';
const MAX_LOGIN_ATTEMPTS = 5;
const LOGIN_LOCKOUT_SECONDS = 120;

function readLoginRateState(): { attempts: number; lockUntil: number } {
  try {
    const raw = window.localStorage.getItem(LOGIN_RATE_KEY);
    if (!raw) return { attempts: 0, lockUntil: 0 };
    const parsed = JSON.parse(raw) as { attempts?: number; lockUntil?: number };
    return {
      attempts: Number(parsed.attempts) || 0,
      lockUntil: Number(parsed.lockUntil) || 0,
    };
  } catch {
    return { attempts: 0, lockUntil: 0 };
  }
}

function writeLoginRateState(attempts: number, lockUntil: number): void {
  try {
    if (attempts <= 0 && lockUntil <= 0) {
      window.localStorage.removeItem(LOGIN_RATE_KEY);
    } else {
      window.localStorage.setItem(LOGIN_RATE_KEY, JSON.stringify({ attempts, lockUntil }));
    }
  } catch {
    // ignore storage errors
  }
}

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
  signupBonusAmount?: number;
  initialMode?: 'signin' | 'signup';
  onAuthSuccess?: () => void;
}

type AuthMode = 'signin' | 'signup' | 'reset' | 'verify-email';

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  onClose,
  onNotify,
  signupBonusAmount = SIGNUP_BONUS_AMOUNT,
  initialMode = 'signin',
  onAuthSuccess,
}) => {
  const { t } = useLanguage();
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [ffName, setFfName] = useState('');
  const [ffUid, setFfUid] = useState('');

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [loginAttempts, setLoginAttempts] = useState(() => readLoginRateState().attempts);
  const [loginCooldown, setLoginCooldown] = useState(() => {
    const left = Math.ceil((readLoginRateState().lockUntil - Date.now()) / 1000);
    return left > 0 ? left : 0;
  });

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setErrorMsg('');
      const st = readLoginRateState();
      setLoginAttempts(st.attempts);
      const left = Math.ceil((st.lockUntil - Date.now()) / 1000);
      setLoginCooldown(left > 0 ? left : 0);
    } else {
      setErrorMsg('');
      setResendCooldown(0);
    }
  }, [open, initialMode]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  useEffect(() => {
    if (loginCooldown <= 0) return;
    const timer = window.setInterval(() => {
      const left = Math.ceil((readLoginRateState().lockUntil - Date.now()) / 1000);
      if (left <= 0) {
        setLoginCooldown(0);
        setLoginAttempts(0);
        writeLoginRateState(0, 0);
      } else {
        setLoginCooldown(left);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [loginCooldown]);

  if (!open) return null;

  const savePendingFfInfo = () => {
    const cleanIgn = ffName.trim().slice(0, 40);
    const cleanUid = ffUid.replace(/\D/g, '').slice(0, 20);
    if (cleanIgn.length >= 2 || cleanUid.length >= 5) {
      try {
        sessionStorage.setItem(
          PENDING_SIGNUP_KEY,
          JSON.stringify({
            ign: cleanIgn.length >= 2 ? cleanIgn : undefined,
            freeFireUid: cleanUid.length >= 5 ? cleanUid : undefined,
          })
        );
      } catch {
        // ignore storage errors
      }
    }
  };

  const handleGoogle = async () => {
    setBusy(true);
    setErrorMsg('');
    try {
      savePendingFfInfo();
      await signInWithPopup(auth, googleProvider);
      onAuthSuccess?.();
      onNotify('Signed in successfully. Check Profile to confirm your exact FF ID & Name.', 'success');
      onClose();
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Google sign-in failed.';
      if (raw.includes('popup-blocked')) {
        setErrorMsg('Popup was blocked by your browser. Please allow popups or sign in with Email & Password below.');
      } else if (raw.includes('popup-closed-by-user')) {
        setErrorMsg('Google sign-in was cancelled. Tap again or use Email & Password below.');
      } else if (raw.includes('unauthorized-domain')) {
        setErrorMsg('This domain is not authorized in Firebase Console yet. Contact Admin or add it under Authorized domains.');
      } else if (raw.includes('network-request-failed')) {
        setErrorMsg('Network error. Check your internet connection and try again.');
      } else {
        setErrorMsg(raw.replace('Firebase: ', ''));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSendVerification = async () => {
    const user = auth.currentUser;
    if (!user) return;
    if (resendCooldown > 0) return;
    setBusy(true);
    setErrorMsg('');
    try {
      await sendEmailVerification(user, { url: window.location.origin });
      setResendCooldown(60);
      onNotify(`Verification email sent to ${user.email || email}. Check Inbox & Spam!`, 'success');
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Could not send verification email.';
      if (raw.includes('too-many-requests')) {
        setErrorMsg('Too many emails sent. Please wait a minute and check your Inbox/Spam folder.');
      } else {
        setErrorMsg(raw.replace('Firebase: ', ''));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCheckVerified = async () => {
    const user = auth.currentUser;
    if (!user) {
      onClose();
      return;
    }
    setBusy(true);
    setErrorMsg('');
    try {
      await user.reload();
      if (auth.currentUser?.emailVerified) {
        onNotify(
          signupBonusAmount > 0
            ? `Email verified! Welcome to FF ADDA (₹${signupBonusAmount} bonus added to Deposit wallet).`
            : 'Email verified! Welcome to FF ADDA.',
          'success'
        );
        onClose();
      } else {
        setErrorMsg('Email not verified yet. Please click the verification link in your Inbox (or Spam folder) first.');
      }
    } catch {
      setErrorMsg('Could not check verification status right now. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'signin' && loginCooldown > 0) {
      setErrorMsg(`Too many failed attempts. Please wait ${loginCooldown}s before trying again.`);
      return;
    }
    setBusy(true);
    setErrorMsg('');
    try {
      if (mode === 'reset') {
        await sendPasswordResetEmail(auth, email.trim());
        onNotify('Password reset email sent. Check your inbox.', 'success');
        setMode('signin');
      } else if (mode === 'signup') {
        const cleanIgn = ffName.trim().slice(0, 40);
        const cleanUid = ffUid.replace(/\D/g, '').slice(0, 20);
        if (cleanIgn.length < 2) {
          setErrorMsg('Please enter your exact Free Fire In-Game Name (at least 2 characters).');
          setBusy(false);
          return;
        }
        if (cleanUid.length < 5 || cleanUid.length > 20) {
          setErrorMsg('Please enter your valid Free Fire UID / Game ID (5 to 20 digits).');
          setBusy(false);
          return;
        }

        savePendingFfInfo();
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(cred.user, { displayName: cleanIgn });
        onAuthSuccess?.();
        try {
          await sendEmailVerification(cred.user, { url: window.location.origin });
          setResendCooldown(60);
        } catch {
          // non-fatal; user can tap Resend on the next screen
        }
        onNotify(
          `Verification link sent to ${email.trim()}. Check your Inbox & Spam folder!`,
          'info'
        );
        setMode('verify-email');
      } else {
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        setLoginAttempts(0);
        setLoginCooldown(0);
        writeLoginRateState(0, 0);
        onAuthSuccess?.();
        if (!cred.user.emailVerified) {
          onNotify('Signed in! Please verify your email address from your inbox.', 'info');
          setMode('verify-email');
        } else {
          onNotify('Welcome back!', 'success');
          onClose();
        }
      }
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Authentication failed.';
      if (raw.includes('too-many-requests')) {
        const lockUntil = Date.now() + LOGIN_LOCKOUT_SECONDS * 1000;
        writeLoginRateState(0, lockUntil);
        setLoginAttempts(0);
        setLoginCooldown(LOGIN_LOCKOUT_SECONDS);
        setErrorMsg(`Too many login attempts. Account sign-in paused for ${LOGIN_LOCKOUT_SECONDS}s.`);
      } else if (raw.includes('operation-not-allowed')) {
        setErrorMsg(
          'Email/Password login is currently turned off. Please try again later or sign in from the Sign In tab.'
        );
      } else if (raw.includes('email-already-in-use')) {
        setErrorMsg('This email is already registered. Switch to Sign In above.');
      } else if (raw.includes('invalid-credential') || raw.includes('wrong-password')) {
        if (mode === 'signin') {
          const next = loginAttempts + 1;
          if (next >= MAX_LOGIN_ATTEMPTS) {
            const lockUntil = Date.now() + LOGIN_LOCKOUT_SECONDS * 1000;
            writeLoginRateState(0, lockUntil);
            setLoginAttempts(0);
            setLoginCooldown(LOGIN_LOCKOUT_SECONDS);
            setErrorMsg(`Too many wrong passwords. Login locked for ${LOGIN_LOCKOUT_SECONDS}s.`);
          } else {
            writeLoginRateState(next, 0);
            setLoginAttempts(next);
            setErrorMsg(`Wrong email or password. ${MAX_LOGIN_ATTEMPTS - next} attempt(s) left before cooldown.`);
          }
        } else {
          setErrorMsg('Wrong email or password. Please check and try again.');
        }
      } else if (raw.includes('weak-password')) {
        setErrorMsg('Password must be at least 6 characters.');
      } else {
        setErrorMsg(raw.replace('Firebase: ', ''));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="w-full max-w-md bg-[#111115] border border-zinc-800 rounded-2xl p-6 space-y-4 shadow-2xl my-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-3xl font-display font-bold tracking-wide text-zinc-100">
              {mode === 'signin'
                ? t('auth_sign_in_title')
                : mode === 'signup'
                  ? t('auth_sign_up_title')
                  : mode === 'verify-email'
                    ? t('auth_verify_title')
                    : t('auth_reset_title')}
            </h2>
            <p className="text-xs text-zinc-400 mt-1">
              {mode === 'verify-email'
                ? 'Confirm your email address using the verification link we sent.'
                : mode === 'signup'
                  ? signupBonusAmount > 0
                    ? `New users get ₹${signupBonusAmount} automatic bonus directly in Deposit wallet!`
                    : 'Create your player account with Email Verification.'
                  : 'Sign in with Google or verified Email.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Email Verification Step */}
        {mode === 'verify-email' ? (
          <div className="space-y-4">
            <div className="rounded-xl bg-[#A3FF12]/10 border border-[#A3FF12]/35 p-4 space-y-2">
              <div className="flex items-center gap-2 text-[#A3FF12] font-bold text-sm">
                <Mail className="w-4 h-4 shrink-0" />
                Verification Link Sent!
              </div>
              <p className="text-xs text-zinc-200 leading-relaxed">
                Please check your <strong>Inbox or Spam / Junk folder</strong> for the verification link (<strong className="text-white break-all">{auth.currentUser?.email || email}</strong>).
              </p>
              {signupBonusAmount > 0 && (
                <p className="text-[11px] font-semibold text-[#A3FF12]">
                  Your ₹{signupBonusAmount} Signup Bonus is being added directly to your Deposit wallet!
                </p>
              )}
            </div>

            {errorMsg && (
              <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-xl px-3 py-2 leading-relaxed">
                {errorMsg}
              </p>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={handleCheckVerified}
              className="w-full h-11 rounded-xl bg-[#A3FF12] hover:bg-[#b5ff3b] text-zinc-950 font-bold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              {busy ? 'Checking...' : "I've Verified — Continue"}
            </button>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={busy || resendCooldown > 0}
                onClick={handleSendVerification}
                className="flex-1 h-10 rounded-xl bg-zinc-900 border border-zinc-700 hover:border-orange-500/50 text-xs font-semibold text-zinc-100 inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend Email'}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="flex-1 h-10 rounded-xl bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 text-xs font-medium text-zinc-300 cursor-pointer"
              >
                Continue to App
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Dynamic Free Signup Reward Banner (top of AuthModal) */}
            {mode !== 'reset' && signupBonusAmount > 0 && (
              <div className="rounded-xl bg-[#A3FF12]/12 border border-[#A3FF12]/45 px-3.5 py-2.5 flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Gift className="w-5 h-5 text-[#A3FF12] shrink-0" />
                  <div className="text-[11px] leading-snug text-zinc-200">
                    <p className="font-bold text-[#A3FF12]">
                      Sign Up Reward: ₹{signupBonusAmount} FREE!
                    </p>
                    <p className="text-zinc-300">
                      New account khullei ₹{signupBonusAmount} direct apnar Deposit wallet-e add hoye jabe (no approval needed, 1-time).
                    </p>
                  </div>
                </div>
                {mode === 'signin' && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signup');
                      setErrorMsg('');
                    }}
                    className="h-8 px-3 rounded-lg bg-[#A3FF12] hover:bg-[#b5ff3b] text-zinc-950 font-bold text-[11px] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Claim ₹{signupBonusAmount}
                  </button>
                )}
              </div>
            )}

            {/* Clear FF ID & Name Same Warning */}
            {mode === 'signup' && (
              <div className="rounded-xl bg-orange-500/10 border border-orange-500/35 px-3.5 py-2 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-orange-400 shrink-0 mt-0.5" />
                <p className="text-[11px] leading-relaxed text-orange-200">
                  Apnar <strong>Game ID (Free Fire UID)</strong> ar <strong>Name (IGN)</strong> Free Fire-er moto ekdom same din.
                </p>
              </div>
            )}

            {/* Mode Switcher Tabs */}
            {mode !== 'reset' && (
              <div className="grid grid-cols-2 gap-1.5 bg-[#09090B] p-1 rounded-xl border border-zinc-800">
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setErrorMsg('');
                  }}
                  className={`h-9 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    mode === 'signin' ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {t('sign_in')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setErrorMsg('');
                  }}
                  className={`h-9 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    mode === 'signup' ? 'bg-orange-500 text-zinc-950' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {signupBonusAmount > 0 ? `${t('sign_up')} (+₹${signupBonusAmount})` : t('sign_up')}
                </button>
              </div>
            )}

            {mode === 'signup' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-[11px] text-zinc-300 font-medium">
                    {t('auth_ff_name')}
                  </span>
                  <div className="relative">
                    <User className="w-4 h-4 text-zinc-500 absolute left-3 top-3" />
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={40}
                      value={ffName}
                      onChange={(e) => setFfName(e.target.value)}
                      placeholder="BLAZE_IND"
                      className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-sm text-zinc-100"
                    />
                  </div>
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] text-zinc-300 font-medium">
                    {t('auth_ff_id')}
                  </span>
                  <div className="relative">
                    <Hash className="w-4 h-4 text-zinc-500 absolute left-3 top-3" />
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      minLength={5}
                      maxLength={20}
                      value={ffUid}
                      onChange={(e) => setFfUid(e.target.value.replace(/\D/g, '').slice(0, 20))}
                      placeholder="184920331"
                      className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-sm font-mono text-zinc-100"
                    />
                  </div>
                </label>
              </div>
            )}

            {mode === 'signin' && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleGoogle}
                  className="w-full h-11 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 font-semibold text-sm flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4 text-orange-600" />
                  {t('auth_continue_google')}
                </button>

                <div className="relative flex items-center py-0.5">
                  <div className="flex-1 border-t border-zinc-800" />
                  <span className="px-3 text-[11px] text-zinc-500 whitespace-nowrap">
                    {t('auth_or_email')}
                  </span>
                  <div className="flex-1 border-t border-zinc-800" />
                </div>
              </>
            )}

            <form onSubmit={handleEmailSubmit} className="space-y-3">
              <label className="block space-y-1">
                <span className="text-xs text-zinc-400">{t('auth_email_label')}</span>
                <div className="relative">
                  <Mail className="w-4 h-4 text-zinc-500 absolute left-3 top-3" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="player@example.com"
                    className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-sm text-zinc-100"
                  />
                </div>
              </label>

              {mode !== 'reset' && (
                <label className="block space-y-1">
                  <span className="text-xs text-zinc-400">{t('auth_password_label')}</span>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-zinc-500 absolute left-3 top-3" />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-sm text-zinc-100"
                    />
                  </div>
                </label>
              )}

              {mode === 'signup' && (
                <div className="rounded-xl bg-amber-500/12 border border-amber-500/40 px-3 py-2 text-[11px] text-amber-100 leading-snug">
                  Please check your <strong className="text-amber-300">Inbox or Spam / Junk folder</strong> for the verification link.
                </div>
              )}

              {errorMsg && (
                <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-xl px-3 py-2 leading-relaxed">
                  {errorMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={busy || (mode === 'signin' && loginCooldown > 0)}
                className="w-full h-11 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-semibold text-sm transition-colors disabled:opacity-60 cursor-pointer"
              >
                {busy
                  ? t('auth_please_wait')
                  : mode === 'signin'
                    ? loginCooldown > 0
                      ? `Locked (${loginCooldown}s)`
                      : t('sign_in')
                    : mode === 'signup'
                      ? signupBonusAmount > 0
                        ? `${t('auth_create_btn')} (+₹${signupBonusAmount})`
                        : t('auth_create_btn')
                      : t('auth_send_reset')}
              </button>
            </form>

            <div className="flex items-center justify-between text-xs text-zinc-400 pt-1">
              {mode === 'signin' ? (
                <>
                  <button type="button" onClick={() => setMode('signup')} className="hover:text-orange-400 cursor-pointer">
                    {t('auth_need_account')}
                  </button>
                  <button type="button" onClick={() => setMode('reset')} className="hover:text-orange-400 cursor-pointer">
                    {t('auth_forgot')}
                  </button>
                </>
              ) : (
                <button type="button" onClick={() => setMode('signin')} className="hover:text-orange-400 cursor-pointer">
                  {t('auth_back_signin')}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
