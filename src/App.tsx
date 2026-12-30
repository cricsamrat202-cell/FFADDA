import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, sendEmailVerification, signOut, type User } from 'firebase/auth';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { Home, Swords, Crosshair, Wallet as WalletIcon, User as UserIcon, Bell, ShieldCheck, Gift, Mail, Brain } from 'lucide-react';
import { auth, db } from './firebase';
import {
  ASSETS,
  DEFAULT_DEPOSIT_NOTE,
  DEFAULT_REFERRAL_REWARD,
  DEFAULT_UPI_ID,
  DEFAULT_UPI_PAYEE,
  DEFAULT_UPI_QR_URL,
  DEFAULT_WHATSAPP_MESSAGE,
  DEFAULT_WHATSAPP_NUMBER,
  SIGNUP_BONUS_AMOUNT,
} from './lib/constants';
import { showPhoneNotification } from './lib/phoneNotifications';
import {
  ensureUserDocuments,
  getEffectiveSignupBonus,
  invalidatePublicCache,
  isUserAdminEmail,
  loadBanners,
  loadPlatformConfig,
  loadPlayerData,
  loadPublicLeaderboard,
  loadTournaments,
} from './lib/firestoreService';
import type {
  AppNotification,
  BannerSlideItem,
  LeaderboardEntry,
  PlatformConfig,
  PlayerTab,
  PrivateUser,
  PublicProfile,
  ReferralRecord,
  SubView,
  SupportRequest,
  Tournament,
  TournamentRegistration,
  TransactionRecord,
  Wallet,
  WithdrawalRequest,
} from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthModal } from './components/AuthModal';
import { ToastStack, type ToastMessage } from './components/Toast';
import { WhatsAppWidget } from './components/WhatsAppWidget';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { HomeView } from './components/player/HomeView';
import { LandingView } from './components/LandingView';
import { TournamentDetailModal } from './components/player/TournamentDetailModal';
import { LanguageProvider, LanguageSelector, useLanguage } from './lib/i18n';
import { ThemeSelector } from './lib/theme';
import { isChunkLoadError, markAppHealthy, triggerChunkRecoveryReload } from './lib/recovery';

function lazyWithRetry<T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>
) {
  return lazy(async () => {
    try {
      return await factory();
    } catch (err) {
      await new Promise((r) => setTimeout(r, 450));
      try {
        return await factory();
      } catch (firstRetryErr) {
        await new Promise((r) => setTimeout(r, 900));
        try {
          return await factory();
        } catch (retryErr) {
          const msg = retryErr instanceof Error ? retryErr.message : String(firstRetryErr ?? err ?? '');
          if (isChunkLoadError(msg)) {
            if (triggerChunkRecoveryReload()) {
              return new Promise<{ default: T }>(() => {});
            }
          }
          throw retryErr;
        }
      }
    }
  });
}

const TournamentsView = lazyWithRetry(() =>
  import('./components/player/TournamentsView').then((m) => ({ default: m.TournamentsView }))
);
const MyMatchesView = lazyWithRetry(() =>
  import('./components/player/MyMatchesView').then((m) => ({ default: m.MyMatchesView }))
);
const WalletView = lazyWithRetry(() =>
  import('./components/player/WalletView').then((m) => ({ default: m.WalletView }))
);
const ProfileView = lazyWithRetry(() =>
  import('./components/player/ProfileView').then((m) => ({ default: m.ProfileView }))
);
const LeaderboardView = lazyWithRetry(() =>
  import('./components/player/LeaderboardView').then((m) => ({ default: m.LeaderboardView }))
);
const ReferralsView = lazyWithRetry(() =>
  import('./components/player/ReferralsView').then((m) => ({ default: m.ReferralsView }))
);
const NotificationsView = lazyWithRetry(() =>
  import('./components/player/NotificationsView').then((m) => ({ default: m.NotificationsView }))
);
const SupportView = lazyWithRetry(() =>
  import('./components/player/SupportView').then((m) => ({ default: m.SupportView }))
);
const AiAssistantView = lazyWithRetry(() =>
  import('./components/player/AiAssistantView').then((m) => ({ default: m.AiAssistantView }))
);
const LegalComplianceView = lazyWithRetry(() =>
  import('./components/player/LegalComplianceView').then((m) => ({ default: m.LegalComplianceView }))
);
const AdminDashboard = lazyWithRetry(() =>
  import('./components/admin/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);
const AdminPasswordGate = lazyWithRetry(() =>
  import('./components/admin/AdminPasswordGate').then((m) => ({ default: m.AdminPasswordGate }))
);
const KillsAppView = lazyWithRetry(() =>
  import('./components/admin/KillsAppView').then((m) => ({ default: m.KillsAppView }))
);
const QuizView = lazyWithRetry(() =>
  import('./components/player/QuizView').then((m) => ({ default: m.QuizView }))
);

const ViewFallback = () => (
  <div className="min-h-[240px] flex items-center justify-center text-xs text-zinc-400">
    Loading...
  </div>
);

const INITIAL_CONFIG: PlatformConfig = {
  whatsappNumber: DEFAULT_WHATSAPP_NUMBER,
  whatsappDefaultMessage: DEFAULT_WHATSAPP_MESSAGE,
  referralRewardAmount: DEFAULT_REFERRAL_REWARD,
  referralEnabled: true,
  referralMinDeposit: 20,
  referralMaxBonus: 500,
  signupBonusEnabled: true,
  signupBonusAmount: SIGNUP_BONUS_AMOUNT,
  paidTournamentsEnabled: true,
  cashPrizesEnabled: true,
  upiId: DEFAULT_UPI_ID,
  upiPayeeName: DEFAULT_UPI_PAYEE,
  customQrUrl: DEFAULT_UPI_QR_URL,
  minDeposit: 10,
  maxDeposit: 50000,
  minWithdrawal: 50,
  livePaymentsEnabled: true,
  depositNote: DEFAULT_DEPOSIT_NOTE,
  tickerEnabled: true,
  quizEnabled: true,
  complianceChecks: {
    indianStateLawsVerified: true,
    age18PolicyAccepted: true,
    paymentGatewayApproved: true,
    garenaRulesVerified: true,
    legalDocsPublished: true,
  },
};

function isAdminUrl(): boolean {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname.replace(/\/+$/, '');
  const params = new URLSearchParams(window.location.search);
  return (
    path === '/admin' ||
    path.endsWith('/admin') ||
    params.get('view') === 'admin' ||
    params.get('admin') === '1' ||
    window.location.hash === '#admin'
  );
}

function isKillsUrl(): boolean {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname.replace(/\/+$/, '');
  const params = new URLSearchParams(window.location.search);
  return (
    path === '/kills' ||
    path.endsWith('/kills') ||
    params.get('view') === 'kills' ||
    window.location.hash === '#kills'
  );
}

function isLandingUrl(): boolean {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname.replace(/\/+$/, '');
  const params = new URLSearchParams(window.location.search);
  return (
    path === '/welcome' ||
    path === '/landing' ||
    params.get('view') === 'welcome' ||
    params.get('view') === 'landing'
  );
}

function getInitialShortcutTab(): PlayerTab {
  if (typeof window === 'undefined') return 'home';
  const tab = new URLSearchParams(window.location.search).get('tab');
  if (tab === 'tournaments' || tab === 'matches' || tab === 'wallet' || tab === 'profile') {
    return tab;
  }
  return 'home';
}

function hasShortcutDeepLink(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return Boolean(params.get('tab') || params.get('view') === 'quiz');
}

function AppContent() {
  const { t } = useLanguage();
  const [authReady, setAuthReady] = useState(false);
  const [fbUser, setFbUser] = useState<User | null>(null);
  const [emailVerifiedOverride, setEmailVerifiedOverride] = useState(false);
  const [accountLoading, setAccountLoading] = useState(false);
  const [accountError, setAccountError] = useState('');
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [privateUser, setPrivateUser] = useState<PrivateUser | null>(null);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const [activeTab, setActiveTab] = useState<PlayerTab>(() => getInitialShortcutTab());
  const [subView, setSubView] = useState<SubView>(() => {
    if (isAdminUrl()) return 'admin';
    if (isKillsUrl()) return 'kills';
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('view') === 'quiz') {
      return 'quiz';
    }
    return null;
  });
  const [showLanding, setShowLanding] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    if (isAdminUrl() || isKillsUrl()) return false;
    if (isLandingUrl()) return true;
    if (hasShortcutDeepLink()) return false;
    try {
      return window.sessionStorage.getItem('ffadda_entered_arena') !== '1';
    } catch {
      return true;
    }
  });
  const [adminCheckDone, setAdminCheckDone] = useState(false);
  const [adminUnlockedUid, setAdminUnlockedUid] = useState<string | null>(null);
  const [selectedTournament, setSelectedTournament] = useState<Tournament | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [authInitialMode, setAuthInitialMode] = useState<'signin' | 'signup'>('signin');
  const openAuth = useCallback((mode: 'signin' | 'signup' = 'signin') => {
    setAuthInitialMode(mode);
    setAuthOpen(true);
  }, []);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [banners, setBanners] = useState<BannerSlideItem[]>([]);
  const [config, setConfig] = useState<PlatformConfig>(INITIAL_CONFIG);

  const [registrations, setRegistrations] = useState<TournamentRegistration[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [referrals, setReferrals] = useState<ReferralRecord[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [tickets, setTickets] = useState<SupportRequest[]>([]);

  const notify = useCallback((text: string, tone: 'success' | 'error' | 'info' = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, text, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const refreshPublic = useCallback(async (force = false) => {
    try {
      if (force) invalidatePublicCache();
      const [tList, lbList, cfg, bList] = await Promise.all([
        loadTournaments(force),
        loadPublicLeaderboard(force),
        loadPlatformConfig(force),
        loadBanners(force),
      ]);
      setTournaments(tList);
      setLeaderboard(lbList);
      setConfig(cfg);
      setBanners(bList);
    } catch {
      // Keep UI responsive while offline or initializing
    }
  }, []);

  const refreshPlayer = useCallback(async (user: User | null) => {
    if (!user) {
      setAccountLoading(false);
      setAccountError('');
      setProfile(null);
      setPrivateUser(null);
      setWallet(null);
      setIsAdmin(false);
      setRegistrations([]);
      setTransactions([]);
      setWithdrawals([]);
      setReferrals([]);
      setNotifications([]);
      setTickets([]);
      return;
    }
    const verifiedOwner = isUserAdminEmail(user.email, user.emailVerified);
    if (verifiedOwner) {
      setIsAdmin(true);
      setAdminCheckDone(true);
    }
    setAccountLoading(true);
    setAccountError('');
    try {
      const fetchAccount = async () => {
        const ensured = await ensureUserDocuments({
          uid: user.uid,
          email: user.email,
          emailVerified: user.emailVerified,
          displayName: user.displayName,
          phoneNumber: user.phoneNumber,
        });
        const pData = await loadPlayerData(user.uid);
        return { ensured, pData };
      };

      let result;
      try {
        result = await fetchAccount();
      } catch (firstErr) {
        const firstRaw = firstErr instanceof Error ? firstErr.message : '';
        if (/permission-denied|unauthenticated|auth\/|token|unavailable|network|offline/i.test(firstRaw)) {
          try {
            await user.getIdToken(true);
          } catch {
            // continue to retry or fail cleanly
          }
          result = await fetchAccount();
        } else {
          throw firstErr;
        }
      }

      const { ensured, pData } = result;
      if (auth.currentUser?.uid !== user.uid) return;
      setProfile(ensured.publicProfile);
      setPrivateUser(ensured.privateUser);
      setWallet(ensured.wallet);
      setIsAdmin(ensured.isAdmin || verifiedOwner);
      setAdminCheckDone(true);
      setAccountError('');
      if (ensured.signupBonusAwarded && (ensured.signupBonusAmount ?? 0) > 0) {
        notify(
          `Welcome! ₹${ensured.signupBonusAmount} automatic signup bonus added directly to your Deposit wallet!`,
          'success'
        );
      }

      setRegistrations(pData.registrations);
      setTransactions(pData.transactions);
      setWithdrawals(pData.withdrawals);
      setReferrals(pData.referrals);
      setNotifications(pData.notifications);
      setTickets(pData.tickets);
    } catch (err) {
      if (auth.currentUser?.uid !== user.uid) return;
      if (verifiedOwner) {
        setIsAdmin(true);
      }
      setAdminCheckDone(true);
      const raw = err instanceof Error ? err.message : '';
      let parsedMsg = 'Could not sync account data. Check internet and tap Retry Sync.';
      if (raw.includes('permission-denied')) {
        parsedMsg = 'Account sync blocked by security rules. Please Sign Out and Sign In again.';
      } else if (/offline|unavailable|network|fetch/i.test(raw)) {
        parsedMsg = 'Network connection unstable. Check internet and tap Retry Sync.';
      }
      setAccountError(parsedMsg);
      notify(parsedMsg, 'error');
    } finally {
      if (!auth.currentUser || auth.currentUser.uid === user.uid) {
        setAccountLoading(false);
      }
    }
  }, [notify]);

  const refreshAll = useCallback(async () => {
    await Promise.all([refreshPublic(), refreshPlayer(auth.currentUser)]);
  }, [refreshPublic, refreshPlayer]);

  useEffect(() => {
    markAppHealthy();
    void refreshPublic();
    fetch('/api/health')
      .then((r) => r.json())
      .then((d: { aiConfigured?: boolean }) => setAiConfigured(Boolean(d.aiConfigured)))
      .catch(() => setAiConfigured(false));

    const timer = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        setNowMs(Date.now());
      }
    }, 15_000);
    return () => clearInterval(timer);
  }, [refreshPublic]);

  // Recover gracefully when waking from long background idle (e.g. 6-7+ hours),
  // bfcache restore, or returning from offline.
  useEffect(() => {
    let lastActiveAt = Date.now();
    let recovering = false;

    const handleWakeUp = async (force = false) => {
      if (recovering) return;
      if (!force && document.visibilityState !== 'visible') return;
      const idleMs = Date.now() - lastActiveAt;
      if (!force && idleMs < 5 * 60_000) return;

      recovering = true;
      lastActiveAt = Date.now();
      markAppHealthy();
      setNowMs(Date.now());
      try {
        if (auth.currentUser) {
          await auth.currentUser.getIdToken(true).catch(() => {});
        }
        await refreshPublic(true);
        if (auth.currentUser) {
          await refreshPlayer(auth.currentUser);
        }
      } finally {
        recovering = false;
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        lastActiveAt = Date.now();
      } else {
        void handleWakeUp(false);
      }
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        void handleWakeUp(true);
      }
    };
    const onOnline = () => {
      void handleWakeUp(true);
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pageshow', onPageShow);
    window.addEventListener('online', onOnline);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pageshow', onPageShow);
      window.removeEventListener('online', onOnline);
    };
  }, [refreshPublic, refreshPlayer]);

  useEffect(() => {
    const canonicalHref = window.location.origin + window.location.pathname;
    let link = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement('link');
      link.rel = 'canonical';
      document.head.appendChild(link);
    }
    link.href = canonicalHref;
    let ogUrl = document.querySelector('meta[property="og:url"]') as HTMLMetaElement | null;
    if (!ogUrl) {
      ogUrl = document.createElement('meta');
      ogUrl.setAttribute('property', 'og:url');
      document.head.appendChild(ogUrl);
    }
    ogUrl.content = canonicalHref;
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFbUser(user);
      setEmailVerifiedOverride(Boolean(user?.emailVerified));
      setAuthReady(true);
      if (user && !isLandingUrl()) {
        setShowLanding(false);
        try {
          window.sessionStorage.setItem('ffadda_entered_arena', '1');
        } catch {
          // ignore storage errors
        }
      }
      if (!user) setAdminCheckDone(true);
      else setAdminCheckDone(false);
      void refreshPlayer(user);
    });
    return unsub;
  }, [refreshPlayer]);

  useEffect(() => {
    const onPopState = () => {
      if (isAdminUrl()) {
        setSubView('admin');
        setShowLanding(false);
      } else if (isKillsUrl()) {
        setSubView('kills');
        setShowLanding(false);
      } else if (isLandingUrl()) {
        setSubView(null);
        setShowLanding(true);
      } else {
        setSubView(null);
        setShowLanding(false);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Real-time listener for incoming notifications -> fires phone OS banner + toast when new alert arrives!
  useEffect(() => {
    if (!fbUser?.uid) return;
    const seenIds = new Set<string>();
    let initialLoadDone = false;

    const q = query(
      collection(db, 'notifications'),
      where('userId', '==', fbUser.uid),
      limit(25)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<AppNotification, 'id'>),
        }));
        setNotifications(list);

        if (!initialLoadDone) {
          list.forEach((n) => seenIds.add(n.id));
          initialLoadDone = true;
          return;
        }

        for (const n of list) {
          if (!seenIds.has(n.id)) {
            seenIds.add(n.id);
            if (!n.read) {
              notify(`${n.title}: ${n.message}`, 'info');
              void showPhoneNotification(n.title, n.message, n.id);
            }
          }
        }
      },
      () => {
        // Keep app usable if offline
      }
    );
    return unsub;
  }, [fbUser?.uid, notify]);

  const registeredIds = useMemo(
    () => new Set(registrations.filter((r) => r.status === 'Confirmed').map((r) => r.tournamentId)),
    [registrations]
  );

  const unreadNotifications = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const effectiveSignupBonus = useMemo(() => getEffectiveSignupBonus(config), [config]);

  const myResults = useMemo(
    () => (profile ? leaderboard.filter((l) => l.userId === profile.uid || l.freeFireUid === profile.freeFireUid) : []),
    [leaderboard, profile]
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const isAdm = subView === 'admin';
    const isKills = subView === 'kills';
    let manifestLink = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    if (!manifestLink) {
      manifestLink = document.createElement('link');
      manifestLink.rel = 'manifest';
      document.head.appendChild(manifestLink);
    }
    const targetManifest = isAdm
      ? '/manifest-admin.webmanifest'
      : isKills
        ? '/manifest-kills.webmanifest'
        : '/manifest.webmanifest';
    if (manifestLink.getAttribute('href') !== targetManifest) {
      manifestLink.setAttribute('href', targetManifest);
    }
    document.title = isAdm
      ? 'FF ADDA Admin – Owner Control Panel'
      : isKills
        ? 'FF ADDA Kills – Team & Prize Calculator'
        : 'FF ADDA – Free Fire Custom Tournaments & Quiz Arena';
    const appleTitle = document.querySelector<HTMLMetaElement>('meta[name="apple-mobile-web-app-title"]');
    if (appleTitle) {
      appleTitle.setAttribute('content', isAdm ? 'FF Admin' : isKills ? 'FF Kills' : 'FF ADDA');
    }
  }, [subView]);

  const exitAdminRoute = () => {
    setAdminUnlockedUid(null);
    setSubView(null);
    if (typeof window !== 'undefined' && isAdminUrl()) {
      window.history.pushState({}, '', '/');
    }
  };

  const exitKillsRoute = () => {
    setSubView(null);
    if (typeof window !== 'undefined' && isKillsUrl()) {
      window.history.pushState({}, '', '/');
    }
  };

  // Dedicated standalone /kills app route
  if (subView === 'kills') {
    return (
      <ErrorBoundary resetKey="kills_app">
        <ToastStack items={toasts} onDismiss={(id) => setToasts((p) => p.filter((x) => x.id !== id))} />
        <AuthModal
          open={authOpen}
          onClose={() => setAuthOpen(false)}
          onNotify={notify}
          signupBonusAmount={effectiveSignupBonus}
          initialMode="signin"
          onAuthSuccess={() => {
            if (auth.currentUser) void refreshPlayer(auth.currentUser);
          }}
        />
        <Suspense
          fallback={
            <div className="min-h-screen bg-[#09090B] flex items-center justify-center text-xs text-zinc-400">
              Loading Kills App...
            </div>
          }
        >
          <KillsAppView
            tournaments={tournaments}
            leaderboards={leaderboard}
            isAdmin={isAdmin}
            signedIn={Boolean(fbUser)}
            authReady={authReady && (!fbUser || adminCheckDone)}
            userEmail={fbUser?.email || undefined}
            onRequireAuth={() => openAuth('signin')}
            onExit={exitKillsRoute}
            onRefresh={() => refreshPublic(true)}
            onNotify={notify}
          />
        </Suspense>
      </ErrorBoundary>
    );
  }

  // Dedicated permanent /admin route
  if (subView === 'admin') {
    if (!authReady || (fbUser && !adminCheckDone)) {
      return (
        <div className="min-h-screen bg-[#09090B] text-zinc-100 flex items-center justify-center p-6">
          <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-8 text-center space-y-2 max-w-sm w-full">
            <ShieldCheck className="w-8 h-8 text-orange-400 mx-auto animate-pulse" />
            <h1 className="text-xl font-display font-bold">FF ADDA Admin</h1>
            <p className="text-xs text-zinc-400">Verifying owner access...</p>
          </div>
        </div>
      );
    }
    if (!fbUser) {
      return (
        <div className="min-h-screen bg-[#09090B] text-zinc-100 flex items-center justify-center p-6">
          <ToastStack items={toasts} onDismiss={(id) => setToasts((p) => p.filter((x) => x.id !== id))} />
          <AuthModal
            open={authOpen}
            onClose={() => setAuthOpen(false)}
            onNotify={notify}
            signupBonusAmount={effectiveSignupBonus}
            initialMode="signin"
            onAuthSuccess={() => {
              if (auth.currentUser) void refreshPlayer(auth.currentUser);
            }}
          />
          <div className="bg-[#111115] border border-orange-500/40 rounded-2xl p-8 text-center space-y-4 max-w-md w-full">
            <ShieldCheck className="w-10 h-10 text-[#A3FF12] mx-auto" />
            <div className="space-y-1">
              <p className="text-xs text-orange-400 font-semibold uppercase tracking-wider">Owner Control Panel</p>
              <h1 className="text-3xl font-display font-extrabold text-zinc-100">FF ADDA Admin</h1>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Sign in with your verified owner account (<span className="font-mono text-zinc-200">cricsamrat202@gmail.com</span>) to access deposits, withdrawals, QR settings, and full website controls.
              </p>
            </div>
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                className="h-11 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-bold text-sm cursor-pointer"
              >
                Sign In as Owner
              </button>
              <button
                type="button"
                onClick={exitAdminRoute}
                className="h-10 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-zinc-600 text-xs text-zinc-300 cursor-pointer"
              >
                Back to FF ADDA
              </button>
            </div>
          </div>
        </div>
      );
    }
    if (!isAdmin) {
      return (
        <div className="min-h-screen bg-[#09090B] text-zinc-100 flex items-center justify-center p-6">
          <div className="bg-[#111115] border border-red-500/40 rounded-2xl p-8 text-center space-y-4 max-w-md w-full">
            <ShieldCheck className="w-10 h-10 text-red-400 mx-auto" />
            <div className="space-y-1">
              <h1 className="text-2xl font-display font-bold text-zinc-100">Admin Access Required</h1>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Signed in as <span className="font-mono text-zinc-200">{fbUser.email}</span>. Only the Owner or an added Co-Admin can open the FF ADDA Admin Panel.
              </p>
            </div>
            <button
              type="button"
              onClick={exitAdminRoute}
              className="h-10 px-5 rounded-xl bg-zinc-900 border border-zinc-700 hover:border-orange-500/50 text-xs font-semibold text-zinc-100 cursor-pointer"
            >
              Back to Player App
            </button>
          </div>
        </div>
      );
    }
    if (adminUnlockedUid !== fbUser.uid) {
      return (
        <ErrorBoundary resetKey={`admin_lock_${fbUser.uid}`}>
          <ToastStack items={toasts} onDismiss={(id) => setToasts((p) => p.filter((x) => x.id !== id))} />
          <Suspense fallback={<div className="min-h-screen bg-[#09090B] flex items-center justify-center text-sm text-zinc-400">Loading Security Gate...</div>}>
            <AdminPasswordGate
              adminEmail={fbUser.email || ''}
              onUnlocked={() => setAdminUnlockedUid(fbUser.uid)}
              onExit={exitAdminRoute}
              onSignOut={() => {
                setAdminUnlockedUid(null);
                void signOut(auth);
              }}
              onNotify={notify}
            />
          </Suspense>
        </ErrorBoundary>
      );
    }
    return (
      <ErrorBoundary resetKey={`admin_${fbUser.uid}`}>
        <ToastStack items={toasts} onDismiss={(id) => setToasts((p) => p.filter((x) => x.id !== id))} />
        <Suspense fallback={<div className="min-h-screen bg-[#09090B] flex items-center justify-center text-sm text-zinc-400">Loading Admin Panel...</div>}>
          <AdminDashboard
            config={config}
            aiConfigured={aiConfigured}
            onExit={exitAdminRoute}
            onLock={() => {
              setAdminUnlockedUid(null);
              notify('Admin Panel locked.', 'info');
            }}
            onPlatformRefresh={() => refreshPublic(true)}
            onNotify={notify}
          />
        </Suspense>
      </ErrorBoundary>
    );
  }

  const enterArenaFromLanding = (tab: PlayerTab = 'home', sub: SubView = null) => {
    try {
      window.sessionStorage.setItem('ffadda_entered_arena', '1');
    } catch {
      // ignore storage errors
    }
    setShowLanding(false);
    setActiveTab(tab);
    setSubView(sub);
    if (typeof window !== 'undefined' && isLandingUrl()) {
      window.history.pushState({}, '', '/');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openLandingPage = () => {
    setShowLanding(true);
    setSubView(null);
    if (typeof window !== 'undefined' && !isLandingUrl()) {
      window.history.pushState({}, '', '/welcome');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (showLanding) {
    return (
      <ErrorBoundary resetKey="landing_page">
        <ToastStack items={toasts} onDismiss={(id) => setToasts((p) => p.filter((x) => x.id !== id))} />
        <LandingView
          config={config}
          tournaments={tournaments}
          signupBonusAmount={effectiveSignupBonus}
          signedIn={Boolean(fbUser)}
          onEnterArena={enterArenaFromLanding}
          onOpenAuth={(mode) => {
            openAuth(mode);
          }}
        />
        <OfflineIndicator />
        <AuthModal
          open={authOpen}
          onClose={() => {
            setAuthOpen(false);
            if (auth.currentUser?.emailVerified) {
              setEmailVerifiedOverride(true);
            }
          }}
          onNotify={notify}
          signupBonusAmount={effectiveSignupBonus}
          initialMode={authInitialMode}
          onAuthSuccess={() => {
            enterArenaFromLanding('home', null);
            if (auth.currentUser) void refreshPlayer(auth.currentUser);
          }}
        />
      </ErrorBoundary>
    );
  }

  const goTab = (tab: PlayerTab) => {
    exitAdminRoute();
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openSubView = (view: SubView) => {
    if (view === 'admin') {
      if (!isAdmin) {
        notify('Admin access required.', 'error');
        return;
      }
      if (typeof window !== 'undefined' && !isAdminUrl()) {
        window.history.pushState({}, '', '/admin');
      }
    }
    setSubView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#09090B] text-zinc-100 flex flex-col">
      <ToastStack items={toasts} onDismiss={(id) => setToasts((p) => p.filter((x) => x.id !== id))} />

      {/* 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 h-14 bg-[#09090B]/90 backdrop-blur-md border-b border-zinc-800/80">
        <div className="max-w-7xl mx-auto h-full px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-6">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => goTab('home')}
            className="text-lg sm:text-xl font-display font-extrabold tracking-tight text-zinc-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            FF <span className="text-orange-500">ADDA</span>
          </button>

          {/* Zone 2: Desktop Navigation Links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-400">
            <button
              type="button"
              onClick={() => goTab('home')}
              className={`hover:text-zinc-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                !subView && activeTab === 'home' ? 'text-orange-400' : ''
              }`}
            >
              {t('nav_home')}
            </button>
            <button
              type="button"
              onClick={() => goTab('tournaments')}
              className={`hover:text-zinc-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                !subView && activeTab === 'tournaments' ? 'text-orange-400' : ''
              }`}
            >
              {t('nav_tournaments')}
            </button>
            {config.quizEnabled !== false && (
              <button
                type="button"
                onClick={() => openSubView('quiz')}
                className={`hover:text-[#A3FF12] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  subView === 'quiz' ? 'text-[#A3FF12]' : ''
                }`}
              >
                Quiz
              </button>
            )}
            <button
              type="button"
              onClick={() => goTab('matches')}
              className={`hover:text-zinc-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                !subView && activeTab === 'matches' ? 'text-orange-400' : ''
              }`}
            >
              {t('nav_matches')}
            </button>
            <button
              type="button"
              onClick={() => goTab('wallet')}
              className={`hover:text-zinc-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                !subView && activeTab === 'wallet' ? 'text-orange-400' : ''
              }`}
            >
              {t('nav_wallet')}
            </button>
            <button
              type="button"
              onClick={() => openSubView('leaderboard')}
              className={`hover:text-zinc-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                subView === 'leaderboard' ? 'text-orange-400' : ''
              }`}
            >
              {t('nav_leaderboard')}
            </button>
          </nav>

          {/* Zone 3: Primary Action */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <LanguageSelector compact />
            <div className="hidden sm:block">
              <ThemeSelector compact />
            </div>
            <PWAInstallButton compact />
            {isAdmin && (
              <button
                type="button"
                onClick={() => openSubView('admin')}
                className="h-9 px-2.5 sm:px-3.5 rounded-xl bg-[#A3FF12] hover:bg-[#b5ff3b] text-zinc-950 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                title={t('admin_panel')}
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">{t('admin_panel')}</span>
              </button>
            )}
            {fbUser ? (
              <button
                type="button"
                onClick={() => (unreadNotifications > 0 && subView !== 'notifications' ? openSubView('notifications') : goTab('profile'))}
                className="h-9 px-2.5 sm:px-3.5 rounded-xl bg-[#111115] border border-zinc-800 hover:border-orange-500/50 text-xs font-medium text-zinc-100 inline-flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {unreadNotifications > 0 ? (
                  <Bell className="w-3.5 h-3.5 text-[#A3FF12]" />
                ) : (
                  <img
                    src={profile?.avatarUrl || ASSETS.defaultAvatar}
                    alt=""
                    onError={(e) => {
                      const img = e.currentTarget;
                      if (!img.dataset.fallback) {
                        img.dataset.fallback = '1';
                        img.src = ASSETS.defaultAvatar;
                      }
                    }}
                    className="w-5 h-5 rounded-full object-cover border border-orange-400/60 shrink-0"
                  />
                )}
                <span className="max-w-[72px] sm:max-w-[110px] truncate">{profile?.ign || t('nav_profile')}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!authReady}
                onClick={() => openAuth(effectiveSignupBonus > 0 ? 'signup' : 'signin')}
                className="h-9 px-2.5 sm:px-4 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-bold text-[11px] sm:text-xs whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                {effectiveSignupBonus > 0 ? `${t('sign_up')} (+₹${effectiveSignupBonus})` : t('sign_in')}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Top Screen Signup Reward Strip (visible on all pages when signed out & bonus active) */}
      {!fbUser && effectiveSignupBonus > 0 && (
        <div className="bg-gradient-to-r from-[#A3FF12]/15 via-[#111115] to-orange-500/15 border-b border-[#A3FF12]/35">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Gift className="w-4 h-4 text-[#A3FF12] shrink-0" />
              <p className="text-xs sm:text-sm font-semibold text-zinc-100 leading-snug">
                {t('signup_reward_title')}{' '}
                <span className="text-[#A3FF12] font-bold">₹{effectiveSignupBonus} {t('signup_reward_free')}</span>{' '}
                <span className="text-zinc-300 font-normal">{t('signup_reward_sub')}</span>
              </p>
            </div>
            <button
              type="button"
              disabled={!authReady}
              onClick={() => openAuth('signup')}
              className="h-8 px-3.5 rounded-lg bg-[#A3FF12] hover:bg-[#b5ff3b] text-zinc-950 font-bold text-xs whitespace-nowrap cursor-pointer transition-colors"
            >
              {t('sign_up')} (+₹{effectiveSignupBonus})
            </button>
          </div>
        </div>
      )}

      {/* Email Verification Strip (only for signed-in unverified email accounts) */}
      {fbUser && fbUser.email && !fbUser.emailVerified && !emailVerifiedOverride && (
        <div className="bg-amber-500/12 border-b border-amber-500/35">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Mail className="w-4 h-4 text-amber-400 shrink-0" />
              <p className="text-xs text-amber-100 leading-snug">
                Please check your <strong className="text-amber-300">Inbox or Spam / Junk folder</strong> for the verification link ({fbUser.email}).
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  try {
                    await sendEmailVerification(fbUser, { url: window.location.origin });
                    notify('Verification email sent! Check Inbox & Spam.', 'success');
                  } catch {
                    notify('Please wait a minute before resending the email.', 'info');
                  }
                }}
                className="h-7 px-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-zinc-950 font-bold text-[11px] whitespace-nowrap cursor-pointer"
              >
                {t('resend')}
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await fbUser.reload();
                    if (auth.currentUser?.emailVerified) {
                      setEmailVerifiedOverride(true);
                      notify('Email verified successfully!', 'success');
                    } else {
                      notify('Not verified yet. Open the link in your email first.', 'info');
                    }
                  } catch {
                    notify('Could not check right now. Try again shortly.', 'error');
                  }
                }}
                className="h-7 px-3 rounded-lg bg-zinc-900 border border-amber-500/40 text-amber-200 font-semibold text-[11px] whitespace-nowrap cursor-pointer"
              >
                {t('i_verified')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 pt-5 pb-28 md:pb-14">
        <ErrorBoundary compact resetKey={`${activeTab}_${subView || ''}`}>
        <Suspense fallback={<ViewFallback />}>
          {subView === 'leaderboard' && (
            <LeaderboardView entries={leaderboard} onBack={() => setSubView(null)} />
          )}
          {subView === 'referrals' && (
            <ReferralsView
              profile={profile}
              referrals={referrals}
              rewardAmount={config.referralRewardAmount}
              referralEnabled={config.referralEnabled ?? true}
              minDeposit={config.referralMinDeposit ?? 20}
              maxBonus={config.referralMaxBonus ?? 500}
              onBack={() => setSubView(null)}
              onRequireAuth={() => setAuthOpen(true)}
              onRefresh={() => refreshPlayer(fbUser)}
              onNotify={notify}
            />
          )}
          {subView === 'notifications' && (
            <NotificationsView
              notifications={notifications}
              onBack={() => setSubView(null)}
              onRefresh={() => refreshPlayer(fbUser)}
              onNotify={notify}
            />
          )}
          {subView === 'support' && (
            <SupportView
              profile={profile}
              tickets={tickets}
              whatsappNumber={config.whatsappNumber}
              whatsappMessage={config.whatsappDefaultMessage}
              onBack={() => setSubView(null)}
              onRequireAuth={() => setAuthOpen(true)}
              onRefresh={() => refreshPlayer(fbUser)}
              onNotify={notify}
            />
          )}
          {subView === 'ai' && (
            <AiAssistantView
              tournaments={tournaments}
              aiConfigured={aiConfigured}
              onBack={() => setSubView(null)}
            />
          )}
          {subView === 'legal' && (
            <LegalComplianceView config={config} onBack={() => setSubView(null)} />
          )}
          {subView === 'quiz' && (
            <QuizView
              config={config}
              signedIn={Boolean(fbUser)}
              profile={profile}
              wallet={wallet}
              onRequireAuth={() => openAuth('signin')}
              onBack={() => setSubView(null)}
              onRefresh={() => refreshPlayer(fbUser)}
              onNotify={notify}
            />
          )}

          {!subView && activeTab === 'home' && (
            <HomeView
              config={config}
              tournaments={tournaments}
              leaderboard={leaderboard}
              banners={banners}
              registeredIds={registeredIds}
              nowMs={nowMs}
              onSelectTournament={setSelectedTournament}
              onNavigateTab={goTab}
              onOpenSubView={openSubView}
            />
          )}
          {!subView && activeTab === 'tournaments' && (
            <TournamentsView
              tournaments={tournaments}
              registeredIds={registeredIds}
              nowMs={nowMs}
              onSelectTournament={setSelectedTournament}
            />
          )}
          {!subView && activeTab === 'matches' && (
            <MyMatchesView
              signedIn={Boolean(fbUser)}
              registrations={registrations}
              tournaments={tournaments}
              myResults={myResults}
              nowMs={nowMs}
              onRequireAuth={() => setAuthOpen(true)}
              onSelectTournament={setSelectedTournament}
              onNotify={notify}
            />
          )}
          {!subView && activeTab === 'wallet' && (
            <WalletView
              signedIn={Boolean(fbUser)}
              profile={profile}
              wallet={wallet}
              config={config}
              transactions={transactions}
              withdrawals={withdrawals}
              signupBonusAmount={effectiveSignupBonus}
              accountLoading={accountLoading}
              accountError={accountError}
              onRequireAuth={() => openAuth('signin')}
              onRefresh={() => refreshPlayer(fbUser)}
              onSignOut={() => void signOut(auth).catch(() => {})}
              onNotify={notify}
            />
          )}
          {!subView && activeTab === 'profile' && (
            <ProfileView
              signedIn={Boolean(fbUser)}
              profile={profile}
              privateUser={privateUser}
              wallet={wallet}
              isAdmin={isAdmin}
              unreadNotifications={unreadNotifications}
              referralMaxBonus={config.referralMaxBonus ?? 500}
              quizEnabled={config.quizEnabled !== false}
              accountLoading={accountLoading}
              accountError={accountError}
              onRequireAuth={() => openAuth('signin')}
              onOpenSubView={openSubView}
              onRefresh={() => refreshPlayer(fbUser)}
              onNotify={notify}
            />
          )}
        </Suspense>
        </ErrorBoundary>
      </main>

      {/* Quiet Desktop Footer */}
      <footer className="hidden md:block border-t border-zinc-800/80 py-6 text-xs text-zinc-500">
        <div className="max-w-7xl mx-auto px-6 flex flex-wrap items-center justify-between gap-4">
          <p>© {new Date().getFullYear()} FF ADDA · {config.livePaymentsEnabled !== false ? 'Live UPI Verification Mode · Verified by Admin.' : 'Demo Payment Mode active.'}</p>
          <div className="flex items-center gap-5">
            <button type="button" onClick={openLandingPage} className="hover:text-zinc-200 cursor-pointer">
              App &amp; Overview
            </button>
            <button type="button" onClick={() => openSubView('legal')} className="hover:text-zinc-200 cursor-pointer">
              Terms & Privacy
            </button>
            <button type="button" onClick={() => openSubView('support')} className="hover:text-zinc-200 cursor-pointer">
              Help Center
            </button>
          </div>
        </div>
      </footer>

      {/* Fixed Mobile Bottom Navigation (Quiz placed between Tournaments & My Matches) */}
      <nav
        aria-label="Primary mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#09090B]/95 backdrop-blur-md border-t border-zinc-800 pb-safe"
      >
        <div
          className={`grid ${config.quizEnabled !== false ? 'grid-cols-6' : 'grid-cols-5'} h-16 items-center px-0.5`}
        >
          {(
            [
              { id: 'home', kind: 'tab', label: t('nav_home'), icon: Home },
              { id: 'tournaments', kind: 'tab', label: t('nav_tournaments'), icon: Swords },
              ...(config.quizEnabled !== false
                ? [{ id: 'quiz', kind: 'sub', label: 'Quiz', icon: Brain }]
                : []),
              { id: 'matches', kind: 'tab', label: t('nav_matches'), icon: Crosshair },
              { id: 'wallet', kind: 'tab', label: t('nav_wallet'), icon: WalletIcon },
              { id: 'profile', kind: 'tab', label: t('nav_profile'), icon: UserIcon },
            ] as const
          ).map(({ id, kind, label, icon: Icon }) => {
            const active = kind === 'sub' ? subView === 'quiz' : !subView && activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => (kind === 'sub' ? openSubView('quiz') : goTab(id as PlayerTab))}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-1 text-[9.5px] font-medium transition-colors cursor-pointer px-0.5 ${
                  active
                    ? kind === 'sub'
                      ? 'text-[#A3FF12]'
                      : 'text-orange-400'
                    : 'text-zinc-500'
                }`}
              >
                <Icon className="w-[18px] h-[18px] shrink-0" />
                <span className="truncate max-w-full leading-none">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Floating WhatsApp Direct Contact */}
      <WhatsAppWidget
        number={config.whatsappNumber}
        defaultMessage={config.whatsappDefaultMessage}
      />

      {/* Offline Status Banner */}
      <OfflineIndicator />

      {/* Modals */}
      <AuthModal
        open={authOpen}
        onClose={() => {
          setAuthOpen(false);
          if (auth.currentUser?.emailVerified) {
            setEmailVerifiedOverride(true);
          }
        }}
        onNotify={notify}
        signupBonusAmount={effectiveSignupBonus}
        initialMode={authInitialMode}
        onAuthSuccess={() => {
          if (auth.currentUser) void refreshPlayer(auth.currentUser);
        }}
      />
      <TournamentDetailModal
        tournament={selectedTournament}
        nowMs={nowMs}
        profile={profile}
        wallet={wallet}
        isRegistered={selectedTournament ? registeredIds.has(selectedTournament.id) : false}
        onClose={() => setSelectedTournament(null)}
        onRequireAuth={() => {
          setSelectedTournament(null);
          setAuthOpen(true);
        }}
        onEditProfile={() => {
          setSelectedTournament(null);
          goTab('profile');
        }}
        onRefresh={refreshAll}
        onNotify={notify}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <AppContent />
      </LanguageProvider>
    </ErrorBoundary>
  );
}
