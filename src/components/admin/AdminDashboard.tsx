import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  LayoutDashboard,
  Swords,
  Lock,
  Wallet as WalletIcon,
  Users,
  Trophy,
  HelpCircle,
  Gift,
  Bot,
  ShieldCheck,
  Settings,
  Plus,
  Trash2,
  Edit3,
  Star,
  Upload,
  X,
  IndianRupee,
  Copy,
  Crosshair,
  RefreshCw,
  Check,
  BellRing,
  Download,
  Clock,
  UserPlus,
  Bell,
  Volume2,
  VolumeX,
  BarChart3,
  Tag,
  RotateCcw,
  Brain,
} from 'lucide-react';
import { collection, doc, onSnapshot, query, setDoc, updateDoc, where, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../../firebase';
import type {
  AdminRecord,
  AdminSection,
  LeaderboardEntry,
  PlatformConfig,
  PrivateUser,
  PublicProfile,
  ReferralRecord,
  SecurityAuditLog,
  SecurityScanReport,
  SupportRequest,
  Tournament,
  TournamentMatchType,
  TournamentMode,
  TournamentRegistration,
  TournamentStatus,
  TransactionRecord,
  Wallet,
  WithdrawalRequest,
} from '../../types';
import {
  ASSETS,
  BOOTSTRAPPED_ADMIN_EMAIL,
  DEFAULT_DEPOSIT_NOTE,
  DEFAULT_UPI_ID,
  DEFAULT_UPI_PAYEE,
  REFERRAL_MIN_DEPOSIT,
  downloadCsv,
  formatCurrency,
  formatDateTime,
  formatMatchTime,
  toLocalDateTimeInput,
} from '../../lib/constants';
import { compressQrToDataUrl } from '../../lib/imageUtils';
import {
  adminAdjustWalletBalance,
  adminApproveReferralWithCredit,
  adminCancelAndRefundTournament,
  adminResetAllLeaderboards,
  cleanupDemoSeedDataAdmin,
  deleteTournamentAdmin,
  loadAdminBundle,
  loadAdmins,
  loadTournamentRegistrationsAdmin,
  logAudit,
  savePlatformConfig,
  saveRoomCredentials,
  sendUserNotification,
} from '../../lib/firestoreService';
import { AdminPaymentsPanel } from './AdminPaymentsPanel';
import { AdminSecurityCenter } from './AdminSecurityCenter';
import { AdminKillTracker } from './AdminKillTracker';
import { AdminBroadcastPanel } from './AdminBroadcastPanel';
import { AdminTeamPanel } from './AdminTeamPanel';
import { AdminProfitReport } from './AdminProfitReport';
import { AdminPromoBlacklistPanel } from './AdminPromoBlacklistPanel';
import { AdminQuizPanel } from './AdminQuizPanel';
import { ErrorBoundary } from '../ErrorBoundary';
import { PWAInstallButton } from '../PWAInstallButton';
import { ThemeSelector } from '../../lib/theme';
import { AdminPasswordSettingsCard } from './AdminPasswordGate';
import {
  getPhoneNotificationPermission,
  playAlertChime,
  requestPhoneNotificationPermission,
  showPhoneNotification,
  type PhoneNotifPermission,
} from '../../lib/phoneNotifications';

interface AdminDashboardProps {
  config: PlatformConfig;
  aiConfigured: boolean | null;
  onExit: () => void;
  onLock?: () => void;
  onPlatformRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

const NAV_ITEMS: Array<{ id: AdminSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'payments', label: 'Payments (UPI)', icon: WalletIcon },
  { id: 'results', label: 'Kills & Results', icon: Crosshair },
  { id: 'reports', label: 'Profit Report', icon: BarChart3 },
  { id: 'promos', label: 'Promo & Blacklist', icon: Tag },
  { id: 'broadcast', label: 'Announcements & Notify', icon: BellRing },
  { id: 'tournaments', label: 'Tournaments', icon: Swords },
  { id: 'quiz', label: 'Quiz Arena', icon: Brain },
  { id: 'rooms', label: 'Room Access', icon: Lock },
  { id: 'players', label: 'Players & Wallets', icon: Users },
  { id: 'admins', label: 'Co-Admins', icon: UserPlus },
  { id: 'support', label: 'Support', icon: HelpCircle },
  { id: 'referrals', label: 'Referrals (₹5)', icon: Gift },
  { id: 'ai', label: 'AI Analytics', icon: Bot },
  { id: 'security', label: 'Security Center', icon: ShieldCheck },
  { id: 'settings', label: 'UPI & Settings', icon: Settings },
];

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  config,
  aiConfigured,
  onExit,
  onLock,
  onPlatformRefresh,
  onNotify,
}) => {
  const [section, setSection] = useState<AdminSection>(() => {
    if (typeof window === 'undefined') return 'overview';
    const tab = new URLSearchParams(window.location.search).get('tab');
    const valid = NAV_ITEMS.some((item) => item.id === tab);
    return valid ? (tab as AdminSection) : 'overview';
  });
  const [notifPerm, setNotifPerm] = useState<PhoneNotifPermission>(() => getPhoneNotificationPermission());
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return window.localStorage.getItem('ffadda_admin_sound_enabled') !== '0';
  });
  const soundEnabledRef = useRef(soundEnabled);
  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('ffadda_admin_sound_enabled', soundEnabled ? '1' : '0');
    }
  }, [soundEnabled]);
  const [loading, setLoading] = useState(true);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [users, setUsers] = useState<PrivateUser[]>([]);
  const [profiles, setProfiles] = useState<PublicProfile[]>([]);
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [referrals, setReferrals] = useState<ReferralRecord[]>([]);
  const [tickets, setTickets] = useState<SupportRequest[]>([]);
  const [leaderboards, setLeaderboards] = useState<LeaderboardEntry[]>([]);
  const [auditLogs, setAuditLogs] = useState<SecurityAuditLog[]>([]);
  const [securityReports, setSecurityReports] = useState<SecurityScanReport[]>([]);
  const [admins, setAdmins] = useState<AdminRecord[]>([]);

  // Tournament create form
  const [tTitle, setTTitle] = useState('');
  const [tMatchType, setTMatchType] = useState<TournamentMatchType>('Full Map');
  const [tMode, setTMode] = useState<TournamentMode>('Squad');
  const [tMap, setTMap] = useState('Bermuda');
  const [tPrize, setTPrize] = useState('5000');
  const [tFirstPrize, setTFirstPrize] = useState('500');
  const [tSecondPrize, setTSecondPrize] = useState('250');
  const [tThirdPrize, setTThirdPrize] = useState('0');
  const [tKill, setTKill] = useState('20');
  const [tMaxSlots, setTMaxSlots] = useState('48');
  const [tFee, setTFee] = useState('0');
  const [tStatus, setTStatus] = useState<TournamentStatus>('Upcoming');
  const [tStartTime, setTStartTime] = useState(() =>
    toLocalDateTimeInput(new Date(Date.now() + 2 * 3_600_000).toISOString())
  );
  const [tRules, setTRules] = useState(
    'No hacks or teaming. Room unlocks 15 mins before start.\nMinimum 48 LV required to join.\nRyden character is not allowed.\nDouble Vector is not allowed.\nPC players / Emulators are not allowed.\nPOV: Full match screen recording is required for any player issue/dispute.'
  );

  // Tournament edit & roster modal
  const [editingTournament, setEditingTournament] = useState<Tournament | null>(null);
  const [confirmRefundTourneyId, setConfirmRefundTourneyId] = useState<string | null>(null);
  const [refundBusyId, setRefundBusyId] = useState<string | null>(null);
  const [rosterModal, setRosterModal] = useState<{ id: string; title: string; items: TournamentRegistration[] } | null>(null);
  const [rosterSearch, setRosterSearch] = useState('');
  const [rosterConfirmBanUid, setRosterConfirmBanUid] = useState<string | null>(null);

  // Room form
  const [roomTourneyId, setRoomTourneyId] = useState('');
  const [roomId, setRoomId] = useState('');
  const [roomPass, setRoomPass] = useState('');
  const [roomVisible, setRoomVisible] = useState(false);
  const [roomNotes, setRoomNotes] = useState('');

  // Selected tournament for Kill Tracker jump
  const [killTrackerTourneyId, setKillTrackerTourneyId] = useState('');
  const [copiedUid, setCopiedUid] = useState<string | null>(null);

  // Support reply drafts
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [statusDrafts, setStatusDrafts] = useState<Record<string, SupportRequest['status']>>({});

  // Wallet credit/debit modal
  const [adjustTarget, setAdjustTarget] = useState<{ user: PrivateUser; ign: string } | null>(null);
  const [adjBucket, setAdjBucket] = useState<'availableBalance' | 'winningBalance'>('availableBalance');
  const [adjDirection, setAdjDirection] = useState<'credit' | 'debit'>('credit');
  const [adjAmount, setAdjAmount] = useState('100');
  const [adjReason, setAdjReason] = useState('');
  const [adjBusy, setAdjBusy] = useState(false);

  // AI Analytics
  const [aiPrompt, setAiPrompt] = useState('Analyze current tournament fill rates, pending payments, and suggest improvements.');
  const [aiOutput, setAiOutput] = useState('');
  const [aiBusy, setAiBusy] = useState(false);

  // Settings
  const [cfgDraft, setCfgDraft] = useState<PlatformConfig>(config);
  const [uploadingQr, setUploadingQr] = useState(false);
  const [playerSearch, setPlayerSearch] = useState('');

  const refreshingRef = useRef(false);
  const refreshStartedAtRef = useRef(0);
  const lastSyncAtRef = useRef(0);
  const demoCleanedRef = useRef(false);
  const [confirmResetStats, setConfirmResetStats] = useState(false);
  const [resettingStats, setResettingStats] = useState(false);

  const refresh = async (forceToken = false) => {
    const now = Date.now();
    // Auto-release a stuck refresh lock if the browser slept for a long time mid-request
    if (refreshingRef.current && now - refreshStartedAtRef.current < 20_000) {
      return;
    }
    refreshingRef.current = true;
    refreshStartedAtRef.current = now;
    setLoading(true);
    try {
      const executeFetch = async () => {
        const [bundle, adminList] = await Promise.all([
          loadAdminBundle(),
          loadAdmins().catch(() => [] as AdminRecord[]),
        ]);
        return { bundle, adminList };
      };

      if (forceToken && auth.currentUser) {
        await auth.currentUser.getIdToken(true).catch(() => {});
      }

      let result;
      try {
        result = await executeFetch();
      } catch (firstErr) {
        if (auth.currentUser) {
          await auth.currentUser.getIdToken(true).catch(() => {});
          result = await executeFetch();
        } else {
          throw firstErr;
        }
      }

      const { bundle, adminList } = result;
      lastSyncAtRef.current = Date.now();
      setTournaments(bundle.tournaments);
      setUsers(bundle.users);
      setProfiles(bundle.profiles);
      setWallets(bundle.wallets);
      setTransactions(bundle.transactions);
      setWithdrawals(bundle.withdrawals);
      setReferrals(bundle.referrals);
      setTickets(bundle.tickets);
      setLeaderboards(bundle.leaderboards);
      setAuditLogs(bundle.auditLogs);
      setSecurityReports(bundle.securityReports);
      setAdmins(adminList);
      if (!roomTourneyId && bundle.tournaments[0]) setRoomTourneyId(bundle.tournaments[0].id);
      if (!killTrackerTourneyId && bundle.tournaments[0]) setKillTrackerTourneyId(bundle.tournaments[0].id);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not load admin data.', 'error');
    } finally {
      setLoading(false);
      refreshingRef.current = false;
      refreshStartedAtRef.current = 0;
    }
  };

  useEffect(() => {
    const init = async () => {
      await refresh();
      if (!demoCleanedRef.current) {
        demoCleanedRef.current = true;
        const cleaned = await cleanupDemoSeedDataAdmin();
        if (cleaned.removedTournaments > 0 || cleaned.removedLeaderboards > 0) {
          onNotify(
            `Cleaned ${cleaned.removedTournaments} demo tournament(s) & ${cleaned.removedLeaderboards} demo leaderboard row(s).`,
            'success'
          );
          await Promise.all([refresh(), onPlatformRefresh()]);
        }
      }
    };
    void init();
  }, []);

  // Automatically refresh Auth token & re-sync when Admin Panel wakes up after idle / sleep
  useEffect(() => {
    const syncIfStale = (force = false) => {
      if (!force && document.visibilityState !== 'visible') return;
      const idleMs = Date.now() - (lastSyncAtRef.current || 0);
      if (!force && idleMs < 5 * 60_000) return;
      void refresh(true);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncIfStale(false);
      }
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        syncIfStale(true);
      }
    };
    const onOnline = () => {
      syncIfStale(true);
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pageshow', onPageShow);
    window.addEventListener('online', onOnline);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pageshow', onPageShow);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  useEffect(() => {
    setCfgDraft(config);
  }, [config]);

  // Real-time live listeners for incoming Deposit & Withdrawal requests -> Phone Notification + Chime
  useEffect(() => {
    if (!auth.currentUser) return;
    const seenDeposits = new Set<string>();
    const seenWithdrawals = new Set<string>();
    let depositsReady = false;
    let withdrawalsReady = false;

    const depositQuery = query(
      collection(db, 'transactions'),
      where('status', 'in', ['Pending', 'Under Review'])
    );
    const withdrawalQuery = query(
      collection(db, 'withdrawals'),
      where('status', 'in', ['Pending', 'Under Review'])
    );

    const unsubDeposits = onSnapshot(
      depositQuery,
      (snap) => {
        const livePending = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<TransactionRecord, 'id'>) }))
          .filter((tx) => tx.type === 'deposit');

        if (!depositsReady) {
          livePending.forEach((tx) => seenDeposits.add(tx.id));
          depositsReady = true;
          return;
        }

        const fresh = livePending.filter((tx) => !seenDeposits.has(tx.id));
        livePending.forEach((tx) => seenDeposits.add(tx.id));
        if (fresh.length === 0) return;

        setTransactions((prev) => {
          const map = new Map(prev.map((item) => [item.id, item]));
          for (const tx of fresh) {
            map.set(tx.id, tx);
          }
          return Array.from(map.values());
        });

        for (const tx of fresh) {
          const title = `New Deposit: ${formatCurrency(tx.amount)}`;
          const body = `${tx.userIgn || 'Player'} sent a deposit request (UTR: ${tx.utrOrRef || 'N/A'})`;
          onNotify(`${title} · ${tx.userIgn || 'Player'}`, 'info');
          if (soundEnabledRef.current) playAlertChime();
          void showPhoneNotification(title, body, `deposit_${tx.id}`, '/admin?tab=payments');
        }
      },
      () => {
        // Ignore transient offline/auth listener errors; manual refresh handles recovery
      }
    );

    const unsubWithdrawals = onSnapshot(
      withdrawalQuery,
      (snap) => {
        const livePending = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<WithdrawalRequest, 'id'>),
        }));

        if (!withdrawalsReady) {
          livePending.forEach((w) => seenWithdrawals.add(w.id));
          withdrawalsReady = true;
          return;
        }

        const fresh = livePending.filter((w) => !seenWithdrawals.has(w.id));
        livePending.forEach((w) => seenWithdrawals.add(w.id));
        if (fresh.length === 0) return;

        setWithdrawals((prev) => {
          const map = new Map(prev.map((item) => [item.id, item]));
          for (const w of fresh) {
            map.set(w.id, w);
          }
          return Array.from(map.values());
        });

        for (const w of fresh) {
          const title = `New Withdrawal: ${formatCurrency(w.amount)}`;
          const body = `${w.userIgn || 'Player'} requested payout (${w.payoutMethod || 'UPI'})`;
          onNotify(`${title} · ${w.userIgn || 'Player'}`, 'info');
          if (soundEnabledRef.current) playAlertChime();
          void showPhoneNotification(title, body, `withdraw_${w.id}`, '/admin?tab=payments');
        }
      },
      () => {
        // Ignore transient offline/auth listener errors
      }
    );

    return () => {
      unsubDeposits();
      unsubWithdrawals();
    };
  }, []);

  const handleEnableAdminAlerts = async () => {
    const res = await requestPhoneNotificationPermission();
    setNotifPerm(res);
    if (res === 'granted') {
      if (soundEnabledRef.current) playAlertChime();
      await showPhoneNotification(
        'FF ADDA Admin Alerts Active',
        'You will get a phone notification for every new deposit & withdrawal request.',
        'admin-alerts-test',
        '/admin?tab=payments'
      );
      onNotify('Phone alerts enabled! Test notification sent.', 'success');
    } else if (res === 'denied') {
      onNotify('Notifications blocked in browser settings. Enable them to get phone alerts.', 'error');
    } else {
      onNotify('Phone notifications are not supported in this browser view.', 'info');
    }
  };

  const handleTestAdminAlert = async () => {
    if (soundEnabledRef.current) playAlertChime();
    const ok = await showPhoneNotification(
      'Test Deposit Alert: ₹100',
      'Live phone notification is working for FF ADDA Admin.',
      `admin-test-${Date.now()}`,
      '/admin?tab=payments'
    );
    onNotify(ok ? 'Test phone alert sent!' : 'Enable notifications first.', ok ? 'success' : 'info');
  };

  const handleResetKillsAndPrizes = async () => {
    setResettingStats(true);
    try {
      const removed = await adminResetAllLeaderboards();
      setConfirmResetStats(false);
      await Promise.all([refresh(), onPlatformRefresh()]);
      onNotify(
        removed > 0
          ? `Reset complete! Cleared ${removed} entry/entries — Kills & Prize Distribution are now 0.`
          : 'Kills & Prize Distribution are already 0.',
        'success'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Reset failed.', 'error');
    } finally {
      setResettingStats(false);
    }
  };

  const handleCreateTournament = async (e: React.FormEvent) => {
    e.preventDefault();
    const admin = auth.currentUser;
    if (!admin) return;
    try {
      const fee = Math.max(0, Number(tFee) || 0);
      const entryType = fee > 0 ? 'Paid' : 'Free';
      if (entryType === 'Paid' && !config.paidTournamentsEnabled) {
        onNotify('Enable Paid Tournament Entries inside UPI & Settings first.', 'error');
        return;
      }
      const id = `t_${Date.now()}`;
      const parsedStart = tStartTime ? new Date(tStartTime) : new Date(Date.now() + 2 * 3_600_000);
      const startMs = Number.isNaN(parsedStart.getTime())
        ? Date.now() + 2 * 3_600_000
        : parsedStart.getTime();
      const start = new Date(startMs).toISOString();
      const preMatchIso = new Date(Math.max(Date.now(), startMs - 15 * 60_000)).toISOString();
      const banner =
        tMatchType === 'Clash Squad'
          ? ASSETS.duoBanner
          : tMode === 'Solo'
            ? ASSETS.soloBanner
            : tMode === 'Duo'
              ? ASSETS.duoBanner
              : ASSETS.squadBanner;
      await setDoc(doc(db, 'tournaments', id), {
        title: tTitle.trim().slice(0, 100),
        matchType: tMatchType,
        mode: tMode,
        mapName: tMap.trim().slice(0, 40) || 'Bermuda',
        entryType,
        entryFee: fee,
        prizePool: Math.max(0, Number(tPrize) || 0),
        firstPrize: Math.max(0, Number(tFirstPrize) || 0),
        secondPrize: Math.max(0, Number(tSecondPrize) || 0),
        thirdPrize: Math.max(0, Number(tThirdPrize) || 0),
        perKillReward: Math.max(0, Number(tKill) || 0),
        maxSlots: Math.max(2, Math.min(100, Number(tMaxSlots) || 48)),
        filledSlots: 0,
        status: tStatus,
        matchStartAt: start,
        registrationCloseAt: preMatchIso,
        roomRevealAt: preMatchIso,
        bannerUrl: banner,
        rules: tRules.trim().slice(0, 2000),
        featured: tournaments.length === 0,
        createdBy: admin.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await logAudit('tournament_action', 'Created Tournament', id, `Created ${tMatchType} (${tMode}) tournament "${tTitle}" starting ${formatMatchTime(start)}.`);
      setTTitle('');
      await Promise.all([refresh(), onPlatformRefresh()]);
      onNotify(`Tournament created! Starts: ${formatMatchTime(start)}`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not create tournament.', 'error');
    }
  };

  const applyTimePreset = (mode: 'plus1h' | 'plus3h' | 'today20' | 'today21' | 'tomorrow20') => {
    const d = new Date();
    if (mode === 'plus1h') d.setTime(Date.now() + 1 * 3_600_000);
    else if (mode === 'plus3h') d.setTime(Date.now() + 3 * 3_600_000);
    else if (mode === 'today20') d.setHours(20, 0, 0, 0);
    else if (mode === 'today21') d.setHours(21, 0, 0, 0);
    else if (mode === 'tomorrow20') {
      d.setDate(d.getDate() + 1);
      d.setHours(20, 0, 0, 0);
    }
    setTStartTime(toLocalDateTimeInput(d.toISOString()));
  };

  const handleSaveEditTournament = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTournament) return;
    try {
      const fee = Math.max(0, Number(editingTournament.entryFee) || 0);
      const parsedStart = new Date(editingTournament.matchStartAt);
      const startMs = Number.isNaN(parsedStart.getTime()) ? Date.now() + 2 * 3_600_000 : parsedStart.getTime();
      const startIso = new Date(startMs).toISOString();
      const preMatchIso = new Date(Math.max(Date.now(), startMs - 15 * 60_000)).toISOString();
      const editMatchType: TournamentMatchType =
        editingTournament.matchType || ((editingTournament.mode as string) === 'Clash Squad' ? 'Clash Squad' : 'Full Map');
      const editMode: TournamentMode =
        editingTournament.mode === 'Solo' || editingTournament.mode === 'Duo' || editingTournament.mode === 'Squad'
          ? editingTournament.mode
          : 'Squad';
      await updateDoc(doc(db, 'tournaments', editingTournament.id), {
        title: (editingTournament.title || 'Tournament').trim().slice(0, 100),
        matchType: editMatchType,
        mode: editMode,
        mapName: (editingTournament.mapName || 'Bermuda').trim().slice(0, 40),
        entryType: fee > 0 ? 'Paid' : 'Free',
        entryFee: fee,
        prizePool: Math.max(0, Number(editingTournament.prizePool) || 0),
        firstPrize: Math.max(0, Number(editingTournament.firstPrize) || 0),
        secondPrize: Math.max(0, Number(editingTournament.secondPrize) || 0),
        thirdPrize: Math.max(0, Number(editingTournament.thirdPrize) || 0),
        perKillReward: Math.max(0, Number(editingTournament.perKillReward) || 0),
        maxSlots: Math.max(2, Math.min(100, Number(editingTournament.maxSlots) || 48)),
        status: editingTournament.status,
        matchStartAt: startIso,
        registrationCloseAt: preMatchIso,
        roomRevealAt: preMatchIso,
        rules: (editingTournament.rules || '').trim().slice(0, 2000),
        featured: Boolean(editingTournament.featured),
        updatedAt: serverTimestamp(),
      });
      await logAudit('tournament_action', 'Edited Tournament', editingTournament.id, `Updated "${editingTournament.title}".`);
      setEditingTournament(null);
      await Promise.all([refresh(), onPlatformRefresh()]);
      onNotify('Tournament updated.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update tournament.', 'error');
    }
  };

  const handleViewRoster = async (t: Tournament) => {
    try {
      const items = await loadTournamentRegistrationsAdmin(t.id);
      setRosterSearch('');
      setRosterConfirmBanUid(null);
      setRosterModal({ id: t.id, title: t.title, items });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not load roster.', 'error');
    }
  };

  const handleSaveRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomTourneyId) {
      onNotify('Please select a tournament first.', 'error');
      return;
    }
    try {
      await saveRoomCredentials(
        roomTourneyId,
        roomId,
        roomPass,
        roomVisible,
        new Date(Date.now() + 15 * 60_000).toISOString(),
        roomNotes
      );
      if (roomVisible) {
        const regs = await loadTournamentRegistrationsAdmin(roomTourneyId);
        const t = tournaments.find((x) => x.id === roomTourneyId);
        await Promise.allSettled(
          regs
            .filter((r) => r.status === 'Confirmed')
            .map((r) =>
              sendUserNotification(
                r.userId,
                'Room ID & Password Live!',
                `Credentials are now unlocked in My Matches for ${t?.title || 'your tournament'}.`,
                'room'
              )
            )
        );
      }
      onNotify(roomVisible ? 'Room published & registered players notified.' : 'Room saved (hidden).', 'success');
      await refresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save room credentials.', 'error');
    }
  };

  const openKillTrackerFor = (tournamentId: string) => {
    setKillTrackerTourneyId(tournamentId);
    setSection('results');
  };

  const handleUserStatus = async (u: PrivateUser, status: 'active' | 'suspended' | 'banned') => {
    try {
      await updateDoc(doc(db, 'users', u.uid), { accountStatus: status, updatedAt: serverTimestamp() });
      await updateDoc(doc(db, 'public_profiles', u.uid), { accountStatus: status, updatedAt: serverTimestamp() });
      await logAudit('user_action', `Set account ${status}`, u.uid, `Changed ${u.email || u.phone || u.uid} status to ${status}.`);
      await sendUserNotification(u.uid, 'Account Status Update', `Your account status is now: ${status}.`, 'security');
      await refresh();
      onNotify(`${u.displayName || 'Player'} marked ${status}.`, 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update player status.', 'error');
    }
  };

  const handleWalletAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    const raw = Number(adjAmount);
    if (!Number.isFinite(raw) || raw <= 0) {
      onNotify('Enter a positive amount.', 'error');
      return;
    }
    setAdjBusy(true);
    try {
      const delta = adjDirection === 'credit' ? raw : -raw;
      await adminAdjustWalletBalance(
        adjustTarget.user.uid,
        adjustTarget.ign,
        adjBucket,
        delta,
        adjReason.trim() || (adjDirection === 'credit' ? 'Match win prize' : 'Match loss debit'),
        adjDirection === 'credit' ? 'prize_win' : 'entry_fee'
      );
      setAdjustTarget(null);
      setAdjReason('');
      await refresh();
      onNotify(`Wallet ${adjDirection === 'credit' ? 'credited' : 'debited'} by ${formatCurrency(raw)}.`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Adjustment failed.', 'error');
    } finally {
      setAdjBusy(false);
    }
  };

  const handleQrUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingQr(true);
    try {
      const compressed = await compressQrToDataUrl(file);
      setCfgDraft((prev) => ({ ...prev, customQrUrl: compressed }));
      onNotify('Custom QR scanner image attached. Click Save Configuration to publish.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not process QR image.', 'error');
    } finally {
      setUploadingQr(false);
      e.target.value = '';
    }
  };

  const handleRunAdminAi = async () => {
    if (!auth.currentUser) return;
    setAiBusy(true);
    setAiOutput('');
    try {
      const token = await auth.currentUser.getIdToken();
      const resp = await fetch('/api/ai/admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          prompt: aiPrompt,
          useDemo: aiConfigured === false,
          snapshot: {
            totalUsers: users.length,
            totalTournaments: tournaments.length,
            activeTournaments: tournaments.filter((t) => t.status === 'Upcoming' || t.status === 'Live').length,
            tournaments: tournaments.map((t) => ({
              title: t.title,
              mode: t.mode,
              status: t.status,
              filledSlots: t.filledSlots,
              maxSlots: t.maxSlots,
              prizePool: t.prizePool,
            })),
            pendingDeposits: transactions.filter((t) => t.type === 'deposit' && t.status === 'Pending').length,
            pendingWithdrawals: withdrawals.filter((w) => w.status === 'Pending').length,
            openTickets: tickets.filter((s) => s.status === 'Open').length,
          },
        }),
      });
      const data = (await resp.json()) as { reply?: string; error?: string };
      if (!resp.ok) throw new Error(data.error || 'AI analysis failed.');
      setAiOutput(data.reply || '');
    } catch (err) {
      setAiOutput(err instanceof Error ? err.message : 'Unable to run AI analytics.');
    } finally {
      setAiBusy(false);
    }
  };

  const chartData = useMemo(
    () =>
      tournaments.slice(0, 6).map((t) => {
        const maxSlots = Math.max(1, Number(t.maxSlots) || 1);
        const filled = Math.max(0, Number(t.filledSlots) || 0);
        return {
          id: t.id,
          name: (t.title || 'Match').slice(0, 22),
          filled,
          maxSlots,
          pct: Math.min(100, Math.round((filled / maxSlots) * 100)),
        };
      }),
    [tournaments]
  );

  const profileByUid = useMemo(() => new Map(profiles.map((p) => [p.uid, p])), [profiles]);
  const walletByUid = useMemo(() => new Map(wallets.map((w) => [w.userId, w])), [wallets]);
  const userByUid = useMemo(() => new Map(users.map((u) => [u.uid, u])), [users]);

  const totalPrizeDist = useMemo(
    () => leaderboards.reduce((s, l) => s + (Number(l.prizeAwarded) || 0), 0),
    [leaderboards]
  );
  const totalKillsLogged = useMemo(
    () => leaderboards.reduce((s, l) => s + (Number(l.kills) || 0), 0),
    [leaderboards]
  );
  const { totalDeposits, pendingDeposits, approvedDepositByUid } = useMemo(() => {
    let total = 0;
    let pending = 0;
    const approvedMap = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.type !== 'deposit') continue;
      const amt = Number(tx.amount) || 0;
      total += amt;
      if (tx.status === 'Pending' || tx.status === 'Under Review') pending += 1;
      if (tx.status === 'Approved' || tx.status === 'Paid') {
        approvedMap.set(tx.userId, (approvedMap.get(tx.userId) || 0) + amt);
      }
    }
    return { totalDeposits: total, pendingDeposits: pending, approvedDepositByUid: approvedMap };
  }, [transactions]);

  const pendingWithdrawals = useMemo(
    () => withdrawals.filter((w) => w.status === 'Pending' || w.status === 'Under Review').length,
    [withdrawals]
  );

  const ownerEmail = auth.currentUser?.email || BOOTSTRAPPED_ADMIN_EMAIL;

  // Build memoized per-player kill & win aggregation for Overview + Players tab
  const { killsByUid, topKillers } = useMemo(() => {
    const byUid = new Map<string, { kills: number; matches: number; wins: number; wonPrize: number; points: number }>();
    const killerMap = new Map<string, { ign: string; uid: string; kills: number; matches: number; wins: number; wonPrize: number; points: number }>();
    for (const lb of leaderboards) {
      const k = lb.freeFireUid && lb.freeFireUid !== '000000' ? lb.freeFireUid : lb.userId || lb.id;
      const isWin = Number(lb.placementRank) === 1 ? 1 : 0;
      const prize = Number(lb.prizeAwarded) || 0;
      const kills = Number(lb.kills) || 0;
      const pts = Number(lb.totalPoints) || 0;
      const prev = killerMap.get(k);
      if (prev) {
        prev.kills += kills;
        prev.matches += 1;
        prev.wins += isWin;
        prev.wonPrize += prize;
        prev.points += pts;
      } else {
        killerMap.set(k, {
          ign: lb.ign || 'Player',
          uid: lb.freeFireUid || '—',
          kills,
          matches: 1,
          wins: isWin,
          wonPrize: prize,
          points: pts,
        });
      }
      if (lb.userId) {
        const pStat = byUid.get(lb.userId) || { kills: 0, matches: 0, wins: 0, wonPrize: 0, points: 0 };
        pStat.kills += kills;
        pStat.matches += 1;
        pStat.wins += isWin;
        pStat.wonPrize += prize;
        pStat.points += pts;
        byUid.set(lb.userId, pStat);
      }
    }
    const top = Array.from(killerMap.values())
      .sort((a, b) => b.kills - a.kills || b.wins - a.wins || b.points - a.points)
      .slice(0, 6);
    return { killsByUid: byUid, topKillers: top };
  }, [leaderboards]);

  return (
    <div className="min-h-screen bg-[#09090B] text-zinc-100 flex flex-col lg:flex-row">
      {/* Dedicated Personal Admin Sidebar */}
      <aside className="lg:w-64 bg-[#111115] border-b lg:border-b-0 lg:border-r border-zinc-800 p-4 flex flex-col gap-4 shrink-0">
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 lg:block">
            <div className="min-w-0">
              <p className="text-[11px] text-[#A3FF12] font-semibold tracking-wide">Owner Control Panel</p>
              <h1 className="text-2xl font-display font-extrabold tracking-tight text-zinc-100">
                FF ADDA
              </h1>
              <p className="text-[10px] font-mono text-zinc-500 truncate mt-0.5">{ownerEmail}</p>
            </div>
            <div className="flex flex-wrap gap-2 lg:mt-3 shrink-0">
              <button
                type="button"
                onClick={onExit}
                className="h-9 px-3 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-orange-500/40 text-xs text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Player App
              </button>
              <button
                type="button"
                onClick={async () => {
                  const adminUrl = `${window.location.origin}/admin`;
                  try {
                    await navigator.clipboard.writeText(adminUrl);
                    onNotify(`Admin link copied: ${adminUrl}`, 'success');
                  } catch {
                    onNotify(`Bookmark this link: ${adminUrl}`, 'info');
                  }
                }}
                className="h-9 px-3 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-[#A3FF12]/40 text-xs text-[#A3FF12] inline-flex items-center gap-1.5 cursor-pointer"
                title="Copy permanent Admin Panel link"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy Link
              </button>
              {onLock && (
                <button
                  type="button"
                  onClick={onLock}
                  className="h-9 px-3 rounded-xl bg-orange-500/15 border border-orange-500/40 hover:bg-orange-500/25 text-xs font-semibold text-orange-300 inline-flex items-center gap-1.5 cursor-pointer"
                  title="Lock Admin Panel immediately"
                >
                  <Lock className="w-3.5 h-3.5" />
                  Lock
                </button>
              )}
            </div>
          </div>
          <div className="space-y-2">
            <PWAInstallButton appName="FF ADDA Admin" label="Install Admin App" fullWidth />
            <a
              href="/kills"
              className="w-full h-9 px-3 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-[#A3FF12]/50 text-xs font-semibold text-[#A3FF12] inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <Crosshair className="w-3.5 h-3.5" />
              Open Kills App (/kills)
            </a>
            <div className="rounded-xl bg-[#09090B] border border-zinc-800 p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-zinc-200">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      notifPerm === 'granted' ? 'bg-[#A3FF12]' : notifPerm === 'denied' ? 'bg-red-500' : 'bg-amber-400'
                    }`}
                  />
                  {notifPerm === 'granted' ? 'Phone Alerts ON' : notifPerm === 'denied' ? 'Alerts Blocked' : 'Phone Alerts'}
                </span>
                <button
                  type="button"
                  onClick={() => setSoundEnabled((v) => !v)}
                  className="p-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-zinc-100 cursor-pointer"
                  title={soundEnabled ? 'Mute alert sound' : 'Unmute alert sound'}
                  aria-label="Toggle alert sound"
                >
                  {soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-[#A3FF12]" /> : <VolumeX className="w-3.5 h-3.5 text-zinc-500" />}
                </button>
              </div>
              {notifPerm === 'granted' ? (
                <button
                  type="button"
                  onClick={handleTestAdminAlert}
                  className="w-full h-8 rounded-lg bg-zinc-900 border border-zinc-800 hover:border-[#A3FF12]/40 text-[11px] font-medium text-[#A3FF12] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Bell className="w-3 h-3" />
                  Send Test Alert
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleEnableAdminAlerts}
                  className="w-full h-8 rounded-lg bg-[#A3FF12]/15 border border-[#A3FF12]/40 hover:bg-[#A3FF12]/25 text-[11px] font-semibold text-[#A3FF12] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Bell className="w-3 h-3" />
                  Enable Alerts
                </button>
              )}
            </div>
            <ThemeSelector strip />
          </div>
        </div>

        <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const badgeCount =
              id === 'payments' ? pendingDeposits + pendingWithdrawals : id === 'support' ? tickets.filter((t) => t.status === 'Open').length : 0;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSection(id)}
                className={`px-3 py-2.5 rounded-xl text-xs font-medium flex items-center justify-between gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  section === id
                    ? 'bg-orange-500 text-zinc-950 font-semibold'
                    : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" />
                  {label}
                </span>
                {badgeCount > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold ${
                      section === id ? 'bg-zinc-950 text-orange-400' : 'bg-orange-500/20 text-orange-400'
                    }`}
                  >
                    {badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Admin Content */}
      <main className="flex-1 p-5 sm:p-7 max-w-6xl w-full mx-auto space-y-6">
        <ErrorBoundary compact resetKey={section}>
        {loading && (
          <p className="text-xs text-zinc-500">Syncing live Firestore admin data...</p>
        )}

        {section === 'overview' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-xs text-orange-400 font-medium">
                  Active UPI: <span className="font-mono text-zinc-200">{config.upiId || DEFAULT_UPI_ID}</span>
                  {' · '}
                  {config.livePaymentsEnabled !== false ? 'LIVE Mode' : 'DEMO Mode'}
                </p>
                <h2 className="text-3xl font-display font-bold text-zinc-100">Welcome, Owner Dashboard</h2>
                <p className="text-xs text-zinc-400">Complete control over deposits, withdrawals, player wallets, tournaments, rooms, and settings.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void refresh()}
                  className="h-10 px-3 rounded-xl bg-zinc-900 border border-zinc-700 hover:border-zinc-500 text-zinc-200 font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
                <button
                  type="button"
                  onClick={() => setSection('results')}
                  className="h-10 px-4 rounded-xl bg-[#A3FF12] hover:bg-[#b5ff3b] text-zinc-950 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Crosshair className="w-3.5 h-3.5" />
                  Log Player Kills
                </button>
                <button
                  type="button"
                  onClick={() => setSection('broadcast')}
                  className="h-10 px-4 rounded-xl bg-zinc-900 border border-[#A3FF12]/40 hover:bg-[#A3FF12]/10 text-[#A3FF12] font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <BellRing className="w-3.5 h-3.5" />
                  Notify All Players
                </button>
                <button
                  type="button"
                  onClick={() => setSection('payments')}
                  className="h-10 px-4 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-bold text-xs cursor-pointer"
                >
                  Review Payments ({pendingDeposits + pendingWithdrawals})
                </button>
                <button
                  type="button"
                  onClick={() => setSection('settings')}
                  className="h-10 px-4 rounded-xl bg-zinc-900 border border-zinc-700 hover:border-orange-500/50 text-zinc-100 font-semibold text-xs cursor-pointer"
                >
                  Edit UPI / QR
                </button>
                {(totalKillsLogged > 0 || totalPrizeDist > 0) && !confirmResetStats && (
                  <button
                    type="button"
                    onClick={() => setConfirmResetStats(true)}
                    className="h-10 px-4 rounded-xl bg-red-500/15 border border-red-500/40 hover:bg-red-500/25 text-red-300 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset Kills &amp; Prize (0)
                  </button>
                )}
                {confirmResetStats && (
                  <div className="inline-flex items-center gap-1.5 bg-red-500/10 border border-red-500/40 rounded-xl p-1">
                    <button
                      type="button"
                      disabled={resettingStats}
                      onClick={() => void handleResetKillsAndPrizes()}
                      className="h-8 px-3 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold text-[11px] cursor-pointer disabled:opacity-50"
                    >
                      {resettingStats ? 'Resetting...' : 'Confirm Reset to 0'}
                    </button>
                    <button
                      type="button"
                      disabled={resettingStats}
                      onClick={() => setConfirmResetStats(false)}
                      className="h-8 px-2.5 rounded-lg bg-zinc-900 text-zinc-300 text-[11px] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              {[
                { label: 'Registered Users', val: String(users.length), tone: 'text-zinc-100', target: 'players' as AdminSection },
                { label: 'Total Kills Logged', val: String(totalKillsLogged), tone: 'text-orange-400', target: 'results' as AdminSection },
                { label: 'Pending Deposits', val: String(pendingDeposits), tone: 'text-orange-400', target: 'payments' as AdminSection },
                { label: 'Pending Withdrawals', val: String(pendingWithdrawals), tone: 'text-orange-400', target: 'payments' as AdminSection },
                { label: 'Total Deposits', val: formatCurrency(totalDeposits), tone: 'text-[#A3FF12]', target: 'payments' as AdminSection },
                { label: 'Active Tournaments', val: String(tournaments.filter((t) => t.status === 'Upcoming' || t.status === 'Live').length), tone: 'text-[#A3FF12]', target: 'tournaments' as AdminSection },
                { label: 'Prize Distribution', val: formatCurrency(totalPrizeDist), tone: 'text-zinc-200', target: 'results' as AdminSection },
                { label: 'Open Support Tickets', val: String(tickets.filter((t) => t.status === 'Open').length), tone: 'text-zinc-100', target: 'support' as AdminSection },
              ].map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => setSection(s.target)}
                  className="bg-[#111115] border border-zinc-800 hover:border-orange-500/40 rounded-2xl p-4 text-left transition-colors cursor-pointer"
                >
                  <p className="text-[11px] text-zinc-500">{s.label}</p>
                  <p className={`text-2xl font-display font-bold tabular-nums mt-1 ${s.tone}`}>{s.val}</p>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
              {chartData.length > 0 && (
                <div className="lg:col-span-3 bg-[#111115] border border-zinc-800 rounded-2xl p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xl font-display font-bold text-zinc-100">Tournament Slot Utilization</h3>
                    <span className="text-[11px] font-mono text-zinc-500">Top {chartData.length}</span>
                  </div>
                  <div className="space-y-3">
                    {chartData.map((row) => (
                      <div key={row.id} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-zinc-200 font-medium truncate">{row.name}</span>
                          <span className="font-mono text-[11px] text-zinc-400 shrink-0 tabular-nums">
                            <span className="text-orange-400 font-semibold">{row.filled}</span>/{row.maxSlots} ({row.pct}%)
                          </span>
                        </div>
                        <div className="h-2.5 w-full rounded-full bg-zinc-800/90 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-orange-500 to-[#A3FF12] transition-all duration-300"
                            style={{ width: `${row.pct}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className={`${chartData.length > 0 ? 'lg:col-span-2' : 'lg:col-span-5'} bg-[#111115] border border-zinc-800 rounded-2xl p-5 space-y-3`}>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xl font-display font-bold text-zinc-100 flex items-center gap-2">
                    <Trophy className="w-4 h-4 text-orange-400" />
                    Top Killers
                  </h3>
                  <button
                    type="button"
                    onClick={() => setSection('results')}
                    className="text-[11px] font-semibold text-orange-400 hover:text-orange-300 cursor-pointer"
                  >
                    Manage Kills →
                  </button>
                </div>
                {topKillers.length === 0 ? (
                  <p className="text-xs text-zinc-500 py-6 text-center">
                    No player kills logged yet. Open Kills &amp; Results to track match kills.
                  </p>
                ) : (
                  <div className="divide-y divide-zinc-800/80">
                    {topKillers.map((k, idx) => (
                      <div key={`${k.uid}_${k.ign}`} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className={`w-6 h-6 rounded-lg font-mono font-bold text-[11px] flex items-center justify-center shrink-0 ${idx === 0 ? 'bg-orange-500 text-zinc-950' : 'bg-zinc-800 text-zinc-300'}`}>
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <p className="font-semibold text-zinc-100 truncate">{k.ign}</p>
                            <p className="text-[10px] font-mono text-zinc-500">FF ID: {k.uid} · {k.matches}m</p>
                          </div>
                        </div>
                        <div className="text-right shrink-0 tabular-nums">
                          <p className="font-mono font-bold text-orange-400">{k.kills} kills</p>
                          <p className="text-[10px] font-mono text-[#A3FF12]">{k.points} pts</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {section === 'tournaments' && (
          <div className="space-y-6">
            <h2 className="text-3xl font-display font-bold text-zinc-100">Tournament Management</h2>
            <form onSubmit={handleCreateTournament} className="bg-[#111115] border border-zinc-800 rounded-2xl p-5 space-y-4">
              <h3 className="text-lg font-display font-bold text-zinc-100">Create Tournament</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input required placeholder="Tournament Title" value={tTitle} onChange={(e) => setTTitle(e.target.value)} className="h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 text-sm text-zinc-100" />
                <select aria-label="Match Type" value={tMatchType} onChange={(e) => setTMatchType(e.target.value as TournamentMatchType)} className="h-10 px-3 rounded-xl bg-[#09090B] border border-amber-500/40 text-sm text-amber-200">
                  <option value="Full Map">Full Map</option>
                  <option value="Clash Squad">Clash Squad</option>
                </select>
                <select aria-label="Team Mode" value={tMode} onChange={(e) => setTMode(e.target.value as TournamentMode)} className="h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 text-sm text-zinc-100">
                  <option value="Solo">Solo</option>
                  <option value="Duo">Duo</option>
                  <option value="Squad">Squad</option>
                </select>
                <input required placeholder="Map (Bermuda)" value={tMap} onChange={(e) => setTMap(e.target.value)} className="h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 text-sm text-zinc-100" />
                <input type="number" min="0" placeholder="Prize Pool (INR)" value={tPrize} onChange={(e) => setTPrize(e.target.value)} className="h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 text-sm font-mono text-zinc-100" />
                <input type="number" min="0" placeholder="Per Kill Reward" value={tKill} onChange={(e) => setTKill(e.target.value)} className="h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 text-sm font-mono text-zinc-100" />
                <input type="number" min="2" max="100" placeholder="Max Slots" value={tMaxSlots} onChange={(e) => setTMaxSlots(e.target.value)} className="h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 text-sm font-mono text-zinc-100" />
                <input type="number" min="0" placeholder="Entry Fee (0 = Free)" value={tFee} onChange={(e) => setTFee(e.target.value)} className="h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 text-sm font-mono text-zinc-100" />
                <select value={tStatus} onChange={(e) => setTStatus(e.target.value as TournamentStatus)} className="h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 text-sm text-zinc-100">
                  <option value="Upcoming">Upcoming</option>
                  <option value="Draft">Draft</option>
                  <option value="Live">Live</option>
                  <option value="Completed">Completed</option>
                  <option value="Cancelled">Cancelled</option>
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-[#09090B] border border-orange-500/25">
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-orange-400">1st Prize (₹)</span>
                  <input
                    type="number"
                    min="0"
                    placeholder="e.g. 500"
                    value={tFirstPrize}
                    onChange={(e) => setTFirstPrize(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg bg-[#111115] border border-zinc-700 text-xs font-mono text-zinc-100"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-zinc-200">2nd Prize (₹)</span>
                  <input
                    type="number"
                    min="0"
                    placeholder="e.g. 250"
                    value={tSecondPrize}
                    onChange={(e) => setTSecondPrize(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg bg-[#111115] border border-zinc-700 text-xs font-mono text-zinc-100"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-amber-500">3rd Prize (₹ optional)</span>
                  <input
                    type="number"
                    min="0"
                    placeholder="e.g. 100"
                    value={tThirdPrize}
                    onChange={(e) => setTThirdPrize(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg bg-[#111115] border border-zinc-700 text-xs font-mono text-zinc-100"
                  />
                </label>
              </div>
              <div className="p-3.5 rounded-xl bg-[#09090B] border border-zinc-800/90 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A3FF12]">
                    <Clock className="w-3.5 h-3.5" />
                    Match Start Date &amp; Time (Sobai dekhte pabe kota theke chalu)
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {([
                      { id: 'plus1h', label: '+1h' },
                      { id: 'plus3h', label: '+3h' },
                      { id: 'today20', label: 'Today 8 PM' },
                      { id: 'today21', label: 'Today 9 PM' },
                      { id: 'tomorrow20', label: 'Tomorrow 8 PM' },
                    ] as const).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => applyTimePreset(p.id)}
                        className="px-2 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[10px] font-semibold text-zinc-200 cursor-pointer"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    required
                    type="datetime-local"
                    value={tStartTime}
                    onChange={(e) => setTStartTime(e.target.value)}
                    className="h-10 px-3 rounded-xl bg-[#111115] border border-zinc-700 focus:border-[#A3FF12] focus:outline-none text-xs font-mono text-zinc-100"
                  />
                  {tStartTime && (
                    <span className="text-xs text-zinc-400">
                      Players will see:{' '}
                      <strong className="text-[#A3FF12]">
                        Start: {formatMatchTime(tStartTime)}
                      </strong>
                    </span>
                  )}
                </div>
              </div>
              <textarea rows={2} value={tRules} onChange={(e) => setTRules(e.target.value)} className="w-full p-3 rounded-xl bg-[#09090B] border border-zinc-800 text-xs text-zinc-100" />
              <button type="submit" className="h-10 px-5 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer">
                <Plus className="w-4 h-4" />
                Publish Tournament
              </button>
            </form>

            <div className="space-y-2.5">
              {tournaments.map((t) => (
                <div key={t.id} className="bg-[#111115] border border-zinc-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-zinc-100 inline-flex items-center gap-1.5">
                      {t.featured && <Star className="w-3.5 h-3.5 text-orange-400 fill-orange-400" />}
                      {t.title}
                    </p>
                    <p className="text-xs text-zinc-400 tabular-nums">
                      <span className="text-amber-300 font-medium">{t.matchType || ((t.mode as string) === 'Clash Squad' ? 'Clash Squad' : 'Full Map')}</span> · {t.mode === 'Solo' || t.mode === 'Duo' || t.mode === 'Squad' ? t.mode : 'Squad'} · {t.mapName} · {t.status} · {t.filledSlots}/{t.maxSlots} slots · Entry {formatCurrency(t.entryFee)} · Prize {formatCurrency(t.prizePool)}
                    </p>
                    {((t.firstPrize ?? 0) > 0 || (t.secondPrize ?? 0) > 0 || (t.thirdPrize ?? 0) > 0) && (
                      <p className="text-[11px] text-orange-300 font-mono tabular-nums mt-0.5">
                        1st: {formatCurrency(t.firstPrize ?? 0)} · 2nd: {formatCurrency(t.secondPrize ?? 0)}
                        {(t.thirdPrize ?? 0) > 0 ? ` · 3rd: ${formatCurrency(t.thirdPrize ?? 0)}` : ''}
                      </p>
                    )}
                    <p className="text-[11px] text-[#A3FF12] inline-flex items-center gap-1 mt-0.5 tabular-nums">
                      <Clock className="w-3 h-3" />
                      Starts: {formatMatchTime(t.matchStartAt)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openKillTrackerFor(t.id)}
                      className="h-8 px-2.5 rounded-lg bg-[#A3FF12]/15 border border-[#A3FF12]/40 hover:bg-[#A3FF12]/25 text-xs font-semibold text-[#A3FF12] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Crosshair className="w-3.5 h-3.5" />
                      Kills
                    </button>
                    <button
                      type="button"
                      onClick={() => handleViewRoster(t)}
                      className="h-8 px-2.5 rounded-lg bg-orange-500/15 border border-orange-500/40 hover:bg-orange-500/25 text-xs font-semibold text-orange-300 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Users className="w-3.5 h-3.5" />
                      Players
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await updateDoc(doc(db, 'tournaments', t.id), {
                            featured: !t.featured,
                            updatedAt: serverTimestamp(),
                          });
                          await Promise.all([refresh(), onPlatformRefresh()]);
                          onNotify(t.featured ? 'Removed from Featured.' : 'Marked as Featured.', 'info');
                        } catch (err) {
                          onNotify(err instanceof Error ? err.message : 'Could not update featured status.', 'error');
                        }
                      }}
                      className={`h-8 px-2.5 rounded-lg text-xs cursor-pointer ${
                        t.featured ? 'bg-orange-500/20 text-orange-300' : 'bg-zinc-800 text-zinc-400 hover:text-zinc-100'
                      }`}
                    >
                      {t.featured ? 'Featured' : 'Feature'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingTournament({
                          ...t,
                          matchType: t.matchType || ((t.mode as string) === 'Clash Squad' ? 'Clash Squad' : 'Full Map'),
                          mode: t.mode === 'Solo' || t.mode === 'Duo' || t.mode === 'Squad' ? t.mode : 'Squad',
                        })
                      }
                      className="h-8 px-2.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Edit
                    </button>
                    <select
                      value={t.status}
                      onChange={async (e) => {
                        try {
                          await updateDoc(doc(db, 'tournaments', t.id), {
                            status: e.target.value,
                            updatedAt: serverTimestamp(),
                          });
                          await Promise.all([refresh(), onPlatformRefresh()]);
                        } catch (err) {
                          onNotify(err instanceof Error ? err.message : 'Could not update tournament status.', 'error');
                        }
                      }}
                      className="h-8 px-2 rounded-lg bg-[#09090B] border border-zinc-800 text-xs text-zinc-200"
                    >
                      {(['Draft', 'Upcoming', 'Live', 'Completed', 'Cancelled'] as const).map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                    {t.status !== 'Cancelled' && (
                      confirmRefundTourneyId === t.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={refundBusyId === t.id}
                            onClick={async () => {
                              setRefundBusyId(t.id);
                              try {
                                const res = await adminCancelAndRefundTournament(t);
                                setConfirmRefundTourneyId(null);
                                await Promise.all([refresh(), onPlatformRefresh()]);
                                onNotify(
                                  `Match cancelled. Auto-refunded ${res.refundedCount} player(s) (${formatCurrency(res.refundedTotal)}).`,
                                  'success'
                                );
                              } catch (err) {
                                onNotify(err instanceof Error ? err.message : 'Auto-refund failed.', 'error');
                              } finally {
                                setRefundBusyId(null);
                              }
                            }}
                            className="h-8 px-2.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            {refundBusyId === t.id ? 'Refunding...' : 'Confirm Refund'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmRefundTourneyId(null)}
                            className="h-8 px-2 rounded-lg bg-zinc-800 text-xs text-zinc-300 cursor-pointer"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmRefundTourneyId(t.id)}
                          className="h-8 px-2.5 rounded-lg bg-amber-500/15 border border-amber-500/40 hover:bg-amber-500/25 text-xs font-semibold text-amber-300 inline-flex items-center gap-1 cursor-pointer"
                          title="Cancel match & refund entry fees to all confirmed players"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Cancel &amp; Refund
                        </button>
                      )
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await deleteTournamentAdmin(t.id);
                          await Promise.all([refresh(), onPlatformRefresh()]);
                          onNotify('Tournament deleted.', 'info');
                        } catch (err) {
                          onNotify(err instanceof Error ? err.message : 'Could not delete tournament.', 'error');
                        }
                      }}
                      className="p-2 rounded-lg text-red-400 hover:bg-red-500/10 cursor-pointer"
                      aria-label="Delete tournament"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {section === 'rooms' && (
          <form onSubmit={handleSaveRoom} className="max-w-xl bg-[#111115] border border-zinc-800 rounded-2xl p-5 space-y-4">
            <h2 className="text-3xl font-display font-bold text-zinc-100">Room ID & Password Control</h2>
            <p className="text-xs text-zinc-400">
              Firestore enforces that only registered players can read these credentials, and only when Visibility is enabled.
            </p>
            <select value={roomTourneyId} onChange={(e) => setRoomTourneyId(e.target.value)} className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 text-sm text-zinc-100">
              {tournaments.map((t) => (
                <option key={t.id} value={t.id}>{t.title}</option>
              ))}
            </select>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input required placeholder="Room ID" value={roomId} onChange={(e) => setRoomId(e.target.value)} className="h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 text-sm font-mono text-zinc-100" />
              <input required placeholder="Room Password" value={roomPass} onChange={(e) => setRoomPass(e.target.value)} className="h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 text-sm font-mono text-zinc-100" />
            </div>
            <input placeholder="Optional note for lobby" value={roomNotes} onChange={(e) => setRoomNotes(e.target.value)} className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 text-xs text-zinc-100" />
            <label className="flex items-center gap-2 text-xs text-zinc-200 cursor-pointer">
              <input type="checkbox" checked={roomVisible} onChange={(e) => setRoomVisible(e.target.checked)} className="accent-[#A3FF12]" />
              Publish Room ID & Password and notify all confirmed players
            </label>
            <button type="submit" className="h-10 px-5 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-bold text-xs cursor-pointer">
              Save Room Credentials
            </button>
          </form>
        )}

        {section === 'payments' && (
          <AdminPaymentsPanel
            transactions={transactions}
            withdrawals={withdrawals}
            onRefresh={refresh}
            onNotify={onNotify}
          />
        )}

        {section === 'players' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-3xl font-display font-bold text-zinc-100">Players & Wallet Control</h2>
                <p className="text-xs text-zinc-400">View balances, credit/debit wallets with full audit trail, or suspend/ban accounts.</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  value={playerSearch}
                  onChange={(e) => setPlayerSearch(e.target.value)}
                  placeholder="Search name, email, IGN, or FF ID..."
                  className="h-9 px-3 w-64 rounded-xl bg-[#111115] border border-zinc-800 text-xs text-zinc-100"
                />
                <button
                  type="button"
                  onClick={() => {
                    downloadCsv(
                      `ff-adda-players-${new Date().toISOString().slice(0, 10)}.csv`,
                      ['FF Name', 'FF ID', 'Email', 'Matches', 'Kills', 'Wins', 'Won Prize (INR)', 'Avail Balance', 'Win Balance', 'Approved Deposits', 'Status'],
                      users.map((u) => {
                        const pub = profileByUid.get(u.uid);
                        const wal = walletByUid.get(u.uid);
                        const st = killsByUid.get(u.uid);
                        return [
                          pub?.ign || u.displayName,
                          pub?.freeFireUid || '',
                          u.email,
                          Math.max(pub?.matchesPlayed ?? 0, st?.matches ?? 0),
                          Math.max(pub?.totalKills ?? 0, st?.kills ?? 0),
                          Math.max(pub?.totalWins ?? 0, st?.wins ?? 0),
                          st?.wonPrize ?? 0,
                          wal?.availableBalance ?? 0,
                          wal?.winningBalance ?? 0,
                          approvedDepositByUid.get(u.uid) ?? 0,
                          u.accountStatus,
                        ];
                      })
                    );
                    onNotify('Exported players report (.csv).', 'success');
                  }}
                  className="h-9 px-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-[#A3FF12] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export CSV
                </button>
              </div>
            </div>
            <div className="bg-[#111115] border border-zinc-800 rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-zinc-800 text-zinc-500">
                    <tr>
                      <th className="py-3 px-4">Player &amp; FF ID</th>
                      <th className="py-3 px-4">Matches / Kills / Wins</th>
                      <th className="py-3 px-4">Email</th>
                      <th className="py-3 px-4">Balances (Avail / Win / Rsv)</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/70 tabular-nums">
                    {users
                      .filter((u) => {
                        const q = playerSearch.trim().toLowerCase();
                        const pub = profileByUid.get(u.uid);
                        return (
                          !q ||
                          (u.displayName || '').toLowerCase().includes(q) ||
                          (u.email || '').toLowerCase().includes(q) ||
                          (u.phone || '').toLowerCase().includes(q) ||
                          (pub?.ign || '').toLowerCase().includes(q) ||
                          (pub?.freeFireUid || '').includes(q)
                        );
                      })
                      .map((u) => {
                        const pub = profileByUid.get(u.uid);
                        const wal = walletByUid.get(u.uid);
                        const ign = pub?.ign || u.displayName;
                        const ffUid = pub?.freeFireUid || '—';
                        const lbStat = killsByUid.get(u.uid);
                        const displayKills = Math.max(pub?.totalKills ?? 0, lbStat?.kills ?? 0);
                        const displayMatches = Math.max(pub?.matchesPlayed ?? 0, lbStat?.matches ?? 0);
                        const displayWins = Math.max(pub?.totalWins ?? 0, lbStat?.wins ?? 0);
                        const displayWon = lbStat?.wonPrize ?? 0;
                        return (
                          <tr key={u.uid}>
                            <td className="py-3 px-4">
                              <p className="font-semibold text-zinc-100">{ign}</p>
                              <div className="flex items-center gap-1.5 mt-0.5">
                                <span className="text-[10px] font-mono text-[#A3FF12]">FF ID: {ffUid}</span>
                                {ffUid !== '—' && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      try {
                                        await navigator.clipboard.writeText(ffUid);
                                        setCopiedUid(ffUid);
                                        setTimeout(() => setCopiedUid(null), 1500);
                                      } catch {
                                        // ignore
                                      }
                                    }}
                                    className="text-zinc-500 hover:text-zinc-200 cursor-pointer"
                                    title="Copy FF ID"
                                  >
                                    {copiedUid === ffUid ? <Check className="w-3 h-3 text-[#A3FF12]" /> : <Copy className="w-3 h-3" />}
                                  </button>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap font-mono">
                              <span className="text-zinc-300">{displayMatches}m</span>
                              <span className="text-zinc-600"> · </span>
                              <span className="text-orange-400 font-bold">{displayKills}k</span>
                              <span className="text-zinc-600"> · </span>
                              <span className="text-[#A3FF12] font-bold">{displayWins}w</span>
                              {displayWon > 0 && (
                                <p className="text-[10px] text-zinc-400">Won: {formatCurrency(displayWon)}</p>
                              )}
                            </td>
                            <td className="py-3 px-4 text-zinc-400">{u.email}</td>
                            <td className="py-3 px-4 font-mono text-xs whitespace-nowrap">
                              <span className="text-zinc-100">{formatCurrency(wal?.availableBalance ?? 0)}</span>
                              <span className="text-zinc-600"> / </span>
                              <span className="text-[#A3FF12]">{formatCurrency(wal?.winningBalance ?? 0)}</span>
                              <span className="text-zinc-600"> / </span>
                              <span className="text-orange-400">{formatCurrency(wal?.reservedBalance ?? 0)}</span>
                            </td>
                            <td className={`py-3 px-4 capitalize font-medium ${u.accountStatus === 'active' ? 'text-[#A3FF12]' : 'text-red-400'}`}>
                              {u.accountStatus}
                            </td>
                            <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => {
                                  setAdjustTarget({ user: u, ign });
                                  setAdjAmount('20');
                                  setAdjDirection('credit');
                                  setAdjBucket('winningBalance');
                                  setAdjReason('Match win prize');
                                }}
                                className="px-2.5 py-1 rounded bg-[#A3FF12] hover:bg-[#b5ff3b] text-zinc-950 font-bold text-[11px] inline-flex items-center gap-0.5 cursor-pointer"
                              >
                                + Credit
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setAdjustTarget({ user: u, ign });
                                  setAdjAmount('20');
                                  setAdjDirection('debit');
                                  setAdjBucket(wal && wal.availableBalance <= 0 && wal.winningBalance > 0 ? 'winningBalance' : 'availableBalance');
                                  setAdjReason('Match loss debit');
                                }}
                                className="px-2.5 py-1 rounded bg-red-500/20 border border-red-500/40 hover:bg-red-500/30 text-red-300 font-bold text-[11px] inline-flex items-center gap-0.5 cursor-pointer"
                              >
                                - Debit
                              </button>
                              <button type="button" onClick={() => handleUserStatus(u, 'active')} className="px-2 py-1 rounded bg-zinc-800 text-[11px] text-[#A3FF12] cursor-pointer">Activate</button>
                              <button type="button" onClick={() => handleUserStatus(u, 'suspended')} className="px-2 py-1 rounded bg-zinc-800 text-[11px] text-orange-400 cursor-pointer">Suspend</button>
                              <button type="button" onClick={() => handleUserStatus(u, 'banned')} className="px-2 py-1 rounded bg-red-500/20 text-[11px] text-red-300 cursor-pointer">Ban</button>
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {section === 'results' && (
          <AdminKillTracker
            tournaments={tournaments}
            leaderboards={leaderboards}
            profiles={profiles}
            wallets={wallets}
            initialTournamentId={killTrackerTourneyId}
            onRefresh={refresh}
            onPlatformRefresh={onPlatformRefresh}
            onNotify={onNotify}
          />
        )}

        {section === 'reports' && (
          <AdminProfitReport
            transactions={transactions}
            withdrawals={withdrawals}
            leaderboards={leaderboards}
            referrals={referrals}
          />
        )}

        {section === 'promos' && (
          <AdminPromoBlacklistPanel onNotify={onNotify} />
        )}

        {section === 'quiz' && (
          <AdminQuizPanel
            config={config}
            onPlatformRefresh={onPlatformRefresh}
            onRefreshAdmin={refresh}
            onNotify={onNotify}
          />
        )}

        {section === 'broadcast' && (
          <AdminBroadcastPanel
            config={config}
            users={users}
            onRefresh={refresh}
            onPlatformRefresh={onPlatformRefresh}
            onNotify={onNotify}
          />
        )}



        {section === 'support' && (
          <div className="space-y-4">
            <h2 className="text-3xl font-display font-bold text-zinc-100">Support Tickets</h2>
            {tickets.length === 0 ? (
              <p className="text-xs text-zinc-500">No support requests yet.</p>
            ) : (
              tickets.map((t) => (
                <div key={t.id} className="bg-[#111115] border border-zinc-800 rounded-2xl p-4 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-zinc-100 text-sm">{t.subject} — {t.userIgn}</span>
                    <span className="text-orange-400 font-medium">{t.category} · {t.status}</span>
                  </div>
                  <p className="text-zinc-300 leading-relaxed">{t.message}</p>
                  {t.adminReply && (
                    <p className="text-[11px] text-[#A3FF12] bg-[#09090B] border border-zinc-800 rounded-lg px-3 py-2">
                      Previous reply: {t.adminReply}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-zinc-800">
                    <input
                      type="text"
                      value={replyDrafts[t.id] ?? ''}
                      onChange={(e) => setReplyDrafts((p) => ({ ...p, [t.id]: e.target.value }))}
                      placeholder="Write a custom reply to the player..."
                      className="flex-1 min-w-[200px] h-9 px-3 rounded-lg bg-[#09090B] border border-zinc-800 text-xs text-zinc-100"
                    />
                    <select
                      value={statusDrafts[t.id] ?? t.status}
                      onChange={(e) => setStatusDrafts((p) => ({ ...p, [t.id]: e.target.value as SupportRequest['status'] }))}
                      className="h-9 px-2.5 rounded-lg bg-[#09090B] border border-zinc-800 text-xs text-zinc-200"
                    >
                      {(['Open', 'In Progress', 'Resolved', 'Closed'] as const).map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const nextStatus = statusDrafts[t.id] ?? 'Resolved';
                          const replyText = (replyDrafts[t.id] || '').trim() || `Status updated to ${nextStatus} by Admin.`;
                          await updateDoc(doc(db, 'support_requests', t.id), {
                            status: nextStatus,
                            adminReply: replyText.slice(0, 1000),
                            updatedAt: serverTimestamp(),
                          });
                          await sendUserNotification(t.userId, `Support Update: ${nextStatus}`, `${t.subject}: ${replyText}`, 'announcement');
                          setReplyDrafts((p) => ({ ...p, [t.id]: '' }));
                          await refresh();
                          onNotify('Support reply sent.', 'success');
                        } catch (err) {
                          onNotify(err instanceof Error ? err.message : 'Could not send support reply.', 'error');
                        }
                      }}
                      className="h-9 px-3.5 rounded-lg bg-[#A3FF12] text-zinc-950 font-semibold cursor-pointer"
                    >
                      Send Reply
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {section === 'referrals' && (() => {
          const refEnabled = cfgDraft.referralEnabled ?? true;
          const refMinDep = Math.max(1, Number(cfgDraft.referralMinDeposit ?? REFERRAL_MIN_DEPOSIT) || REFERRAL_MIN_DEPOSIT);
          const refReward = Math.max(0, Number(cfgDraft.referralRewardAmount ?? 5) || 0);
          const refMaxCap = Math.max(0, Number(cfgDraft.referralMaxBonus ?? 500) || 0);
          const paidRefs = referrals.filter((r) => r.status === 'Paid');
          const pendingRefs = referrals.filter((r) => r.status === 'Pending');
          const totalPaidOut = paidRefs.reduce((s, r) => s + (Number(r.rewardAmount) || 0), 0);

          const saveRefSettings = async (override?: Partial<PlatformConfig>) => {
            const nextCfg: PlatformConfig = {
              ...cfgDraft,
              referralEnabled: override?.referralEnabled ?? refEnabled,
              referralRewardAmount: Math.max(0, Math.min(5000, Number(override?.referralRewardAmount ?? refReward) || 0)),
              referralMinDeposit: Math.max(1, Math.min(100000, Math.round(Number(override?.referralMinDeposit ?? refMinDep) || 20))),
              referralMaxBonus: Math.max(0, Math.min(100000, Math.round(Number(override?.referralMaxBonus ?? refMaxCap) || 0))),
            };
            setCfgDraft(nextCfg);
            try {
              await savePlatformConfig(nextCfg);
              await onPlatformRefresh();
              onNotify('Referral controller settings saved live!', 'success');
            } catch (err) {
              onNotify(err instanceof Error ? err.message : 'Failed to save referral settings.', 'error');
            }
          };

          return (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-3xl font-display font-bold text-zinc-100">Referral Controller &amp; Approvals</h2>
                  <p className="text-xs text-zinc-400">
                    Control ON/OFF status, reward per friend, minimum deposit &amp; &quot;Up to ₹{refMaxCap}&quot; display live.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void saveRefSettings({ referralEnabled: !refEnabled })}
                  className={`h-10 px-4 rounded-xl border text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors ${
                    refEnabled
                      ? 'bg-[#A3FF12]/15 border-[#A3FF12]/50 text-[#A3FF12]'
                      : 'bg-red-500/15 border-red-500/40 text-red-300'
                  }`}
                >
                  <span className={`w-2.5 h-2.5 rounded-full ${refEnabled ? 'bg-[#A3FF12]' : 'bg-red-400'}`} />
                  {refEnabled ? 'Referrals ON' : 'Referrals PAUSED'}
                </button>
              </div>

              {/* Referral Stats */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-[#111115] border border-zinc-800 rounded-xl p-3.5">
                  <p className="text-[10px] text-zinc-500 uppercase">Total Referrals</p>
                  <p className="text-2xl font-display font-bold text-zinc-100 tabular-nums">{referrals.length}</p>
                </div>
                <div className="bg-[#111115] border border-amber-500/25 rounded-xl p-3.5">
                  <p className="text-[10px] text-amber-400 uppercase">Pending</p>
                  <p className="text-2xl font-display font-bold text-amber-300 tabular-nums">{pendingRefs.length}</p>
                </div>
                <div className="bg-[#111115] border border-[#A3FF12]/25 rounded-xl p-3.5">
                  <p className="text-[10px] text-[#A3FF12] uppercase">Paid</p>
                  <p className="text-2xl font-display font-bold text-[#A3FF12] tabular-nums">{paidRefs.length}</p>
                </div>
                <div className="bg-[#111115] border border-orange-500/25 rounded-xl p-3.5">
                  <p className="text-[10px] text-orange-400 uppercase">Total Paid Out</p>
                  <p className="text-2xl font-display font-bold text-orange-400 tabular-nums">{formatCurrency(totalPaidOut)}</p>
                </div>
              </div>

              {/* Live Referral Controller Card */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void saveRefSettings();
                }}
                className="bg-[#111115] border border-orange-500/35 rounded-2xl p-5 space-y-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs text-zinc-400">Reward Per Friend (₹)</span>
                    <input
                      type="number"
                      min="0"
                      max="5000"
                      value={cfgDraft.referralRewardAmount}
                      onChange={(e) =>
                        setCfgDraft({ ...cfgDraft, referralRewardAmount: Number(e.target.value) })
                      }
                      className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-[#A3FF12] focus:outline-none font-mono text-sm text-[#A3FF12]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs text-zinc-400">Min Deposit Required (₹)</span>
                    <input
                      type="number"
                      min="1"
                      max="100000"
                      value={cfgDraft.referralMinDeposit ?? REFERRAL_MIN_DEPOSIT}
                      onChange={(e) =>
                        setCfgDraft({ ...cfgDraft, referralMinDeposit: Number(e.target.value) })
                      }
                      className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none font-mono text-sm text-zinc-100"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs text-zinc-400">Display &quot;Up to ₹&quot; Cap</span>
                    <input
                      type="number"
                      min="0"
                      max="100000"
                      value={cfgDraft.referralMaxBonus ?? 500}
                      onChange={(e) =>
                        setCfgDraft({ ...cfgDraft, referralMaxBonus: Number(e.target.value) })
                      }
                      className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none font-mono text-sm text-orange-400"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="text-zinc-500">Quick reward:</span>
                    {[5, 10, 20, 50].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setCfgDraft({ ...cfgDraft, referralRewardAmount: amt })}
                        className={`px-2.5 py-1 rounded-lg border font-mono cursor-pointer ${
                          refReward === amt
                            ? 'bg-orange-500/20 border-orange-500/50 text-orange-300 font-bold'
                            : 'bg-[#09090B] border-zinc-800 text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        ₹{amt}
                      </button>
                    ))}
                  </div>

                  <button
                    type="submit"
                    className="h-10 px-5 rounded-xl bg-[#A3FF12] hover:bg-[#b5ff3b] text-zinc-950 font-bold text-xs cursor-pointer"
                  >
                    Save Referral Settings
                  </button>
                </div>

                <div className="rounded-xl bg-orange-500/10 border border-orange-500/30 px-3.5 py-2.5 text-xs text-orange-200 leading-relaxed">
                  <strong>Active Rule:</strong> Players see <strong>&quot;Earn Up to {formatCurrency(refMaxCap)}&quot;</strong>. When a referred friend completes an approved deposit of <strong>{formatCurrency(refMinDep)}+</strong>, the referrer automatically receives <strong>{formatCurrency(refReward)}</strong> (1-time per friend).
                </div>
              </form>

              {referrals.length === 0 ? (
                <p className="text-xs text-zinc-500">No referrals recorded yet.</p>
              ) : (
                referrals.map((r) => {
                  const depTotal = approvedDepositByUid.get(r.referredId) || 0;
                  const eligible = depTotal >= refMinDep;
                  return (
                    <div key={r.id} className="bg-[#111115] border border-zinc-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="space-y-1">
                        <p className="text-zinc-100">
                          <strong>{r.referredIgn}</strong> used code{' '}
                          <strong className="font-mono text-[#A3FF12]">{r.referralCode}</strong> · Reward:{' '}
                          <strong className="font-mono">{formatCurrency(r.rewardAmount)}</strong> (1-Time)
                        </p>
                        <p className="text-[11px] text-zinc-400">
                          Approved Deposits: <span className="font-mono text-zinc-200">{formatCurrency(depTotal)}</span>{' '}
                          ·{' '}
                          {r.status === 'Paid' ? (
                            <span className="text-[#A3FF12] font-semibold">Paid (1-Time Complete)</span>
                          ) : r.status === 'Rejected' ? (
                            <span className="text-red-400 font-semibold">Rejected</span>
                          ) : eligible ? (
                            <span className="text-[#A3FF12] font-semibold">Eligible (₹{refMinDep}+ deposited)</span>
                          ) : (
                            <span className="text-amber-300">Waiting for ₹{refMinDep}+ deposit</span>
                          )}
                        </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={r.status === 'Paid' || r.status === 'Approved'}
                        onClick={async () => {
                          try {
                            await adminApproveReferralWithCredit(r);
                            await refresh();
                            onNotify(`Credited ${formatCurrency(r.rewardAmount)} referral reward (1-time).`, 'success');
                          } catch (err) {
                            onNotify(err instanceof Error ? err.message : 'Referral credit failed.', 'error');
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#A3FF12] text-zinc-950 font-semibold disabled:opacity-40 cursor-pointer"
                      >
                        Approve &amp; Credit
                      </button>
                      <button
                        type="button"
                        disabled={r.status === 'Paid' || r.status === 'Rejected'}
                        onClick={async () => {
                          try {
                            await updateDoc(doc(db, 'referrals', r.id), { status: 'Rejected' });
                            await refresh();
                            onNotify('Referral rejected.', 'info');
                          } catch (err) {
                            onNotify(err instanceof Error ? err.message : 'Could not reject referral.', 'error');
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-red-500/20 text-red-300 disabled:opacity-40 cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                );
              })
            )}
            </div>
          );
        })()}

        {section === 'ai' && (
          <div className="space-y-4">
            <h2 className="text-3xl font-display font-bold text-zinc-100">Admin AI Analytics</h2>
            <p className="text-xs text-zinc-400">
              Admin-authenticated server route. AI never approves payments or modifies balances.
            </p>
            <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-5 space-y-3">
              <textarea
                rows={3}
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                className="w-full p-3 rounded-xl bg-[#09090B] border border-zinc-800 text-xs text-zinc-100"
              />
              <button type="button" disabled={aiBusy} onClick={handleRunAdminAi} className="h-10 px-5 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-bold text-xs cursor-pointer">
                {aiBusy ? 'Analyzing...' : 'Run AI Analysis'}
              </button>
              {aiOutput && (
                <div className="p-4 rounded-xl bg-[#09090B] border border-zinc-800 text-xs text-zinc-200 leading-relaxed whitespace-pre-line">
                  {aiOutput}
                </div>
              )}
            </div>
          </div>
        )}

        {section === 'security' && (
          <AdminSecurityCenter
            reports={securityReports}
            auditLogs={auditLogs}
            aiConfigured={aiConfigured}
            onRefresh={refresh}
            onNotify={onNotify}
          />
        )}

        {section === 'settings' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const normalizedBonus = Math.max(
                  0,
                  Math.min(500, Math.round(Number(cfgDraft.signupBonusAmount ?? 10) || 0))
                );
                await savePlatformConfig({
                  ...cfgDraft,
                  signupBonusEnabled: cfgDraft.signupBonusEnabled ?? true,
                  signupBonusAmount: normalizedBonus,
                  upiId: (cfgDraft.upiId || DEFAULT_UPI_ID).trim(),
                  upiPayeeName: (cfgDraft.upiPayeeName || DEFAULT_UPI_PAYEE).trim(),
                  depositNote: (cfgDraft.depositNote || DEFAULT_DEPOSIT_NOTE).trim(),
                });
                await onPlatformRefresh();
                onNotify('UPI, QR, Signup Bonus & Platform settings saved live.', 'success');
              } catch (err) {
                onNotify(err instanceof Error ? err.message : 'Failed to save configuration.', 'error');
              }
            }}
            className="max-w-2xl bg-[#111115] border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-5"
          >
            <div>
              <h2 className="text-3xl font-display font-bold text-zinc-100">UPI, QR & Site Settings</h2>
              <p className="text-xs text-zinc-400">Changes apply immediately across the Wallet and Deposit page for all players.</p>
            </div>

            {/* UPI & QR Controls */}
            <div className="p-4 rounded-xl bg-[#09090B] border border-orange-500/30 space-y-4">
              <p className="text-xs font-semibold text-orange-400 uppercase tracking-wider">UPI Deposit & Withdrawal Controls</p>

              <label className="flex items-center gap-2.5 text-sm font-medium text-zinc-100 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cfgDraft.livePaymentsEnabled ?? true}
                  onChange={(e) => setCfgDraft({ ...cfgDraft, livePaymentsEnabled: e.target.checked })}
                  className="accent-[#A3FF12] w-4 h-4"
                />
                Enable Live UPI Deposits & Withdrawals
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs text-zinc-400">Your UPI ID</span>
                  <input
                    required
                    value={cfgDraft.upiId ?? DEFAULT_UPI_ID}
                    onChange={(e) => setCfgDraft({ ...cfgDraft, upiId: e.target.value })}
                    placeholder="cricsamrat202-5@okicici"
                    className="w-full h-10 px-3 rounded-xl bg-[#111115] border border-zinc-800 font-mono text-sm text-zinc-100"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs text-zinc-400">Payee Display Name</span>
                  <input
                    value={cfgDraft.upiPayeeName ?? DEFAULT_UPI_PAYEE}
                    onChange={(e) => setCfgDraft({ ...cfgDraft, upiPayeeName: e.target.value })}
                    placeholder="FF ADDA"
                    className="w-full h-10 px-3 rounded-xl bg-[#111115] border border-zinc-800 text-sm text-zinc-100"
                  />
                </label>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs text-zinc-400">Min Deposit (₹)</span>
                  <input
                    type="number"
                    min="1"
                    value={cfgDraft.minDeposit ?? 10}
                    onChange={(e) => setCfgDraft({ ...cfgDraft, minDeposit: Number(e.target.value) })}
                    className="w-full h-10 px-3 rounded-xl bg-[#111115] border border-zinc-800 font-mono text-sm text-zinc-100"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs text-zinc-400">Max Deposit (₹)</span>
                  <input
                    type="number"
                    min="10"
                    value={cfgDraft.maxDeposit ?? 50000}
                    onChange={(e) => setCfgDraft({ ...cfgDraft, maxDeposit: Number(e.target.value) })}
                    className="w-full h-10 px-3 rounded-xl bg-[#111115] border border-zinc-800 font-mono text-sm text-zinc-100"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs text-zinc-400">Min Withdraw (₹)</span>
                  <input
                    type="number"
                    min="1"
                    value={cfgDraft.minWithdrawal ?? 50}
                    onChange={(e) => setCfgDraft({ ...cfgDraft, minWithdrawal: Number(e.target.value) })}
                    className="w-full h-10 px-3 rounded-xl bg-[#111115] border border-zinc-800 font-mono text-sm text-zinc-100"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs text-zinc-400">Deposit Instruction Note</span>
                <textarea
                  rows={2}
                  value={cfgDraft.depositNote ?? DEFAULT_DEPOSIT_NOTE}
                  onChange={(e) => setCfgDraft({ ...cfgDraft, depositNote: e.target.value })}
                  className="w-full p-3 rounded-xl bg-[#111115] border border-zinc-800 text-xs text-zinc-100"
                />
              </label>

              {/* Custom QR Image Upload */}
              <div className="space-y-2">
                <span className="text-xs text-zinc-400 block">
                  Custom QR Scanner Image (Optional — if empty, an automatic scannable QR is generated for your UPI ID)
                </span>
                {cfgDraft.customQrUrl ? (
                  <div className="flex items-center gap-3 p-3 rounded-xl bg-[#111115] border border-zinc-800">
                    <img
                      src={cfgDraft.customQrUrl}
                      alt="Custom QR preview"
                      className="w-20 h-20 rounded-lg object-contain bg-white p-1"
                    />
                    <div className="flex-1 text-xs text-zinc-300">
                      Custom QR scanner image active.
                    </div>
                    <button
                      type="button"
                      onClick={() => setCfgDraft({ ...cfgDraft, customQrUrl: '' })}
                      className="h-8 px-3 rounded-lg bg-red-500/20 text-red-300 text-xs cursor-pointer"
                    >
                      Use Auto QR
                    </button>
                  </div>
                ) : (
                  <label className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-200 cursor-pointer">
                    <Upload className="w-4 h-4 text-orange-400" />
                    {uploadingQr ? 'Uploading...' : 'Upload Custom QR Photo'}
                    <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleQrUpload} className="hidden" />
                  </label>
                )}
              </div>
            </div>

            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="text-xs text-zinc-400">Admin Telegram Help Group Link (no phone number shown)</span>
                <input
                  value={cfgDraft.whatsappNumber}
                  onChange={(e) => setCfgDraft({ ...cfgDraft, whatsappNumber: e.target.value })}
                  placeholder="https://t.me/+wQpxcB9pR0YxOGI1"
                  className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 font-mono text-xs text-zinc-100"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-zinc-400">Default Telegram Help Message</span>
                <textarea rows={2} value={cfgDraft.whatsappDefaultMessage} onChange={(e) => setCfgDraft({ ...cfgDraft, whatsappDefaultMessage: e.target.value })} className="w-full p-3 rounded-xl bg-[#09090B] border border-zinc-800 text-xs text-zinc-100" />
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-zinc-400">Referral Reward Amount (INR — auto-paid 1-time on ₹{REFERRAL_MIN_DEPOSIT}+ approved deposit)</span>
                <input type="number" min="0" value={cfgDraft.referralRewardAmount} onChange={(e) => setCfgDraft({ ...cfgDraft, referralRewardAmount: Number(e.target.value) })} className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 font-mono text-sm text-zinc-100" />
              </label>
            </div>

            {/* Signup Bonus Controls */}
            <div className="p-4 rounded-xl bg-[#09090B] border border-[#A3FF12]/35 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#A3FF12] uppercase tracking-wider flex items-center gap-1.5">
                  <Gift className="w-4 h-4" />
                  Automatic Signup Bonus Control
                </p>
                <span className="text-[11px] font-mono text-zinc-300">
                  Live:{' '}
                  <strong className="text-[#A3FF12]">
                    {cfgDraft.signupBonusEnabled === false
                      ? 'OFF (₹0)'
                      : `₹${Math.max(0, Math.min(500, Math.round(Number(cfgDraft.signupBonusAmount ?? 10) || 0)))}`}
                  </strong>
                </span>
              </div>

              <label className="flex items-center gap-2.5 text-sm font-medium text-zinc-100 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cfgDraft.signupBonusEnabled ?? true}
                  onChange={(e) => setCfgDraft({ ...cfgDraft, signupBonusEnabled: e.target.checked })}
                  className="accent-[#A3FF12] w-4 h-4"
                />
                Enable Automatic Signup Bonus (direct to Deposit wallet, no approval needed)
              </label>

              <div className="space-y-2">
                <label className="block space-y-1">
                  <span className="text-xs text-zinc-400">Signup Bonus Amount (INR, 0 to 500)</span>
                  <input
                    type="number"
                    min="0"
                    max="500"
                    step="1"
                    disabled={cfgDraft.signupBonusEnabled === false}
                    value={cfgDraft.signupBonusAmount ?? 10}
                    onChange={(e) =>
                      setCfgDraft({
                        ...cfgDraft,
                        signupBonusAmount: Math.max(0, Math.min(500, Number(e.target.value) || 0)),
                      })
                    }
                    className="w-full h-10 px-3 rounded-xl bg-[#111115] border border-zinc-800 font-mono text-sm text-zinc-100 disabled:opacity-50"
                  />
                </label>

                <div className="flex flex-wrap gap-1.5">
                  {[0, 5, 10, 20, 50, 100].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() =>
                        setCfgDraft({
                          ...cfgDraft,
                          signupBonusEnabled: amt > 0,
                          signupBonusAmount: amt,
                        })
                      }
                      className={`h-8 px-3 rounded-lg text-xs font-mono font-semibold border cursor-pointer transition-colors ${
                        (cfgDraft.signupBonusEnabled === false && amt === 0) ||
                        (cfgDraft.signupBonusEnabled !== false && (cfgDraft.signupBonusAmount ?? 10) === amt)
                          ? 'bg-[#A3FF12] text-zinc-950 border-[#A3FF12]'
                          : 'bg-[#111115] text-zinc-300 border-zinc-800 hover:border-[#A3FF12]/50'
                      }`}
                    >
                      {amt === 0 ? 'OFF (₹0)' : `₹${amt}`}
                    </button>
                  ))}
                </div>

                <p className="text-[11px] text-zinc-400">
                  {cfgDraft.signupBonusEnabled === false || (cfgDraft.signupBonusAmount ?? 10) <= 0
                    ? 'Signup bonus is currently OFF. New users start with ₹0.'
                    : `Every new user immediately gets ₹${Math.max(0, Math.min(500, Math.round(Number(cfgDraft.signupBonusAmount ?? 10) || 0)))} in their Deposit wallet on signup — 1-time only, zero admin approval required.`}
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-zinc-800 space-y-2 text-xs text-zinc-300">
              <p className="font-semibold text-zinc-100">Tournament Feature Toggles</p>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={cfgDraft.paidTournamentsEnabled} onChange={(e) => setCfgDraft({ ...cfgDraft, paidTournamentsEnabled: e.target.checked })} className="accent-orange-500" />
                Enable Paid Tournament Entries
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={cfgDraft.cashPrizesEnabled} onChange={(e) => setCfgDraft({ ...cfgDraft, cashPrizesEnabled: e.target.checked })} className="accent-orange-500" />
                Enable Cash Prizes
              </label>
            </div>
            <button type="submit" className="h-11 px-6 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-bold text-sm cursor-pointer">
              Save Configuration
            </button>
          </form>
        )}

        {section === 'settings' && (
          <AdminPasswordSettingsCard onNotify={onNotify} />
        )}

        {section === 'admins' && (
          <AdminTeamPanel
            admins={admins}
            users={users}
            profiles={profiles}
            onRefresh={refresh}
            onNotify={onNotify}
          />
        )}
        </ErrorBoundary>
      </main>

      {/* Edit Tournament Modal */}
      {editingTournament && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setEditingTournament(null)}>
          <form onSubmit={handleSaveEditTournament} onClick={(e) => e.stopPropagation()} className="max-w-lg w-full bg-[#111115] border border-zinc-700 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-display font-bold text-zinc-100">Edit Tournament</h3>
              <button type="button" onClick={() => setEditingTournament(null)} className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <input required value={editingTournament.title} onChange={(e) => setEditingTournament({ ...editingTournament, title: e.target.value })} className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 text-sm text-zinc-100" />
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[10px] font-semibold text-amber-300">Match Type</span>
                <select value={editingTournament.matchType || 'Full Map'} onChange={(e) => setEditingTournament({ ...editingTournament, matchType: e.target.value as TournamentMatchType })} className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-amber-500/40 text-xs text-amber-200">
                  <option value="Full Map">Full Map</option>
                  <option value="Clash Squad">Clash Squad</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[10px] font-semibold text-zinc-400">Team Mode</span>
                <select value={editingTournament.mode} onChange={(e) => setEditingTournament({ ...editingTournament, mode: e.target.value as TournamentMode })} className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 text-xs text-zinc-100">
                  <option value="Solo">Solo</option>
                  <option value="Duo">Duo</option>
                  <option value="Squad">Squad</option>
                </select>
              </label>
              <input value={editingTournament.mapName} onChange={(e) => setEditingTournament({ ...editingTournament, mapName: e.target.value })} placeholder="Map" className="h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 text-xs text-zinc-100 col-span-2" />
              <input type="number" min="0" value={editingTournament.prizePool} onChange={(e) => setEditingTournament({ ...editingTournament, prizePool: Number(e.target.value) })} placeholder="Prize Pool" className="h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 text-xs font-mono text-zinc-100" />
              <input type="number" min="0" value={editingTournament.entryFee} onChange={(e) => setEditingTournament({ ...editingTournament, entryFee: Number(e.target.value) })} placeholder="Entry Fee" className="h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 text-xs font-mono text-zinc-100" />
              <input type="number" min="0" value={editingTournament.perKillReward} onChange={(e) => setEditingTournament({ ...editingTournament, perKillReward: Number(e.target.value) })} placeholder="Per Kill" className="h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 text-xs font-mono text-zinc-100" />
              <input type="number" min="2" max="100" value={editingTournament.maxSlots} onChange={(e) => setEditingTournament({ ...editingTournament, maxSlots: Number(e.target.value) })} placeholder="Max Slots" className="h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 text-xs font-mono text-zinc-100" />
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <label className="space-y-1">
                <span className="text-[10px] font-semibold text-orange-400">1st Prize (₹)</span>
                <input
                  type="number"
                  min="0"
                  value={editingTournament.firstPrize ?? 0}
                  onChange={(e) => setEditingTournament({ ...editingTournament, firstPrize: Number(e.target.value) })}
                  className="w-full h-9 px-2.5 rounded-lg bg-[#09090B] border border-zinc-800 text-xs font-mono text-zinc-100"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] font-semibold text-zinc-200">2nd Prize (₹)</span>
                <input
                  type="number"
                  min="0"
                  value={editingTournament.secondPrize ?? 0}
                  onChange={(e) => setEditingTournament({ ...editingTournament, secondPrize: Number(e.target.value) })}
                  className="w-full h-9 px-2.5 rounded-lg bg-[#09090B] border border-zinc-800 text-xs font-mono text-zinc-100"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] font-semibold text-amber-500">3rd Prize (₹)</span>
                <input
                  type="number"
                  min="0"
                  value={editingTournament.thirdPrize ?? 0}
                  onChange={(e) => setEditingTournament({ ...editingTournament, thirdPrize: Number(e.target.value) })}
                  className="w-full h-9 px-2.5 rounded-lg bg-[#09090B] border border-zinc-800 text-xs font-mono text-zinc-100"
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-[#A3FF12] inline-flex items-center gap-1">
                <Clock className="w-3 h-3" />
                Match Start Date &amp; Time
              </span>
              <input
                type="datetime-local"
                value={toLocalDateTimeInput(editingTournament.matchStartAt)}
                onChange={(e) => {
                  if (!e.target.value) return;
                  const next = new Date(e.target.value);
                  if (!Number.isNaN(next.getTime())) {
                    setEditingTournament({ ...editingTournament, matchStartAt: next.toISOString() });
                  }
                }}
                className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 text-xs font-mono text-zinc-100"
              />
            </label>
            <textarea rows={3} value={editingTournament.rules} onChange={(e) => setEditingTournament({ ...editingTournament, rules: e.target.value })} className="w-full p-3 rounded-xl bg-[#09090B] border border-zinc-800 text-xs text-zinc-100" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditingTournament(null)} className="h-9 px-4 rounded-xl bg-zinc-800 text-xs text-zinc-200 cursor-pointer">Cancel</button>
              <button type="submit" className="h-9 px-4 rounded-xl bg-orange-500 text-zinc-950 font-bold text-xs cursor-pointer">Save Changes</button>
            </div>
          </form>
        </div>
      )}

      {/* Per-Tournament Player List Modal (Credit / Debit / Suspend / Ban) */}
      {rosterModal && (() => {
        const rq = rosterSearch.trim().toLowerCase();
        const visibleItems = rosterModal.items.filter((r) => {
          if (!rq) return true;
          return (
            (r.ign || '').toLowerCase().includes(rq) ||
            (r.freeFireUid || '').includes(rq) ||
            (r.teamName || '').toLowerCase().includes(rq) ||
            String(r.slotNumber || '').includes(rq)
          );
        });
        return (
          <div
            className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
            onClick={() => setRosterModal(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="max-w-3xl w-full bg-[#111115] border border-zinc-700 rounded-2xl p-4 sm:p-5 space-y-3 max-h-[85vh] overflow-y-auto"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-xl sm:text-2xl font-display font-bold text-zinc-100">
                    {rosterModal.title} — Players ({rosterModal.items.length})
                  </h3>
                  <p className="text-[11px] text-zinc-400">
                    Credit, Debit, Suspend, or Ban players directly from this tournament list.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRosterModal(null)}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <input
                  value={rosterSearch}
                  onChange={(e) => setRosterSearch(e.target.value)}
                  placeholder="Search slot #, FF Name, FF ID, or team..."
                  className="h-9 px-3 flex-1 min-w-[200px] rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-xs text-zinc-100"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      downloadCsv(
                        `ff-adda-players-${rosterModal.id}.csv`,
                        ['Slot', 'FF Name', 'FF ID', 'Team', 'Reg Status', 'Deposit Bal', 'Winning Bal', 'Account Status'],
                        rosterModal.items.map((r) => {
                          const wal = walletByUid.get(r.userId);
                          const usr = userByUid.get(r.userId);
                          const pub = profileByUid.get(r.userId);
                          return [
                            r.slotNumber,
                            r.ign,
                            r.freeFireUid,
                            r.teamName || '',
                            r.status,
                            wal?.availableBalance ?? 0,
                            wal?.winningBalance ?? 0,
                            usr?.accountStatus || pub?.accountStatus || 'active',
                          ];
                        })
                      );
                      onNotify('Tournament player list exported as CSV.', 'success');
                    }}
                    className="h-9 px-3 rounded-xl bg-zinc-900 border border-zinc-700 hover:border-zinc-500 text-xs text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const tId = rosterModal.id;
                      setRosterModal(null);
                      openKillTrackerFor(tId);
                    }}
                    className="h-9 px-3 rounded-xl bg-[#A3FF12] text-zinc-950 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Crosshair className="w-3.5 h-3.5" />
                    Log Kills
                  </button>
                </div>
              </div>

              {visibleItems.length === 0 ? (
                <p className="text-xs text-zinc-500 py-6 text-center">
                  {rosterModal.items.length === 0
                    ? 'No registered players in this tournament yet.'
                    : 'No matching players found.'}
                </p>
              ) : (
                <div className="divide-y divide-zinc-800/80 text-xs">
                  {visibleItems.map((r) => {
                    const wal = walletByUid.get(r.userId);
                    const pub = profileByUid.get(r.userId);
                    const usr = userByUid.get(r.userId);
                    const acctStatus = usr?.accountStatus || pub?.accountStatus || 'active';
                    const targetUser: PrivateUser = usr || {
                      uid: r.userId,
                      displayName: r.ign || 'Player',
                      email: '',
                      role: 'player',
                      accountStatus: acctStatus,
                    };
                    const isSuspended = acctStatus === 'suspended';
                    const isBanned = acctStatus === 'banned';
                    const confirmingBan = rosterConfirmBanUid === r.userId;

                    return (
                      <div
                        key={r.id || r.userId}
                        className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300">
                              Slot #{r.slotNumber}
                            </span>
                            <p className="font-semibold text-zinc-100 truncate">{r.ign}</p>
                            <span
                              className={`text-[10px] font-semibold capitalize px-1.5 py-0.5 rounded ${
                                acctStatus === 'active'
                                  ? 'bg-[#A3FF12]/10 text-[#A3FF12]'
                                  : isSuspended
                                    ? 'bg-orange-500/15 text-orange-400'
                                    : 'bg-red-500/15 text-red-400'
                              }`}
                            >
                              {acctStatus}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
                            <span className="font-mono text-[#A3FF12]">FF ID: {r.freeFireUid}</span>
                            {r.teamName && (
                              <span className="text-orange-300 font-medium">Team: {r.teamName}</span>
                            )}
                            {r.teammates && r.teammates.length > 0 && (
                              <span className="text-zinc-400 font-mono text-[10px]">
                                Squad: {r.teammates.map((m) => `${m.ign || 'P'}${m.freeFireUid ? `(${m.freeFireUid})` : ''}`).join(', ')}
                              </span>
                            )}
                            {r.freeFireUid && (
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await navigator.clipboard.writeText(r.freeFireUid);
                                    onNotify(`Copied FF ID: ${r.freeFireUid}`, 'success');
                                  } catch {
                                    onNotify('Could not copy FF ID.', 'info');
                                  }
                                }}
                                className="text-zinc-500 hover:text-zinc-200 cursor-pointer"
                                title="Copy FF ID"
                              >
                                <Copy className="w-3 h-3" />
                              </button>
                            )}
                            {r.teamName && <span className="text-zinc-400">· Team: {r.teamName}</span>}
                            <span className="text-zinc-500">· Reg: {r.status}</span>
                          </div>
                          <p className="text-[11px] font-mono tabular-nums text-zinc-300">
                            Dep: <span className="text-zinc-100 font-semibold">{formatCurrency(wal?.availableBalance ?? 0)}</span>
                            <span className="mx-1.5 text-zinc-600">·</span>
                            Win: <span className="text-[#A3FF12] font-semibold">{formatCurrency(wal?.winningBalance ?? 0)}</span>
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setAdjustTarget({ user: targetUser, ign: r.ign || targetUser.displayName });
                              setAdjDirection('credit');
                              setAdjBucket('winningBalance');
                              setAdjAmount('20');
                              setAdjReason(`${rosterModal.title} credit`);
                            }}
                            className="h-8 px-2.5 rounded-lg bg-[#A3FF12]/15 border border-[#A3FF12]/40 hover:bg-[#A3FF12]/25 text-[11px] font-semibold text-[#A3FF12] cursor-pointer"
                          >
                            + Credit
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setAdjustTarget({ user: targetUser, ign: r.ign || targetUser.displayName });
                              setAdjDirection('debit');
                              setAdjBucket('availableBalance');
                              setAdjAmount('10');
                              setAdjReason(`${rosterModal.title} debit`);
                            }}
                            className="h-8 px-2.5 rounded-lg bg-red-500/15 border border-red-500/40 hover:bg-red-500/25 text-[11px] font-semibold text-red-300 cursor-pointer"
                          >
                            - Debit
                          </button>

                          {!isBanned && (
                            <button
                              type="button"
                              onClick={() => void handleUserStatus(targetUser, isSuspended ? 'active' : 'suspended')}
                              className="h-8 px-2.5 rounded-lg bg-zinc-800 border border-orange-500/35 hover:bg-zinc-700 text-[11px] font-semibold text-orange-400 cursor-pointer"
                            >
                              {isSuspended ? 'Unsuspend' : 'Suspend'}
                            </button>
                          )}

                          {confirmingBan ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={async () => {
                                  setRosterConfirmBanUid(null);
                                  await handleUserStatus(targetUser, 'banned');
                                }}
                                className="h-8 px-2.5 rounded-lg bg-red-600 hover:bg-red-500 text-[11px] font-bold text-white cursor-pointer"
                              >
                                Confirm Ban
                              </button>
                              <button
                                type="button"
                                onClick={() => setRosterConfirmBanUid(null)}
                                className="h-8 px-2 rounded-lg bg-zinc-800 text-[11px] text-zinc-300 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                if (isBanned) {
                                  void handleUserStatus(targetUser, 'active');
                                } else {
                                  setRosterConfirmBanUid(r.userId);
                                }
                              }}
                              className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                                isBanned
                                  ? 'bg-[#A3FF12]/15 border border-[#A3FF12]/40 text-[#A3FF12]'
                                  : 'bg-red-500/20 border border-red-500/30 hover:bg-red-500/30 text-red-300'
                              }`}
                            >
                              {isBanned ? 'Unban' : 'Ban'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Adjust Player Wallet Modal */}
      {adjustTarget && (() => {
        const wal = walletByUid.get(adjustTarget.user.uid);
        const curBal = Number(wal ? wal[adjBucket] || 0 : 0);
        const amtNum = Number(adjAmount) || 0;
        const nextBal = adjDirection === 'credit' ? curBal + Math.max(0, amtNum) : curBal - Math.max(0, amtNum);
        return (
          <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setAdjustTarget(null)}>
            <form onSubmit={handleWalletAdjustSubmit} onClick={(e) => e.stopPropagation()} className="max-w-md w-full bg-[#111115] border border-zinc-700 rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xl font-display font-bold text-zinc-100">Easy Wallet Credit / Debit</h3>
                  <p className="text-xs text-zinc-400">{adjustTarget.ign} ({adjustTarget.user.email})</p>
                </div>
                <button type="button" onClick={() => setAdjustTarget(null)} className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 cursor-pointer"><X className="w-4 h-4" /></button>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs tabular-nums">
                <button
                  type="button"
                  onClick={() => setAdjBucket('availableBalance')}
                  className={`p-3 rounded-xl border text-left cursor-pointer ${adjBucket === 'availableBalance' ? 'bg-zinc-900 border-orange-500 text-zinc-100' : 'bg-[#09090B] border-zinc-800 text-zinc-400'}`}
                >
                  <p className="text-[10px]">Deposit (Available)</p>
                  <p className="font-mono font-bold text-base mt-0.5">{formatCurrency(wal?.availableBalance ?? 0)}</p>
                </button>
                <button
                  type="button"
                  onClick={() => setAdjBucket('winningBalance')}
                  className={`p-3 rounded-xl border text-left cursor-pointer ${adjBucket === 'winningBalance' ? 'bg-zinc-900 border-[#A3FF12] text-zinc-100' : 'bg-[#09090B] border-zinc-800 text-zinc-400'}`}
                >
                  <p className="text-[10px]">Winning (Withdrawable)</p>
                  <p className="font-mono font-bold text-base text-[#A3FF12] mt-0.5">{formatCurrency(wal?.winningBalance ?? 0)}</p>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => { setAdjDirection('credit'); setAdjBucket('winningBalance'); setAdjReason('Match win prize'); }} className={`h-10 rounded-xl text-xs font-bold cursor-pointer ${adjDirection === 'credit' ? 'bg-[#A3FF12] text-zinc-950' : 'bg-zinc-900 text-zinc-400'}`}>+ Credit (Win)</button>
                <button type="button" onClick={() => { setAdjDirection('debit'); if (wal && wal.availableBalance > 0) setAdjBucket('availableBalance'); setAdjReason('Match loss debit'); }} className={`h-10 rounded-xl text-xs font-bold cursor-pointer ${adjDirection === 'debit' ? 'bg-red-500 text-white' : 'bg-zinc-900 text-zinc-400'}`}>- Debit (Loss)</button>
              </div>

              <div className="space-y-2">
                <label className="block space-y-1">
                  <span className="text-xs text-zinc-400">Amount (INR)</span>
                  <input type="number" required min="1" step="any" value={adjAmount} onChange={(e) => setAdjAmount(e.target.value)} className="w-full h-11 px-3 rounded-xl bg-[#09090B] border border-zinc-700 font-mono text-base font-bold text-zinc-100" />
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {[10, 20, 30, 50, 100, 200, 500].map((v) => (
                    <button key={v} type="button" onClick={() => setAdjAmount(String(v))} className="h-7 px-2.5 rounded-lg bg-zinc-900 border border-zinc-700 hover:border-zinc-500 font-mono text-[11px] text-zinc-200 cursor-pointer">
                      ₹{v}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <input value={adjReason} onChange={(e) => setAdjReason(e.target.value)} placeholder="e.g. Match win prize or match loss debit" className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 text-xs text-zinc-100" />
                <div className="flex flex-wrap gap-1.5 text-[10px]">
                  {(adjDirection === 'credit' ? ['Match Win Prize', 'Kill Prize Bonus', 'Manual Bonus'] : ['Match Loss Debit', 'Entry Fee Deduction', 'Rule Penalty']).map((preset) => (
                    <button key={preset} type="button" onClick={() => setAdjReason(preset)} className="px-2 py-1 rounded bg-zinc-900 hover:bg-zinc-800 text-zinc-400 cursor-pointer">
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className={`rounded-xl px-3.5 py-2.5 text-xs flex items-center justify-between tabular-nums ${nextBal < 0 ? 'bg-red-500/15 border border-red-500/40 text-red-300' : 'bg-[#09090B] border border-zinc-800 text-zinc-300'}`}>
                <span>New {adjBucket === 'winningBalance' ? 'Winning' : 'Deposit'} Balance:</span>
                <span className="font-mono font-bold">{formatCurrency(curBal)} → {formatCurrency(nextBal)}</span>
              </div>

              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setAdjustTarget(null)} className="h-10 px-4 rounded-xl bg-zinc-800 text-xs text-zinc-200 cursor-pointer">Cancel</button>
                <button type="submit" disabled={adjBusy || nextBal < 0 || amtNum <= 0} className={`h-10 px-5 rounded-xl font-bold text-xs cursor-pointer disabled:opacity-40 ${adjDirection === 'credit' ? 'bg-[#A3FF12] text-zinc-950' : 'bg-red-500 text-white'}`}>
                  {adjBusy ? 'Updating...' : adjDirection === 'credit' ? `Credit ₹${amtNum || 0}` : `Debit ₹${amtNum || 0}`}
                </button>
              </div>
            </form>
          </div>
        );
      })()}
    </div>
  );
};
