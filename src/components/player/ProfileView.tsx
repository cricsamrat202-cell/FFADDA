import React, { useState } from 'react';
import {
  LogOut,
  Shield,
  Trophy,
  Gift,
  Bell,
  HelpCircle,
  FileText,
  ChevronRight,
  Save,
  Edit3,
  Copy,
  Check,
  AlertCircle,
  Trash2,
  X,
  Send,
  Tag,
  Camera,
  Upload,
  Brain,
  History,
  Clock,
} from 'lucide-react';
import {
  signOut,
  deleteUser,
  EmailAuthProvider,
  GoogleAuthProvider,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
} from 'firebase/auth';
import { auth } from '../../firebase';
import type { PrivateUser, PublicProfile, QuizEntry, SubView, Wallet } from '../../types';
import { ASSETS, AVATAR_PRESETS, DEFAULT_TELEGRAM_GROUP_URL, formatDateTime } from '../../lib/constants';
import {
  deleteMyAccountData,
  loadUserQuizHistory,
  redeemPromoCode,
  updatePlayerAvatar,
  updateProfileInfo,
} from '../../lib/firestoreService';
import { formatQuizTimeSec } from '../../lib/quizQuestions';
import { compressAvatarToDataUrl } from '../../lib/imageUtils';
import { SafeImage } from '../SafeImage';
import { PWAInstallButton } from '../PWAInstallButton';
import { useLanguage } from '../../lib/i18n';
import { ThemeSelector } from '../../lib/theme';

interface ProfileViewProps {
  signedIn: boolean;
  profile: PublicProfile | null;
  privateUser: PrivateUser | null;
  wallet?: Wallet | null;
  isAdmin: boolean;
  unreadNotifications: number;
  referralMaxBonus?: number;
  quizEnabled?: boolean;
  onRequireAuth: () => void;
  onOpenSubView: (view: SubView) => void;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
  accountLoading?: boolean;
  accountError?: string;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  signedIn,
  profile,
  privateUser,
  wallet = null,
  isAdmin,
  unreadNotifications,
  referralMaxBonus = 500,
  quizEnabled = true,
  onRequireAuth,
  onOpenSubView,
  onRefresh,
  onNotify,
  accountLoading = false,
  accountError = '',
}) => {
  const { t } = useLanguage();
  const [editing, setEditing] = useState(false);
  const [ign, setIgn] = useState(profile?.ign || '');
  const [ffUid, setFfUid] = useState(profile?.freeFireUid || '');
  const [displayName, setDisplayName] = useState(privateUser?.displayName || '');
  const [syncSameName, setSyncSameName] = useState(true);
  const [phone, setPhone] = useState(privateUser?.phone || '');
  const [payoutMethod, setPayoutMethod] = useState(privateUser?.payoutMethod || 'Demo Payout');
  const [payoutHandle, setPayoutHandle] = useState(privateUser?.payoutHandle || '');
  const [copiedUid, setCopiedUid] = useState(false);
  const [busy, setBusy] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirmChecked, setDeleteConfirmChecked] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [promoBusy, setPromoBusy] = useState(false);
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);
  const [selectedAvatar, setSelectedAvatar] = useState('');
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarSaving, setAvatarSaving] = useState(false);
  const [quizHistoryOpen, setQuizHistoryOpen] = useState(false);
  const [quizHistoryLoading, setQuizHistoryLoading] = useState(false);
  const [quizHistory, setQuizHistory] = useState<Array<QuizEntry & { quizTitle: string }>>([]);

  const openQuizHistory = async () => {
    if (!profile) {
      onRequireAuth();
      return;
    }
    setQuizHistoryOpen(true);
    setQuizHistoryLoading(true);
    try {
      const items = await loadUserQuizHistory(profile.uid);
      setQuizHistory(items);
    } catch {
      onNotify('Failed to load quiz history.', 'error');
    } finally {
      setQuizHistoryLoading(false);
    }
  };

  const currentAuthUser = auth.currentUser;
  const providerIds = currentAuthUser?.providerData.map((p) => p.providerId) || [];
  const hasPasswordProvider = providerIds.includes('password');
  const hasGoogleProvider = providerIds.includes('google.com');
  const lastSignInMs = currentAuthUser?.metadata?.lastSignInTime
    ? new Date(currentAuthUser.metadata.lastSignInTime).getTime()
    : 0;
  const needsFreshLogin = !lastSignInMs || Date.now() - lastSignInMs > 4 * 60 * 1000;

  const openEditor = () => {
    const currentIgn = profile?.ign || '';
    const currentDisplay = privateUser?.displayName || '';
    setIgn(currentIgn);
    setFfUid(profile?.freeFireUid || '');
    setDisplayName(currentDisplay || currentIgn);
    setSyncSameName(!currentDisplay || currentDisplay === currentIgn);
    setPhone(privateUser?.phone || '');
    setPayoutMethod(privateUser?.payoutMethod || 'Demo Payout');
    setPayoutHandle(privateUser?.payoutHandle || '');
    setEditing(true);
  };

  const openAvatarPicker = () => {
    setSelectedAvatar(profile?.avatarUrl || ASSETS.defaultAvatar);
    setAvatarModalOpen(true);
  };

  const handleAvatarFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAvatarUploading(true);
    try {
      const dataUrl = await compressAvatarToDataUrl(file);
      setSelectedAvatar(dataUrl);
      onNotify('Photo ready! Tap "Save Avatar" to apply.', 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to process photo.', 'error');
    } finally {
      setAvatarUploading(false);
    }
  };

  const handleSaveAvatar = async () => {
    if (!profile) return;
    const nextAvatar = (selectedAvatar || ASSETS.defaultAvatar).trim();
    if (nextAvatar === (profile.avatarUrl || ASSETS.defaultAvatar)) {
      setAvatarModalOpen(false);
      return;
    }
    setAvatarSaving(true);
    try {
      await updatePlayerAvatar(profile.uid, nextAvatar);
      await onRefresh();
      setAvatarModalOpen(false);
      onNotify('Avatar updated successfully!', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save avatar.', 'error');
    } finally {
      setAvatarSaving(false);
    }
  };

  const handleCopyUid = async () => {
    if (!profile?.freeFireUid) return;
    try {
      await navigator.clipboard.writeText(profile.freeFireUid);
      setCopiedUid(true);
      onNotify('FF ID / Game ID copied.', 'info');
      setTimeout(() => setCopiedUid(false), 1800);
    } catch {
      onNotify('Copy failed. Please copy manually.', 'error');
    }
  };

  const handleRedeemPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !wallet) {
      onRequireAuth();
      return;
    }
    if (!promoCode.trim()) return;
    setPromoBusy(true);
    try {
      const bonus = await redeemPromoCode(profile, wallet, promoCode);
      setPromoCode('');
      await onRefresh();
      onNotify(`Promo applied! +₹${bonus} added to your wallet.`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Invalid promo code.', 'error');
    } finally {
      setPromoBusy(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const cleanIgn = ign.trim();
    const cleanUid = ffUid.replace(/\D/g, '');
    if (cleanIgn.length < 2) {
      onNotify('FF Name must be at least 2 characters.', 'error');
      return;
    }
    if (cleanUid.length < 5) {
      onNotify('FF ID / Game ID must be 5 to 20 digits.', 'error');
      return;
    }
    setBusy(true);
    try {
      await updateProfileInfo(profile.uid, {
        ign: cleanIgn,
        freeFireUid: cleanUid,
        displayName: syncSameName ? cleanIgn : displayName.trim() || cleanIgn,
        phone,
        payoutMethod,
        payoutHandle,
      });
      await onRefresh();
      setEditing(false);
      onNotify('FF ID, Name & Profile updated successfully!', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Update failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const user = auth.currentUser;
    if (!user || !profile) return;
    if (isAdmin) {
      setDeleteError('Admin/Owner accounts cannot be self-deleted from Profile.');
      return;
    }
    if (!deleteConfirmChecked) {
      setDeleteError('Please tick the confirmation box to continue.');
      return;
    }

    setDeleteBusy(true);
    setDeleteError('');
    try {
      // 1) Re-authenticate BEFORE deleting Firestore docs so Auth & DB stay in sync
      if (needsFreshLogin || deletePassword.length > 0) {
        if (hasPasswordProvider && user.email) {
          if (!deletePassword) {
            setDeleteError('Please enter your account password to confirm deletion.');
            setDeleteBusy(false);
            return;
          }
          const cred = EmailAuthProvider.credential(user.email, deletePassword);
          await reauthenticateWithCredential(user, cred);
        } else if (hasGoogleProvider) {
          await reauthenticateWithPopup(user, new GoogleAuthProvider());
        } else if (needsFreshLogin) {
          setDeleteError('For security, please Sign Out and Sign In again, then tap Delete Account.');
          setDeleteBusy(false);
          return;
        }
      }

      // 2) Delete Firestore account docs (users, public_profiles, wallets, notifications)
      //    so the player immediately disappears from the Admin Panel too
      await deleteMyAccountData(user.uid);

      // 3) Permanently delete Firebase Auth user
      try {
        await deleteUser(user);
      } catch (authErr) {
        const msg = authErr instanceof Error ? authErr.message : '';
        if (msg.includes('requires-recent-login')) {
          await signOut(auth);
        } else {
          throw authErr;
        }
      }

      setDeleteOpen(false);
      setDeletePassword('');
      setDeleteConfirmChecked(false);
      onNotify('Your account has been permanently deleted.', 'success');
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Failed to delete account.';
      if (raw.includes('wrong-password') || raw.includes('invalid-credential')) {
        setDeleteError('Incorrect password. Please try again.');
      } else if (raw.includes('requires-recent-login')) {
        setDeleteError('For security, please Sign Out and Sign In again, then tap Delete Account.');
      } else if (raw.includes('popup-closed-by-user')) {
        setDeleteError('Google verification popup was closed. Please try again.');
      } else {
        setDeleteError(raw.replace('Firebase: ', ''));
      }
    } finally {
      setDeleteBusy(false);
    }
  };

  if (!signedIn) {
    return (
      <div className="space-y-6">
        <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-10 text-center space-y-3">
          <h1 className="text-3xl font-display font-bold text-zinc-100">{t('profile_title')}</h1>
          <p className="text-sm text-zinc-400">
            {t('profile_signed_out_desc')}
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="h-11 px-6 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-bold text-sm cursor-pointer"
          >
            {t('profile_sign_in_btn')}
          </button>
        </div>

        <ThemeSelector />

        <div className="bg-[#111115] border border-orange-500/30 rounded-2xl p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img src="/pwa-192x192.png" alt="App Icon" className="w-11 h-11 rounded-xl border border-zinc-700 shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-zinc-100 truncate">{t('install_app_title')}</p>
              <p className="text-xs text-zinc-400 truncate">{t('install_app_sub')}</p>
            </div>
          </div>
          <PWAInstallButton />
        </div>

        <div className="bg-[#111115] border border-zinc-800 rounded-2xl divide-y divide-zinc-800">
          <button
            type="button"
            onClick={onRequireAuth}
            className="w-full h-14 px-4 flex items-center justify-between text-sm text-zinc-200 hover:bg-zinc-900/50 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-3">
              <Tag className="w-4 h-4 text-[#A3FF12]" />
              Promo Code
            </span>
            <ChevronRight className="w-4 h-4 text-zinc-500" />
          </button>
          {quizEnabled && (
            <button
              type="button"
              onClick={onRequireAuth}
              className="w-full h-14 px-4 flex items-center justify-between text-sm text-zinc-200 hover:bg-zinc-900/50 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-3">
                <History className="w-4 h-4 text-[#A3FF12]" />
                Quiz History
              </span>
              <ChevronRight className="w-4 h-4 text-zinc-500" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpenSubView('leaderboard')}
            className="w-full h-14 px-4 flex items-center justify-between text-sm text-zinc-200 hover:bg-zinc-900/50 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-3">
              <Trophy className="w-4 h-4 text-orange-400" />
              Results
            </span>
            <ChevronRight className="w-4 h-4 text-zinc-500" />
          </button>
          <a
            href={DEFAULT_TELEGRAM_GROUP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full h-14 px-4 flex items-center justify-between text-sm text-zinc-200 hover:bg-sky-500/10 transition-colors"
          >
            <span className="flex items-center gap-3">
              <Send className="w-4 h-4 text-sky-400" />
              {t('menu_telegram')}
            </span>
            <ChevronRight className="w-4 h-4 text-sky-400/70" />
          </a>
          {[
            { view: 'support' as const, label: t('menu_support'), icon: HelpCircle },
            { view: 'legal' as const, label: t('menu_legal'), icon: FileText },
          ].map(({ view, label, icon: Icon }) => (
            <button
              key={view}
              type="button"
              onClick={() => onOpenSubView(view)}
              className="w-full h-14 px-4 flex items-center justify-between text-sm text-zinc-200 hover:bg-zinc-900/50 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-3">
                <Icon className="w-4 h-4 text-orange-400" />
                {label}
              </span>
              <ChevronRight className="w-4 h-4 text-zinc-500" />
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (!profile || !privateUser) {
    return (
      <div className="space-y-4">
        <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-8 text-center space-y-3">
          <h1 className="text-2xl font-display font-bold text-zinc-100">
            {accountLoading ? t('profile_loading') : t('profile_error')}
          </h1>
          <p className="text-xs text-zinc-400 max-w-sm mx-auto leading-relaxed">
            {accountLoading
              ? t('profile_loading_sub')
              : accountError || t('profile_error')}
          </p>
          {!accountLoading && (
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => void onRefresh()}
                className="h-10 px-5 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-bold text-xs cursor-pointer"
              >
                {t('retry_sync')}
              </button>
              <button
                type="button"
                onClick={() => void signOut(auth)}
                className="h-10 px-5 rounded-xl bg-zinc-900 border border-zinc-700 hover:border-red-500/40 text-red-400 font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                {t('sign_out')}
              </button>
            </div>
          )}
        </div>

        <ThemeSelector />

        {isAdmin && (
          <button
            type="button"
            onClick={() => onOpenSubView('admin')}
            className="w-full bg-[#111115] border border-orange-500/50 hover:bg-orange-500/10 rounded-2xl p-4 flex items-center justify-between transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3 text-left">
              <Shield className="w-5 h-5 text-orange-400" />
              <div>
                <p className="text-sm font-semibold text-zinc-100">{t('open_admin')}</p>
                <p className="text-xs text-zinc-400">
                  Manage tournaments, payments, players, and settings.
                </p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-orange-400" />
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={openAvatarPicker}
              className="relative group shrink-0 rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#A3FF12] cursor-pointer"
              title="Change Avatar"
              aria-label="Change Avatar"
            >
              <SafeImage
                src={profile.avatarUrl || ASSETS.defaultAvatar}
                alt={profile.ign}
                className="w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-2xl object-cover border-2 border-zinc-700 group-hover:border-[#A3FF12] transition-colors"
              />
              <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-[#A3FF12] text-zinc-950 border-2 border-[#111115] flex items-center justify-center shadow-md group-hover:scale-105 transition-transform">
                <Camera className="w-3.5 h-3.5" />
              </span>
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <span className="capitalize">{privateUser.role}</span>
                <span>·</span>
                <span className={profile.accountStatus === 'active' ? 'text-[#A3FF12]' : 'text-red-400'}>
                  {profile.accountStatus}
                </span>
              </div>
              <h1 className="text-3xl font-display font-bold text-zinc-100 truncate">{profile.ign}</h1>
              <div className="flex flex-wrap items-center gap-2 mt-0.5">
                <p className="text-xs text-zinc-300 font-mono tabular-nums">
                  FF ID / Game ID: <span className="text-[#A3FF12] font-semibold">{profile.freeFireUid}</span>
                </p>
                <button
                  type="button"
                  onClick={handleCopyUid}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-[10px] text-zinc-200 cursor-pointer"
                  aria-label="Copy FF ID"
                >
                  {copiedUid ? <Check className="w-3 h-3 text-[#A3FF12]" /> : <Copy className="w-3 h-3" />}
                  {copiedUid ? 'Copied' : 'Copy'}
                </button>
              </div>
              <p className="text-[11px] text-zinc-500 mt-0.5">
                Joined {formatDateTime(privateUser.createdAt)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={openAvatarPicker}
              className="h-10 px-3.5 rounded-xl bg-[#A3FF12]/10 border border-[#A3FF12]/40 hover:bg-[#A3FF12]/20 text-xs font-semibold text-[#A3FF12] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Camera className="w-3.5 h-3.5" />
              Change Avatar
            </button>
            {!editing && (
              <button
                type="button"
                onClick={openEditor}
                className="h-10 px-4 rounded-xl bg-orange-500/15 border border-orange-500/40 hover:bg-orange-500/25 text-xs font-semibold text-orange-300 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                {t('edit_ff_id')}
              </button>
            )}
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="h-10 px-4 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-red-500/40 text-xs font-medium text-red-400 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              {t('sign_out')}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 mt-5 pt-5 border-t border-zinc-800">
          <div>
            <p className="text-[11px] text-zinc-500">Matches</p>
            <p className="text-2xl font-display font-bold text-zinc-100 tabular-nums">{profile.matchesPlayed}</p>
          </div>
          <div>
            <p className="text-[11px] text-zinc-500">Total Kills</p>
            <p className="text-2xl font-display font-bold text-orange-400 tabular-nums">{profile.totalKills}</p>
          </div>
          <div>
            <p className="text-[11px] text-zinc-500">Wins</p>
            <p className="text-2xl font-display font-bold text-[#A3FF12] tabular-nums">{profile.totalWins}</p>
          </div>
        </div>
      </div>

      {editing && (
        <form onSubmit={handleSave} className="bg-[#111115] border border-orange-500/40 rounded-2xl p-5 space-y-4">
          <div className="space-y-2">
            <h2 className="text-2xl font-display font-bold text-zinc-100">Edit Free Fire ID &amp; Profile</h2>
            <div className="rounded-xl bg-orange-500/10 border border-orange-500/30 px-3.5 py-2.5 flex items-start gap-2.5 text-[11px] text-orange-200 leading-relaxed">
              <AlertCircle className="w-4 h-4 text-orange-400 shrink-0 mt-0.5" />
              <p>
                Apnar <strong>Free Fire ID (Game ID)</strong> ar <strong>FF Name (IGN)</strong> game-er sathe ekdom same to same rakhun. Match result, kill count ar prize verification er somoy Admin ei ID ar Name milabe.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs text-zinc-300 font-medium">FF Name / In-Game Name (Same as Free Fire) *</span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={40}
                value={ign}
                onChange={(e) => {
                  const val = e.target.value;
                  setIgn(val);
                  if (syncSameName) setDisplayName(val);
                }}
                placeholder="BLAZE_IND"
                className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-sm text-zinc-100"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-zinc-300 font-medium">FF ID / Game ID (Free Fire UID) *</span>
              <input
                type="text"
                inputMode="numeric"
                required
                minLength={5}
                maxLength={20}
                value={ffUid}
                onChange={(e) => setFfUid(e.target.value.replace(/\D/g, '').slice(0, 20))}
                placeholder="184920331"
                className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-sm font-mono text-zinc-100"
              />
            </label>
          </div>

          <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={syncSameName}
              onChange={(e) => {
                setSyncSameName(e.target.checked);
                if (e.target.checked) setDisplayName(ign);
              }}
              className="accent-orange-500 w-4 h-4"
            />
            Keep Account Display Name same as my FF Name (Recommended)
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {!syncSameName && (
              <label className="block space-y-1">
                <span className="text-xs text-zinc-400">Account Display Name</span>
                <input
                  type="text"
                  value={displayName}
                  maxLength={80}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-sm text-zinc-100"
                />
              </label>
            )}
            <label className="block space-y-1">
              <span className="text-xs text-zinc-400">Phone Number (optional)</span>
              <input
                type="tel"
                value={phone}
                maxLength={24}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 ..."
                className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-sm text-zinc-100"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-zinc-400">Preferred Payout Method</span>
              <select
                value={payoutMethod}
                onChange={(e) => setPayoutMethod(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-sm text-zinc-100"
              >
                <option value="Demo Payout">Demo Payout</option>
                <option value="UPI">UPI</option>
                <option value="Bank Transfer">Bank Transfer</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-zinc-400">Payout Handle (UPI ID)</span>
              <input
                type="text"
                value={payoutHandle}
                maxLength={120}
                onChange={(e) => setPayoutHandle(e.target.value)}
                placeholder="yourname@okaxis"
                className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-sm text-zinc-100"
              />
            </label>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={busy}
              className="h-10 px-5 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-semibold text-xs inline-flex items-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {busy ? 'Saving...' : 'Save Changes'}
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="h-10 px-4 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-zinc-300 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {isAdmin && (
        <button
          type="button"
          onClick={() => onOpenSubView('admin')}
          className="w-full bg-[#111115] border border-orange-500/50 hover:bg-orange-500/10 rounded-2xl p-4 flex items-center justify-between transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3 text-left">
            <Shield className="w-5 h-5 text-orange-400" />
            <div>
              <p className="text-sm font-semibold text-zinc-100">{t('open_admin')}</p>
              <p className="text-xs text-zinc-400">
                Manage tournaments, rooms, payments, players, results, AI analytics &amp; Five Checks Security Center.
              </p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-orange-400" />
        </button>
      )}

      <form
        onSubmit={handleRedeemPromo}
        className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-[#111115] px-3 py-2.5"
      >
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-200 shrink-0">
          <Tag className="w-3.5 h-3.5 text-[#A3FF12]" />
          Promo Code
        </span>
        <input
          type="text"
          value={promoCode}
          maxLength={24}
          onChange={(e) => setPromoCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))}
          placeholder="Enter code"
          className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-xs font-mono uppercase text-zinc-100"
        />
        <button
          type="submit"
          disabled={promoBusy || !promoCode.trim()}
          className="h-8 px-3.5 rounded-lg bg-[#A3FF12] hover:bg-[#b5ff3b] text-zinc-950 font-bold text-xs disabled:opacity-40 cursor-pointer shrink-0"
        >
          {promoBusy ? '...' : 'Apply'}
        </button>
      </form>

      <ThemeSelector />

      <div className="bg-[#111115] border border-orange-500/30 rounded-2xl p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <img src="/pwa-192x192.png" alt="App Icon" className="w-11 h-11 rounded-xl border border-zinc-700 shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-zinc-100 truncate">{t('install_app_title')}</p>
            <p className="text-xs text-zinc-400 truncate">{t('install_app_sub')}</p>
          </div>
        </div>
        <PWAInstallButton />
      </div>

      <div className="bg-[#111115] border border-zinc-800 rounded-2xl divide-y divide-zinc-800">
        <button
          type="button"
          onClick={() => void openQuizHistory()}
          className="w-full h-16 px-4 flex items-center justify-between text-left hover:bg-zinc-900/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <History className="w-4 h-4 text-[#A3FF12] shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-medium text-zinc-100 truncate">Quiz History</p>
              <p className="text-xs text-zinc-500 truncate">Your past quizzes, scores &amp; prizes</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0" />
        </button>

        {[
          { view: 'leaderboard' as const, label: 'Results', sub: 'Match winners & rankings', icon: Trophy },
          {
            view: 'referrals' as const,
            label: `${t('menu_referrals')} · Up to ₹${referralMaxBonus}`,
            sub: `Earn up to ₹${referralMaxBonus} · Code: ${profile.referralCode}`,
            icon: Gift,
          },
          {
            view: 'notifications' as const,
            label: t('menu_notifications'),
            sub: unreadNotifications > 0 ? `${unreadNotifications} unread` : 'All caught up',
            icon: Bell,
          },
        ].map(({ view, label, sub, icon: Icon }) => (
          <button
            key={view}
            type="button"
            onClick={() => onOpenSubView(view)}
            className="w-full h-16 px-4 flex items-center justify-between text-left hover:bg-zinc-900/50 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <Icon className="w-4 h-4 text-orange-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-zinc-100 truncate">{label}</p>
                <p className="text-xs text-zinc-500 truncate">{sub}</p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0" />
          </button>
        ))}

        <a
          href={DEFAULT_TELEGRAM_GROUP_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full h-16 px-4 flex items-center justify-between text-left hover:bg-sky-500/10 transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <Send className="w-4 h-4 text-sky-400 shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-medium text-zinc-100 truncate">{t('menu_telegram')}</p>
              <p className="text-xs text-sky-400/90 truncate">{t('menu_telegram_sub')}</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-sky-400/70 shrink-0" />
        </a>

        {[
          { view: 'support' as const, label: t('menu_support'), sub: 'FAQ & ticket history', icon: HelpCircle },
          { view: 'legal' as const, label: t('menu_legal'), sub: 'Terms, Privacy, Refund & Fair Play', icon: FileText },
        ].map(({ view, label, sub, icon: Icon }) => (
          <button
            key={view}
            type="button"
            onClick={() => onOpenSubView(view)}
            className="w-full h-16 px-4 flex items-center justify-between text-left hover:bg-zinc-900/50 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <Icon className="w-4 h-4 text-orange-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-zinc-100 truncate">{label}</p>
                <p className="text-xs text-zinc-500 truncate">{sub}</p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0" />
          </button>
        ))}
      </div>

      {/* Danger Zone: Delete Account */}
      {!isAdmin && (
        <div className="bg-[#111115] border border-red-500/30 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <p className="text-sm font-semibold text-red-400 flex items-center gap-2">
              <Trash2 className="w-4 h-4 shrink-0" />
              {t('delete_account')}
            </p>
            <p className="text-xs text-zinc-400">
              {t('delete_account_desc')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setDeleteError('');
              setDeletePassword('');
              setDeleteConfirmChecked(false);
              setDeleteOpen(true);
            }}
            className="h-10 px-4 rounded-xl bg-red-500/15 border border-red-500/40 hover:bg-red-500/25 text-xs font-bold text-red-300 inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {t('delete_account')}
          </button>
        </div>
      )}

      {/* Delete Account Confirmation Modal */}
      {deleteOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-account-title"
        >
          <form
            onSubmit={handleDeleteAccount}
            className="w-full max-w-md bg-[#111115] border border-red-500/45 rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h2 id="delete-account-title" className="text-xl font-display font-bold text-red-400 flex items-center gap-2">
                  <Trash2 className="w-5 h-5" />
                  Delete Account Forever?
                </h2>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Apnar <strong>{profile.ign}</strong> account, FF ID, wallet balance ebong profile sob permanently delete hoye jabe. Admin Panel thekeo sore jabe. Eta ar firano jabe na.
                </p>
              </div>
              <button
                type="button"
                disabled={deleteBusy}
                onClick={() => setDeleteOpen(false)}
                aria-label="Close delete account modal"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {hasPasswordProvider && needsFreshLogin && (
              <label className="block space-y-1">
                <span className="text-xs text-zinc-300 font-medium">Enter your password to confirm *</span>
                <input
                  type="password"
                  required
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  placeholder="Your account password"
                  className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-red-500 focus:outline-none text-sm text-zinc-100"
                />
              </label>
            )}

            {hasGoogleProvider && needsFreshLogin && (
              <div className="rounded-xl bg-zinc-900 border border-zinc-800 px-3.5 py-2.5 text-[11px] text-zinc-300">
                Tap confirm below — Google will ask you to verify your account once before permanent deletion.
              </div>
            )}

            <label className="flex items-start gap-2.5 text-xs text-zinc-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={deleteConfirmChecked}
                onChange={(e) => setDeleteConfirmChecked(e.target.checked)}
                className="accent-red-500 w-4 h-4 mt-0.5 shrink-0"
              />
              <span>I understand my account and wallet balance will be permanently deleted and removed from FF ADDA.</span>
            </label>

            {deleteError && (
              <div className="rounded-xl bg-red-500/10 border border-red-500/35 px-3 py-2 text-xs text-red-300">
                {deleteError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={deleteBusy}
                onClick={() => setDeleteOpen(false)}
                className="h-10 px-4 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-medium text-zinc-300 hover:bg-zinc-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={deleteBusy || !deleteConfirmChecked}
                className="h-10 px-4 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {deleteBusy ? 'Deleting...' : 'Delete Forever'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Avatar Picker Modal */}
      {avatarModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="avatar-picker-title"
          onClick={() => {
            if (!avatarSaving && !avatarUploading) setAvatarModalOpen(false);
          }}
        >
          <div
            className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-[#111115] border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="avatar-picker-title" className="text-xl font-display font-bold text-zinc-100 flex items-center gap-2">
                  <Camera className="w-5 h-5 text-[#A3FF12]" />
                  Choose Your Avatar
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Pick a gaming avatar or upload your own photo from gallery.
                </p>
              </div>
              <button
                type="button"
                disabled={avatarSaving || avatarUploading}
                onClick={() => setAvatarModalOpen(false)}
                aria-label="Close avatar picker"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 cursor-pointer shrink-0 disabled:opacity-40"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Live Preview */}
            <div className="flex items-center gap-4 p-3.5 rounded-2xl bg-[#09090B] border border-zinc-800">
              <div className="relative shrink-0">
                <SafeImage
                  src={selectedAvatar || profile.avatarUrl || ASSETS.defaultAvatar}
                  alt="Selected Avatar Preview"
                  className="w-20 h-20 rounded-2xl object-cover border-2 border-[#A3FF12]"
                />
                {selectedAvatar.startsWith('data:image/') && (
                  <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-orange-500 text-zinc-950 text-[9px] font-bold uppercase tracking-wide whitespace-nowrap">
                    Custom
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <p className="text-sm font-semibold text-zinc-100 truncate">{profile.ign}</p>
                <label className={`inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-xl bg-zinc-900 border border-zinc-700 hover:border-orange-500/60 hover:bg-zinc-800 text-xs font-semibold text-zinc-100 transition-colors cursor-pointer ${avatarUploading || avatarSaving ? 'opacity-50 pointer-events-none' : ''}`}>
                  <Upload className="w-3.5 h-3.5 text-orange-400" />
                  {avatarUploading ? 'Processing...' : 'Upload Photo'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleAvatarFileSelect}
                    disabled={avatarUploading || avatarSaving}
                    className="sr-only"
                  />
                </label>
                <p className="text-[10px] text-zinc-500">JPG, PNG or WebP · Auto-cropped square</p>
              </div>
            </div>

            {/* Preset Gaming Avatars */}
            <div className="space-y-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Esports Avatars ({AVATAR_PRESETS.length})
              </p>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                {AVATAR_PRESETS.map((preset) => {
                  const active = (selectedAvatar || profile.avatarUrl || ASSETS.defaultAvatar) === preset.url;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={avatarSaving || avatarUploading}
                      onClick={() => setSelectedAvatar(preset.url)}
                      className={`group relative rounded-xl p-1.5 border text-center transition-all cursor-pointer disabled:opacity-50 ${
                        active
                          ? 'border-[#A3FF12] bg-[#A3FF12]/10 ring-1 ring-[#A3FF12]'
                          : 'border-zinc-800 bg-[#09090B] hover:border-zinc-600'
                      }`}
                    >
                      <div className="relative aspect-square w-full overflow-hidden rounded-lg">
                        <SafeImage
                          src={preset.url}
                          alt={preset.label}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                        {active && (
                          <span className="absolute top-1 right-1 w-5 h-5 rounded-full bg-[#A3FF12] text-zinc-950 flex items-center justify-center shadow">
                            <Check className="w-3 h-3 stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <span className={`block mt-1.5 text-[10px] font-semibold truncate ${active ? 'text-[#A3FF12]' : 'text-zinc-300'}`}>
                        {preset.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-zinc-800">
              <button
                type="button"
                disabled={avatarSaving || avatarUploading}
                onClick={() => setAvatarModalOpen(false)}
                className="h-10 px-4 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-medium text-zinc-300 hover:bg-zinc-800 cursor-pointer disabled:opacity-40"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={avatarSaving || avatarUploading}
                onClick={() => void handleSaveAvatar()}
                className="h-10 px-5 rounded-xl bg-[#A3FF12] hover:bg-[#b5ff3b] disabled:opacity-50 text-zinc-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Save className="w-3.5 h-3.5" />
                {avatarSaving ? 'Saving...' : 'Save Avatar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quiz History Modal */}
      {quizHistoryOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="quiz-history-title"
          onClick={() => setQuizHistoryOpen(false)}
        >
          <div
            className="w-full max-w-lg max-h-[85vh] overflow-y-auto bg-[#111115] border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="quiz-history-title" className="text-xl font-display font-bold text-zinc-100 flex items-center gap-2">
                  <History className="w-5 h-5 text-[#A3FF12]" />
                  Quiz History
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  All your Free &amp; Paid FF Hard Quiz attempts, scores and prizes.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQuizHistoryOpen(false)}
                aria-label="Close quiz history"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {quizHistoryLoading ? (
              <div className="py-10 text-center text-xs text-zinc-400">
                Loading your quiz history...
              </div>
            ) : quizHistory.length === 0 ? (
              <div className="rounded-2xl bg-[#09090B] border border-zinc-800 p-8 text-center space-y-3">
                <Brain className="w-9 h-9 text-zinc-600 mx-auto" />
                <p className="text-sm font-semibold text-zinc-200">No quizzes played yet</p>
                <p className="text-xs text-zinc-500">
                  Join a Free or Paid FF Hard Quiz Tournament to see your results here!
                </p>
                {quizEnabled && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuizHistoryOpen(false);
                      onOpenSubView('quiz');
                    }}
                    className="h-9 px-4 rounded-xl bg-[#A3FF12] hover:bg-[#b5ff3b] text-zinc-950 font-bold text-xs cursor-pointer"
                  >
                    Play Quiz Now
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                {quizHistory.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl bg-[#09090B] border border-zinc-800 p-3.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-zinc-100 truncate">{item.quizTitle}</p>
                        <p className="text-[10px] text-zinc-500 flex items-center gap-1 mt-0.5">
                          <Clock className="w-3 h-3" />
                          {formatDateTime(item.completedAt || item.createdAt)}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase shrink-0 ${
                          item.entryFeePaid > 0
                            ? 'bg-orange-500/15 border border-orange-500/35 text-orange-300'
                            : 'bg-[#A3FF12]/10 border border-[#A3FF12]/30 text-[#A3FF12]'
                        }`}
                      >
                        {item.entryFeePaid > 0 ? `Entry ₹${item.entryFeePaid}` : 'FREE'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-800/80 text-xs">
                      <div className="flex flex-wrap items-center gap-3 text-zinc-300 tabular-nums">
                        <span>
                          Score: <strong className="text-[#A3FF12] font-mono">{item.score} pts</strong>
                        </span>
                        <span>
                          Right: <strong>{item.correctCount}/{item.totalQuestions}</strong>
                        </span>
                        <span>
                          Time: <strong className="text-orange-400 font-mono">{formatQuizTimeSec(item.totalTimeMs)}</strong>
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {item.prizePaid && item.prizeAmount > 0 ? (
                          <span className="px-2 py-0.5 rounded bg-[#A3FF12]/15 text-[#A3FF12] text-[10px] font-bold">
                            Won +₹{item.prizeAmount}
                          </span>
                        ) : item.refunded ? (
                          <span className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 text-[10px] font-bold">
                            Refunded ₹{item.entryFeePaid}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-zinc-800 text-zinc-400 text-[10px] font-semibold capitalize">
                            {item.status}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-800">
              {quizEnabled && quizHistory.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setQuizHistoryOpen(false);
                    onOpenSubView('quiz');
                  }}
                  className="h-9 px-4 rounded-xl bg-[#A3FF12] hover:bg-[#b5ff3b] text-zinc-950 font-bold text-xs cursor-pointer"
                >
                  Open Quiz Arena
                </button>
              )}
              <button
                type="button"
                onClick={() => setQuizHistoryOpen(false)}
                className="h-9 px-4 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-medium text-zinc-300 hover:bg-zinc-800 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
