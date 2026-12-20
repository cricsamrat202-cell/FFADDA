import React, { useEffect, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, KeyRound, Lock, RefreshCw, ShieldCheck } from 'lucide-react';
import {
  loadAdminPanelLock,
  saveAdminPanelPassword,
  verifyAdminPanelPassword,
  type AdminPanelLock,
} from '../../lib/adminLock';

interface AdminPasswordGateProps {
  adminEmail: string;
  onUnlocked: () => void;
  onExit: () => void;
  onSignOut: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_SECONDS = 120;
const ADMIN_LOCK_RATE_KEY = 'ffadda_admin_lock_rate';

function readAdminRateState(): { attempts: number; lockUntil: number } {
  try {
    const raw = window.localStorage.getItem(ADMIN_LOCK_RATE_KEY);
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

function writeAdminRateState(attempts: number, lockUntil: number): void {
  try {
    if (attempts <= 0 && lockUntil <= 0) {
      window.localStorage.removeItem(ADMIN_LOCK_RATE_KEY);
    } else {
      window.localStorage.setItem(ADMIN_LOCK_RATE_KEY, JSON.stringify({ attempts, lockUntil }));
    }
  } catch {
    // ignore storage errors
  }
}

export const AdminPasswordGate: React.FC<AdminPasswordGateProps> = ({
  adminEmail,
  onUnlocked,
  onExit,
  onSignOut,
  onNotify,
}) => {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [lock, setLock] = useState<AdminPanelLock | null>(null);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [attempts, setAttempts] = useState(() => readAdminRateState().attempts);
  const [cooldownLeft, setCooldownLeft] = useState(() => {
    const left = Math.ceil((readAdminRateState().lockUntil - Date.now()) / 1000);
    return left > 0 ? left : 0;
  });

  const fetchLock = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await loadAdminPanelLock();
      setLock(data);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Could not verify Admin Panel password status.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchLock();
  }, []);

  useEffect(() => {
    if (cooldownLeft <= 0) return;
    const timer = window.setInterval(() => {
      const left = Math.ceil((readAdminRateState().lockUntil - Date.now()) / 1000);
      if (left <= 0) {
        setCooldownLeft(0);
        setAttempts(0);
        writeAdminRateState(0, 0);
      } else {
        setCooldownLeft(left);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownLeft]);

  const handleSetupPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const clean = password.trim();
    if (clean.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }
    if (clean !== confirmPassword.trim()) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      await saveAdminPanelPassword(clean);
      setPassword('');
      setConfirmPassword('');
      onNotify('Admin Panel password set! Panel is now protected.', 'success');
      onUnlocked();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save password.');
    } finally {
      setBusy(false);
    }
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lock || cooldownLeft > 0) return;
    setErrorMsg('');
    if (!password.trim()) {
      setErrorMsg('Enter your Admin Panel password.');
      return;
    }
    setBusy(true);
    try {
      const ok = await verifyAdminPanelPassword(password, lock);
      if (ok) {
        setPassword('');
        setAttempts(0);
        setCooldownLeft(0);
        writeAdminRateState(0, 0);
        onUnlocked();
        return;
      }
      const nextAttempts = attempts + 1;
      setPassword('');
      if (nextAttempts >= MAX_FAILED_ATTEMPTS) {
        const lockUntil = Date.now() + LOCKOUT_SECONDS * 1000;
        writeAdminRateState(0, lockUntil);
        setCooldownLeft(LOCKOUT_SECONDS);
        setAttempts(0);
        setErrorMsg(`Too many wrong attempts. Try again in ${LOCKOUT_SECONDS}s.`);
      } else {
        writeAdminRateState(nextAttempts, 0);
        setAttempts(nextAttempts);
        setErrorMsg(
          `Incorrect password. ${MAX_FAILED_ATTEMPTS - nextAttempts} attempt(s) left.`
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#09090B] text-zinc-100 flex items-center justify-center p-6">
        <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-8 text-center space-y-2 max-w-sm w-full">
          <Lock className="w-8 h-8 text-orange-400 mx-auto animate-pulse" />
          <h1 className="text-xl font-display font-bold">Checking Admin Lock</h1>
          <p className="text-xs text-zinc-400">Verifying security status...</p>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="min-h-screen bg-[#09090B] text-zinc-100 flex items-center justify-center p-6">
        <div className="bg-[#111115] border border-red-500/40 rounded-2xl p-7 text-center space-y-4 max-w-sm w-full">
          <ShieldCheck className="w-9 h-9 text-red-400 mx-auto" />
          <div className="space-y-1">
            <h1 className="text-xl font-display font-bold">Security Check Failed</h1>
            <p className="text-xs text-zinc-400 leading-relaxed">{loadError}</p>
          </div>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => void fetchLock()}
              className="h-10 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry
            </button>
            <button
              type="button"
              onClick={onExit}
              className="h-10 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-zinc-600 text-xs text-zinc-300 cursor-pointer"
            >
              Back to Player App
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isSetupMode = !lock;

  return (
    <div className="min-h-screen bg-[#09090B] text-zinc-100 flex items-center justify-center p-5">
      <div className="bg-[#111115] border border-orange-500/40 rounded-2xl p-6 sm:p-7 max-w-md w-full space-y-5 shadow-2xl">
        <div className="text-center space-y-1.5">
          <div className="w-12 h-12 rounded-2xl bg-orange-500/15 border border-orange-500/40 mx-auto flex items-center justify-center">
            {isSetupMode ? (
              <KeyRound className="w-6 h-6 text-[#A3FF12]" />
            ) : (
              <Lock className="w-6 h-6 text-orange-400" />
            )}
          </div>
          <p className="text-[11px] text-[#A3FF12] font-semibold tracking-wide">
            {isSetupMode ? 'First-Time Security Setup' : 'Protected Owner Area'}
          </p>
          <h1 className="text-2xl sm:text-3xl font-display font-extrabold text-zinc-100">
            {isSetupMode ? 'Set Admin Password' : 'Enter Admin Password'}
          </h1>
          <p className="text-xs text-zinc-400 leading-relaxed">
            {isSetupMode
              ? 'Create a secret password for your Admin Panel. Every time you open /admin, this password will be required.'
              : 'Your Admin Panel is locked for extra protection. Enter your password to continue.'}
          </p>
          <p className="text-[11px] font-mono text-zinc-500 truncate pt-0.5">{adminEmail}</p>
        </div>

        <form onSubmit={isSetupMode ? handleSetupPassword : handleUnlock} className="space-y-3.5">
          <label className="block space-y-1">
            <span className="text-xs text-zinc-300 font-medium">
              {isSetupMode ? 'New Admin Password (min 6 characters)' : 'Admin Password'}
            </span>
            <div className="relative">
              <input
                type={showPass ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={isSetupMode ? 'new-password' : 'current-password'}
                autoFocus
                disabled={busy || cooldownLeft > 0}
                placeholder={isSetupMode ? 'Create a strong password' : 'Enter password'}
                className="w-full h-11 pl-3.5 pr-11 rounded-xl bg-[#09090B] border border-zinc-700 focus:border-orange-500 focus:outline-none text-sm text-zinc-100 disabled:opacity-50"
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                aria-label={showPass ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-2.5 p-1 text-zinc-400 hover:text-zinc-100 cursor-pointer"
              >
                {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </label>

          {isSetupMode && (
            <label className="block space-y-1">
              <span className="text-xs text-zinc-300 font-medium">Confirm Password</span>
              <input
                type={showPass ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                disabled={busy}
                placeholder="Re-enter password"
                className="w-full h-11 px-3.5 rounded-xl bg-[#09090B] border border-zinc-700 focus:border-orange-500 focus:outline-none text-sm text-zinc-100 disabled:opacity-50"
              />
            </label>
          )}

          {errorMsg && (
            <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-xl px-3 py-2">
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={busy || cooldownLeft > 0}
            className="w-full h-11 rounded-xl bg-orange-500 hover:bg-orange-400 disabled:opacity-50 text-zinc-950 font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <Lock className="w-4 h-4" />
            {busy
              ? 'Verifying...'
              : cooldownLeft > 0
                ? `Locked (${cooldownLeft}s)`
                : isSetupMode
                  ? 'Save Password & Open Admin'
                  : 'Unlock Admin Panel'}
          </button>
        </form>

        <div className="flex items-center justify-between gap-2 pt-1 border-t border-zinc-800/80">
          <button
            type="button"
            onClick={onExit}
            className="text-xs text-zinc-400 hover:text-zinc-100 inline-flex items-center gap-1 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Player App
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="text-xs text-red-400 hover:text-red-300 cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
};

interface AdminPasswordSettingsCardProps {
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export const AdminPasswordSettingsCard: React.FC<AdminPasswordSettingsCardProps> = ({
  onNotify,
}) => {
  const [currentPass, setCurrentPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const next = newPass.trim();
    if (next.length < 6) {
      onNotify('New password must be at least 6 characters.', 'error');
      return;
    }
    if (next !== confirmPass.trim()) {
      onNotify('New passwords do not match.', 'error');
      return;
    }
    setBusy(true);
    try {
      const existingLock = await loadAdminPanelLock();
      if (existingLock) {
        const ok = await verifyAdminPanelPassword(currentPass, existingLock);
        if (!ok) {
          onNotify('Current password is incorrect.', 'error');
          setBusy(false);
          return;
        }
      }
      await saveAdminPanelPassword(next);
      setCurrentPass('');
      setNewPass('');
      setConfirmPass('');
      onNotify('Admin Panel password updated!', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update password.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={handleChangePassword}
      className="bg-[#111115] border border-orange-500/30 rounded-2xl p-5 max-w-2xl space-y-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-display font-bold text-zinc-100 inline-flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#A3FF12]" />
            Admin Panel Password
          </h3>
          <p className="text-xs text-zinc-400 mt-0.5">
            Change the secret password required every time anyone opens /admin.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowPass((v) => !v)}
          className="p-2 rounded-lg bg-[#09090B] border border-zinc-800 text-zinc-400 hover:text-zinc-100 cursor-pointer"
          aria-label={showPass ? 'Hide passwords' : 'Show passwords'}
        >
          {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="space-y-1">
          <span className="text-xs text-zinc-400">Current Password</span>
          <input
            type={showPass ? 'text' : 'password'}
            required
            value={currentPass}
            onChange={(e) => setCurrentPass(e.target.value)}
            autoComplete="current-password"
            placeholder="Current"
            className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-sm text-zinc-100"
          />
        </label>
        <label className="space-y-1">
          <span className="text-xs text-zinc-400">New Password (6+)</span>
          <input
            type={showPass ? 'text' : 'password'}
            required
            value={newPass}
            onChange={(e) => setNewPass(e.target.value)}
            autoComplete="new-password"
            placeholder="New password"
            className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-sm text-zinc-100"
          />
        </label>
        <label className="space-y-1">
          <span className="text-xs text-zinc-400">Confirm New</span>
          <input
            type={showPass ? 'text' : 'password'}
            required
            value={confirmPass}
            onChange={(e) => setConfirmPass(e.target.value)}
            autoComplete="new-password"
            placeholder="Confirm"
            className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-sm text-zinc-100"
          />
        </label>
      </div>

      <button
        type="submit"
        disabled={busy}
        className="h-10 px-5 rounded-xl bg-[#A3FF12] hover:bg-[#93e610] disabled:opacity-50 text-zinc-950 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
      >
        <Lock className="w-3.5 h-3.5" />
        {busy ? 'Updating...' : 'Update Password'}
      </button>
    </form>
  );
};

