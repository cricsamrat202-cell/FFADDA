import React, { useEffect, useRef, useState } from 'react';
import {
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  type ConfirmationResult,
} from 'firebase/auth';
import {
  X,
  ShieldCheck,
  Mail,
  Lock,
  User,
  Hash,
  AlertCircle,
  Phone,
  Gift,
  KeyRound,
} from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import { SIGNUP_BONUS_AMOUNT } from '../lib/constants';

export const PENDING_SIGNUP_KEY = 'ff_adda_pending_signup';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
  signupBonusAmount?: number;
  initialMode?: 'signin' | 'signup';
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  onClose,
  onNotify,
  signupBonusAmount = SIGNUP_BONUS_AMOUNT,
  initialMode = 'signin',
}) => {
  const [mode, setMode] = useState<'signin' | 'signup' | 'reset'>(initialMode);
  const [authMethod, setAuthMethod] = useState<'email' | 'phone'>('email');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [ffName, setFfName] = useState('');
  const [ffUid, setFfUid] = useState('');

  // Phone OTP state
  const [countryCode, setCountryCode] = useState('+91');
  const [phoneDigits, setPhoneDigits] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [confirmation, setConfirmation] = useState<ConfirmationResult | null>(null);
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);
  const recaptchaContainerRef = useRef<HTMLDivElement | null>(null);

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const clearRecaptcha = () => {
    try {
      recaptchaRef.current?.clear();
    } catch {
      // ignore cleanup errors
    }
    recaptchaRef.current = null;
    if (recaptchaContainerRef.current) {
      recaptchaContainerRef.current.innerHTML = '';
    }
  };

  useEffect(() => {
    if (open) {
      setMode(initialMode);
    } else {
      clearRecaptcha();
      setConfirmation(null);
      setOtpCode('');
      setErrorMsg('');
    }
    return () => {
      clearRecaptcha();
    };
  }, [open, initialMode]);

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
      onNotify('Signed in successfully. Check Profile to confirm your exact FF ID & Name.', 'success');
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      setErrorMsg(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const digits = phoneDigits.replace(/\D/g, '');
    if (digits.length < 8 || digits.length > 15) {
      setErrorMsg('Enter a valid mobile number (e.g. 10 digits for India).');
      return;
    }
    if (mode === 'signup') {
      const cleanIgn = ffName.trim().slice(0, 40);
      const cleanUid = ffUid.replace(/\D/g, '').slice(0, 20);
      if (cleanIgn.length < 2) {
        setErrorMsg('Please enter your exact Free Fire In-Game Name (at least 2 characters).');
        return;
      }
      if (cleanUid.length < 5 || cleanUid.length > 20) {
        setErrorMsg('Please enter your valid Free Fire UID / Game ID (5 to 20 digits).');
        return;
      }
    }

    const fullPhone = `${countryCode.startsWith('+') ? countryCode : `+${countryCode}`}${digits}`;
    setBusy(true);
    try {
      savePendingFfInfo();
      clearRecaptcha();
      if (!recaptchaContainerRef.current) {
        throw new Error('Verification widget unavailable. Please retry.');
      }
      recaptchaRef.current = new RecaptchaVerifier(auth, recaptchaContainerRef.current, {
        size: 'invisible',
      });
      const result = await signInWithPhoneNumber(auth, fullPhone, recaptchaRef.current);
      setConfirmation(result);
      onNotify(`OTP sent to ${fullPhone}. Check your SMS inbox.`, 'success');
    } catch (err) {
      clearRecaptcha();
      const raw = err instanceof Error ? err.message : 'Failed to send OTP.';
      if (raw.includes('operation-not-allowed')) {
        setErrorMsg(
          'Phone OTP login is not yet enabled in Firebase Console. Enable Phone under Authentication → Sign-in method.'
        );
      } else if (raw.includes('billing-not-enabled')) {
        setErrorMsg(
          'Firebase SMS OTP requires billing enabled (Blaze plan) or test phone numbers configured in Firebase Authentication → Sign-in method → Phone.'
        );
      } else if (raw.includes('invalid-phone-number')) {
        setErrorMsg('Invalid mobile number format. Check country code and number.');
      } else if (raw.includes('too-many-requests')) {
        setErrorMsg('Too many OTP attempts. Please wait a few minutes and try again.');
      } else {
        setErrorMsg(raw.replace('Firebase: ', ''));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmation) return;
    const cleanOtp = otpCode.replace(/\D/g, '');
    if (cleanOtp.length < 6) {
      setErrorMsg('Enter the 6-digit OTP code from SMS.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    try {
      savePendingFfInfo();
      const cred = await confirmation.confirm(cleanOtp);
      const cleanIgn = ffName.trim().slice(0, 40);
      if (cleanIgn.length >= 2 && !cred.user.displayName) {
        try {
          await updateProfile(cred.user, { displayName: cleanIgn });
        } catch {
          // ignore
        }
      }
      onNotify('Mobile number verified! Welcome to FF ADDA.', 'success');
      onClose();
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'OTP verification failed.';
      if (raw.includes('invalid-verification-code')) {
        setErrorMsg('Wrong OTP code. Please check the SMS and try again.');
      } else if (raw.includes('code-expired')) {
        setErrorMsg('OTP expired. Tap Change Number and send a new OTP.');
      } else {
        setErrorMsg(raw.replace('Firebase: ', ''));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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
        onNotify(
          signupBonusAmount > 0
            ? `Account created! ₹${signupBonusAmount} signup bonus added directly to your Deposit wallet.`
            : 'Account created! Welcome to FF ADDA.',
          'success'
        );
        onClose();
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
        onNotify('Welcome back!', 'success');
        onClose();
      }
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Authentication failed.';
      if (raw.includes('operation-not-allowed')) {
        setErrorMsg(
          'Email/Password login is currently turned off. Please tap "Sign Up with Google" above for instant signup!'
        );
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
                ? 'Player Sign In'
                : mode === 'signup'
                  ? 'Create Account'
                  : 'Reset Password'}
            </h2>
            <p className="text-xs text-zinc-400 mt-1">
              {mode === 'signup'
                ? signupBonusAmount > 0
                  ? `New users get ₹${signupBonusAmount} automatic bonus directly in Deposit wallet!`
                  : 'Create your player account with Google, Mobile OTP, or Email.'
                : 'Sign in with Google, Mobile OTP, or Email.'}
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
              Sign In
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
              {signupBonusAmount > 0 ? `Sign Up (+₹${signupBonusAmount})` : 'Sign Up'}
            </button>
          </div>
        )}

        {mode === 'signup' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-[11px] text-zinc-300 font-medium">
                FF Name (Same as Game) *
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
                FF ID / Game ID (UID) *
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

        <button
          type="button"
          disabled={busy}
          onClick={handleGoogle}
          className="w-full h-11 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 font-semibold text-sm flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60 cursor-pointer"
        >
          <ShieldCheck className="w-4 h-4 text-orange-600" />
          {mode === 'signup'
            ? signupBonusAmount > 0
              ? `Sign Up with Google (+₹${signupBonusAmount} Bonus)`
              : 'Sign Up with Google'
            : 'Continue with Google'}
        </button>

        {/* Auth Method Toggle: Email vs Mobile Number OTP */}
        {mode !== 'reset' && (
          <div className="grid grid-cols-2 gap-1.5 bg-[#09090B] p-1 rounded-xl border border-zinc-800">
            <button
              type="button"
              onClick={() => {
                setAuthMethod('phone');
                setErrorMsg('');
              }}
              className={`h-8 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                authMethod === 'phone' ? 'bg-[#A3FF12] text-zinc-950' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Phone className="w-3.5 h-3.5" />
              Mobile OTP
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMethod('email');
                setErrorMsg('');
              }}
              className={`h-8 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                authMethod === 'email' ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Mail className="w-3.5 h-3.5" />
              Email
            </button>
          </div>
        )}

        {/* Mobile Number OTP Form */}
        {mode !== 'reset' && authMethod === 'phone' ? (
          !confirmation ? (
            <form onSubmit={handleSendOtp} className="space-y-3">
              <div className="space-y-1">
                <span className="text-xs text-zinc-400">Mobile Number</span>
                <div className="flex gap-2">
                  <select
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value)}
                    aria-label="Country code"
                    className="h-10 px-2.5 rounded-xl bg-[#09090B] border border-zinc-800 text-xs font-mono text-zinc-100"
                  >
                    <option value="+91">+91 IN</option>
                    <option value="+880">+880 BD</option>
                    <option value="+977">+977 NP</option>
                    <option value="+1">+1 US</option>
                  </select>
                  <div className="relative flex-1">
                    <Phone className="w-4 h-4 text-zinc-500 absolute left-3 top-3" />
                    <input
                      type="tel"
                      inputMode="numeric"
                      required
                      value={phoneDigits}
                      onChange={(e) => setPhoneDigits(e.target.value.replace(/\D/g, '').slice(0, 15))}
                      placeholder="10-digit mobile number"
                      className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-[#A3FF12] focus:outline-none text-sm font-mono text-zinc-100"
                    />
                  </div>
                </div>
              </div>

              <div ref={recaptchaContainerRef} />

              {errorMsg && (
                <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-xl px-3 py-2 leading-relaxed">
                  {errorMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full h-11 rounded-xl bg-[#A3FF12] hover:bg-[#b5ff3b] text-zinc-950 font-bold text-sm transition-colors disabled:opacity-60 cursor-pointer"
              >
                {busy ? 'Sending OTP...' : 'Send OTP Code'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-3">
              <div className="rounded-xl bg-[#09090B] border border-zinc-800 px-3.5 py-2.5 flex items-center justify-between text-xs">
                <span className="text-zinc-300 font-mono">
                  OTP sent to {countryCode}
                  {phoneDigits}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmation(null);
                    setOtpCode('');
                    setErrorMsg('');
                    clearRecaptcha();
                  }}
                  className="text-orange-400 hover:underline font-semibold cursor-pointer"
                >
                  Change
                </button>
              </div>

              <label className="block space-y-1">
                <span className="text-xs text-zinc-400">Enter 6-Digit OTP</span>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#A3FF12] absolute left-3 top-3" />
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="••••••"
                    className="w-full h-11 pl-9 pr-3 rounded-xl bg-[#09090B] border border-[#A3FF12]/50 focus:border-[#A3FF12] focus:outline-none text-lg tracking-[0.4em] font-mono text-center text-zinc-100"
                  />
                </div>
              </label>

              {errorMsg && (
                <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-xl px-3 py-2 leading-relaxed">
                  {errorMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full h-11 rounded-xl bg-[#A3FF12] hover:bg-[#b5ff3b] text-zinc-950 font-bold text-sm transition-colors disabled:opacity-60 cursor-pointer"
              >
                {busy ? 'Verifying...' : 'Verify OTP & Continue'}
              </button>
            </form>
          )
        ) : (
          <form onSubmit={handleEmailSubmit} className="space-y-3">
            <label className="block space-y-1">
              <span className="text-xs text-zinc-400">Email Address</span>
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
                <span className="text-xs text-zinc-400">Password</span>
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

            {errorMsg && (
              <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-xl px-3 py-2 leading-relaxed">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full h-11 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-semibold text-sm transition-colors disabled:opacity-60 cursor-pointer"
            >
              {busy
                ? 'Please wait...'
                : mode === 'signin'
                  ? 'Sign In'
                  : mode === 'signup'
                    ? signupBonusAmount > 0
                      ? `Create Account (+₹${signupBonusAmount} Bonus)`
                      : 'Create Account'
                    : 'Send Reset Link'}
            </button>
          </form>
        )}

        <div className="flex items-center justify-between text-xs text-zinc-400 pt-1">
          {mode === 'signin' ? (
            <>
              <button type="button" onClick={() => setMode('signup')} className="hover:text-orange-400 cursor-pointer">
                Need an account? Sign up
              </button>
              <button type="button" onClick={() => setMode('reset')} className="hover:text-orange-400 cursor-pointer">
                Forgot password?
              </button>
            </>
          ) : (
            <button type="button" onClick={() => setMode('signin')} className="hover:text-orange-400 cursor-pointer">
              Back to Sign In
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
