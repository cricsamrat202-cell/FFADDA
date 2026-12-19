import React, { useState } from 'react';
import {
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
} from 'firebase/auth';
import { X, ShieldCheck, Mail, Lock, User, Hash, AlertCircle } from 'lucide-react';
import { auth, googleProvider } from '../firebase';

export const PENDING_SIGNUP_KEY = 'ff_adda_pending_signup';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ open, onClose, onNotify }) => {
  const [mode, setMode] = useState<'signin' | 'signup' | 'reset'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [ffName, setFfName] = useState('');
  const [ffUid, setFfUid] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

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

        // Save before creating account so onAuthStateChanged picks up exact FF Name & ID immediately
        try {
          sessionStorage.setItem(
            PENDING_SIGNUP_KEY,
            JSON.stringify({ ign: cleanIgn, freeFireUid: cleanUid })
          );
        } catch {
          // ignore
        }

        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(cred.user, { displayName: cleanIgn });
        onNotify('Account created with your Free Fire ID & Name. Welcome to FF ADDA!', 'success');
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
          'Email/Password sign-in is not yet enabled in Firebase Console. Use Google Sign-In above, or enable Email/Password under Authentication > Sign-in method.'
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
                ? 'Register with your real Free Fire ID (Game ID) & In-Game Name.'
                : 'Secure Firebase session for tournaments, room access, and wallet tracking.'}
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

        {/* Clear FF ID & Name Same Warning */}
        {mode === 'signup' && (
          <div className="rounded-xl bg-orange-500/10 border border-orange-500/35 px-3.5 py-2.5 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-orange-400 shrink-0 mt-0.5" />
            <div className="text-[11px] leading-relaxed text-orange-200">
              <p className="font-semibold text-orange-300">Important: Same FF ID &amp; Name Required</p>
              <p className="text-orange-200/90">
                Apnar <strong>Game ID (Free Fire UID)</strong> ar <strong>Name (IGN)</strong> Free Fire-er moto ekdom same to same din. Match verification &amp; kill count er jonno eta milano hobe.
              </p>
            </div>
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
              Sign Up (New)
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
          {mode === 'signup' ? 'Sign Up with Google' : 'Continue with Google'}
        </button>
        {mode === 'signup' && (
          <p className="text-[10px] text-zinc-500 text-center -mt-2">
            Google diye signup korleo uporer FF Name &amp; Game ID save hobe (ba pore Profile-e edit korte parben).
          </p>
        )}

        <div className="flex items-center gap-3 text-xs text-zinc-500">
          <div className="h-px flex-1 bg-zinc-800" />
          <span>or use email</span>
          <div className="h-px flex-1 bg-zinc-800" />
        </div>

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
                  ? 'Create Account'
                  : 'Send Reset Link'}
          </button>
        </form>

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
