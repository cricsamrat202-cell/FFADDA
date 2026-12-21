import React, { useEffect, useMemo, useState } from 'react';
import {
  Crosshair,
  Save,
  Plus,
  Minus,
  Trash2,
  Copy,
  Check,
  Search,
  Trophy,
  ChevronDown,
  ChevronUp,
  Calculator,
  UserPlus,
  RefreshCw,
  Download,
  Wallet as WalletIcon,
  X,
  ArrowUpRight,
  ArrowDownLeft,
  Share2,
  ImageDown,
} from 'lucide-react';
import type {
  LeaderboardEntry,
  PublicProfile,
  Tournament,
  TournamentRegistration,
  Wallet,
} from '../../types';
import { downloadCsv, formatCurrency, getPlacementPoints } from '../../lib/constants';
import { buildResultShareText, downloadResultPosterPng } from '../../lib/resultPoster';
import {
  adminAdjustWalletBalance,
  adminDeleteLeaderboardEntry,
  adminSaveMatchKillsBatch,
  loadTournamentRegistrationsAdmin,
  type KillEntryDraft,
} from '../../lib/firestoreService';

interface AdminKillTrackerProps {
  tournaments: Tournament[];
  leaderboards: LeaderboardEntry[];
  profiles: PublicProfile[];
  wallets?: Wallet[];
  initialTournamentId?: string;
  onRefresh: () => Promise<void>;
  onPlatformRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

interface EditableKillRow {
  key: string;
  entryId?: string;
  userId: string;
  ign: string;
  freeFireUid: string;
  slotNumber?: number;
  teamName?: string;
  kills: number;
  placementRank: number;
  prizeAwarded: number;
  published: boolean;
  isSaved: boolean;
  dirty: boolean;
}

interface PlayerAggregateStat {
  key: string;
  userId: string;
  ign: string;
  freeFireUid: string;
  matches: number;
  wins: number;
  totalKills: number;
  totalPoints: number;
  bestRank: number;
  totalPrize: number;
  entries: LeaderboardEntry[];
}

interface WalletActionTarget {
  userId: string;
  ign: string;
  freeFireUid: string;
  defaultDirection: 'credit' | 'debit';
  suggestedAmount: number;
  contextLabel: string;
  rowKey?: string;
}

const QUICK_AMOUNTS = [10, 20, 30, 50, 100, 200];

export const AdminKillTracker: React.FC<AdminKillTrackerProps> = ({
  tournaments,
  leaderboards,
  profiles,
  wallets = [],
  initialTournamentId,
  onRefresh,
  onPlatformRefresh,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<'sheet' | 'stats'>('sheet');
  const [selectedTournamentId, setSelectedTournamentId] = useState<string>(
    initialTournamentId || tournaments[0]?.id || ''
  );
  const [registrations, setRegistrations] = useState<TournamentRegistration[]>([]);
  const [loadingRegs, setLoadingRegs] = useState(false);
  const [rows, setRows] = useState<EditableKillRow[]>([]);
  const [sheetSearch, setSheetSearch] = useState('');
  const [statsSearch, setStatsSearch] = useState('');
  const [expandedPlayer, setExpandedPlayer] = useState<string | null>(null);
  const [notifyPlayers, setNotifyPlayers] = useState(true);
  const [savingAll, setSavingAll] = useState(false);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [copiedUid, setCopiedUid] = useState<string | null>(null);
  const [showCalc, setShowCalc] = useState(true);
  const [showManualAdd, setShowManualAdd] = useState(false);
  const [paidRowKeys, setPaidRowKeys] = useState<Record<string, boolean>>({});
  const [debitedRowKeys, setDebitedRowKeys] = useState<Record<string, boolean>>({});
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);

  // Easy Prize Calculator settings
  const [perKillRate, setPerKillRate] = useState('0');
  const [rank1Prize, setRank1Prize] = useState('0');
  const [rank2Prize, setRank2Prize] = useState('0');
  const [rank3Prize, setRank3Prize] = useState('0');

  // Manual quick-add form
  const [manualIgn, setManualIgn] = useState('');
  const [manualUid, setManualUid] = useState('');
  const [manualKills, setManualKills] = useState('0');
  const [manualRank, setManualRank] = useState('1');
  const [manualPrize, setManualPrize] = useState('0');

  // Easy Credit / Debit Wallet Modal
  const [walletTarget, setWalletTarget] = useState<WalletActionTarget | null>(null);
  const [wDirection, setWDirection] = useState<'credit' | 'debit'>('credit');
  const [wBucket, setWBucket] = useState<'availableBalance' | 'winningBalance'>('winningBalance');
  const [wAmount, setWAmount] = useState('');
  const [wReason, setWReason] = useState('');
  const [wBusy, setWBusy] = useState(false);

  const walletByUid = useMemo(() => new Map(wallets.map((w) => [w.userId, w])), [wallets]);

  const resolveProfile = (userId: string, freeFireUid: string) =>
    profiles.find((p) => p.uid === userId) ||
    (freeFireUid ? profiles.find((p) => p.freeFireUid === freeFireUid) : undefined);

  useEffect(() => {
    if (initialTournamentId && tournaments.some((t) => t.id === initialTournamentId)) {
      setSelectedTournamentId(initialTournamentId);
      setSubTab('sheet');
    } else if (!selectedTournamentId && tournaments[0]) {
      setSelectedTournamentId(tournaments[0].id);
    }
  }, [initialTournamentId, tournaments]);

  const selectedTournament = useMemo(
    () => tournaments.find((t) => t.id === selectedTournamentId) || null,
    [tournaments, selectedTournamentId]
  );

  useEffect(() => {
    if (!selectedTournament) return;
    setPerKillRate(String(Math.max(0, Number(selectedTournament.perKillReward) || 0)));
    setRank1Prize(String(Math.max(0, Number(selectedTournament.firstPrize) || 0)));
    setRank2Prize(String(Math.max(0, Number(selectedTournament.secondPrize) || 0)));
    setRank3Prize(String(Math.max(0, Number(selectedTournament.thirdPrize) || 0)));
    setPaidRowKeys({});
    setDebitedRowKeys({});
  }, [
    selectedTournament?.id,
    selectedTournament?.perKillReward,
    selectedTournament?.firstPrize,
    selectedTournament?.secondPrize,
    selectedTournament?.thirdPrize,
  ]);

  const loadRegs = async (tId: string) => {
    if (!tId) {
      setRegistrations([]);
      return;
    }
    setLoadingRegs(true);
    try {
      const items = await loadTournamentRegistrationsAdmin(tId);
      setRegistrations(items.filter((r) => r.status === 'Confirmed'));
    } catch {
      setRegistrations([]);
    } finally {
      setLoadingRegs(false);
    }
  };

  useEffect(() => {
    void loadRegs(selectedTournamentId);
  }, [selectedTournamentId]);

  useEffect(() => {
    if (!selectedTournamentId) {
      setRows([]);
      return;
    }
    const existingForMatch = leaderboards.filter((l) => l.tournamentId === selectedTournamentId);
    const byUserOrUid = new Map<string, LeaderboardEntry>();
    for (const entry of existingForMatch) {
      byUserOrUid.set(entry.userId, entry);
      if (entry.freeFireUid) byUserOrUid.set(`uid:${entry.freeFireUid}`, entry);
    }

    const usedEntryIds = new Set<string>();
    const merged: EditableKillRow[] = [];

    for (const reg of registrations) {
      const matched = byUserOrUid.get(reg.userId) || byUserOrUid.get(`uid:${reg.freeFireUid}`);
      if (matched) usedEntryIds.add(matched.id);
      merged.push({
        key: `reg_${reg.userId}`,
        entryId: matched?.id,
        userId: reg.userId,
        ign: reg.ign,
        freeFireUid: reg.freeFireUid,
        slotNumber: reg.slotNumber,
        teamName: reg.teamName,
        kills: matched ? matched.kills : 0,
        placementRank: matched ? matched.placementRank : Math.max(1, reg.slotNumber),
        prizeAwarded: matched ? matched.prizeAwarded : 0,
        published: matched ? matched.published : true,
        isSaved: Boolean(matched),
        dirty: false,
      });
    }

    for (const entry of existingForMatch) {
      if (usedEntryIds.has(entry.id)) continue;
      merged.push({
        key: `lb_${entry.id}`,
        entryId: entry.id,
        userId: entry.userId,
        ign: entry.ign,
        freeFireUid: entry.freeFireUid,
        kills: entry.kills,
        placementRank: entry.placementRank,
        prizeAwarded: entry.prizeAwarded,
        published: entry.published,
        isSaved: true,
        dirty: false,
      });
    }

    merged.sort((a, b) => {
      if (a.slotNumber !== undefined && b.slotNumber !== undefined) return a.slotNumber - b.slotNumber;
      return b.kills - a.kills;
    });
    setRows(merged);
  }, [selectedTournamentId, registrations, leaderboards]);

  const updateRow = (key: string, patch: Partial<EditableKillRow>) => {
    setRows((prev) =>
      prev.map((r) => (r.key === key ? { ...r, ...patch, dirty: true } : r))
    );
  };

  const handleCopyUid = async (uid: string) => {
    try {
      await navigator.clipboard.writeText(uid);
      setCopiedUid(uid);
      onNotify(`Copied FF ID: ${uid}`, 'info');
      setTimeout(() => setCopiedUid(null), 1500);
    } catch {
      onNotify('Copy failed.', 'error');
    }
  };

  const getRankBonus = (rank: number) => {
    if (rank === 1) return Math.max(0, Number(rank1Prize) || 0);
    if (rank === 2) return Math.max(0, Number(rank2Prize) || 0);
    if (rank === 3) return Math.max(0, Number(rank3Prize) || 0);
    return 0;
  };

  const getBreakdownForRow = (row: EditableKillRow) => {
    const pk = Math.max(0, Number(perKillRate) || 0);
    const killCash = Math.max(0, Math.floor(row.kills)) * pk;
    const rankCash = getRankBonus(row.placementRank);
    return { killCash, rankCash, total: killCash + rankCash };
  };

  const handleAutoCalcKillPrize = () => {
    if (!selectedTournament) return;
    const perKill = Math.max(0, Number(perKillRate) || 0);
    const r1 = Math.max(0, Number(rank1Prize) || 0);
    const r2 = Math.max(0, Number(rank2Prize) || 0);
    const r3 = Math.max(0, Number(rank3Prize) || 0);
    if (perKill === 0 && r1 === 0 && r2 === 0 && r3 === 0) {
      onNotify('Age Per-Kill ₹ ba 1st/2nd/3rd prize amount din.', 'info');
      return;
    }
    setRows((prev) =>
      prev.map((r) => {
        const killCash = Math.max(0, Math.floor(r.kills)) * perKill;
        const rankCash = getRankBonus(r.placementRank);
        return {
          ...r,
          prizeAwarded: killCash + rankCash,
          dirty: true,
        };
      })
    );
    onNotify(
      `Prize auto-calculated! (₹${perKill}/kill + #1 ₹${r1}, #2 ₹${r2}, #3 ₹${r3}). Save All korun.`,
      'success'
    );
  };

  const handleSaveSingle = async (row: EditableKillRow) => {
    if (!selectedTournament) return;
    setSavingKey(row.key);
    try {
      const draft: KillEntryDraft = {
        entryId: row.entryId,
        tournamentId: selectedTournament.id,
        tournamentTitle: selectedTournament.title,
        userId: row.userId,
        ign: row.ign,
        freeFireUid: row.freeFireUid,
        kills: row.kills,
        placementRank: row.placementRank,
        prizeAwarded: row.prizeAwarded,
        published: row.published,
      };
      await adminSaveMatchKillsBatch([draft], notifyPlayers);
      await Promise.all([onRefresh(), onPlatformRefresh()]);
      onNotify(`Saved ${row.ign}: ${row.kills} kills (#${row.placementRank}).`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save player kills.', 'error');
    } finally {
      setSavingKey(null);
    }
  };

  const handleSaveAll = async () => {
    if (!selectedTournament || rows.length === 0) return;
    setSavingAll(true);
    try {
      const drafts: KillEntryDraft[] = rows.map((r) => ({
        entryId: r.entryId,
        tournamentId: selectedTournament.id,
        tournamentTitle: selectedTournament.title,
        userId: r.userId,
        ign: r.ign,
        freeFireUid: r.freeFireUid,
        kills: r.kills,
        placementRank: r.placementRank,
        prizeAwarded: r.prizeAwarded,
        published: r.published,
      }));
      const count = await adminSaveMatchKillsBatch(drafts, notifyPlayers);
      await Promise.all([onRefresh(), onPlatformRefresh()]);
      onNotify(`Saved ${count} player kill records for ${selectedTournament.title}!`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Bulk save failed.', 'error');
    } finally {
      setSavingAll(false);
    }
  };

  const handleManualAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTournament) return;
    const cleanUid = manualUid.replace(/\D/g, '').slice(0, 20);
    const cleanIgn = manualIgn.trim().slice(0, 40);
    if (cleanIgn.length < 2) {
      onNotify('Enter player FF Name (at least 2 chars).', 'error');
      return;
    }
    if (cleanUid.length < 5) {
      onNotify('Enter valid Free Fire ID (5-20 digits).', 'error');
      return;
    }

    const matchedProfile = profiles.find((p) => p.freeFireUid === cleanUid);
    const userId = matchedProfile ? matchedProfile.uid : `manual_${cleanUid}`;
    const kills = Math.max(0, Math.floor(Number(manualKills) || 0));
    const rank = Math.max(1, Math.floor(Number(manualRank) || 1));
    const prize = Math.max(0, Number(manualPrize) || 0);

    try {
      await adminSaveMatchKillsBatch(
        [
          {
            tournamentId: selectedTournament.id,
            tournamentTitle: selectedTournament.title,
            userId,
            ign: cleanIgn,
            freeFireUid: cleanUid,
            kills,
            placementRank: rank,
            prizeAwarded: prize,
            published: true,
          },
        ],
        notifyPlayers
      );
      setManualIgn('');
      setManualUid('');
      setManualKills('0');
      setManualRank('1');
      setManualPrize('0');
      setShowManualAdd(false);
      await Promise.all([onRefresh(), onPlatformRefresh()]);
      onNotify(
        matchedProfile
          ? `Added ${cleanIgn} (${kills} kills) & linked to player account!`
          : `Added ${cleanIgn} (${kills} kills) to ${selectedTournament.title}.`,
        'success'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not add player kills.', 'error');
    }
  };

  const handleDeleteEntry = async (entry: LeaderboardEntry) => {
    try {
      await adminDeleteLeaderboardEntry(entry);
      setConfirmDeleteKey(null);
      await Promise.all([onRefresh(), onPlatformRefresh()]);
      onNotify(`Removed ${entry.ign} from ${entry.tournamentTitle}.`, 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to remove entry.', 'error');
    }
  };

  const openWalletModal = (
    userId: string,
    ign: string,
    freeFireUid: string,
    direction: 'credit' | 'debit',
    suggestedAmount: number,
    contextLabel: string,
    rowKey?: string
  ) => {
    const profile = resolveProfile(userId, freeFireUid);
    if (!profile) {
      onNotify('Ei player registered account-e linked noy, tai wallet credit/debit kora jabe na.', 'error');
      return;
    }
    const wal = walletByUid.get(profile.uid);
    const defaultBucket: 'availableBalance' | 'winningBalance' =
      direction === 'credit'
        ? 'winningBalance'
        : wal && wal.availableBalance <= 0 && wal.winningBalance > 0
          ? 'winningBalance'
          : 'availableBalance';

    const amt = suggestedAmount > 0 ? suggestedAmount : direction === 'debit' ? Math.max(0, selectedTournament?.entryFee || 20) : 20;

    setWalletTarget({
      userId: profile.uid,
      ign: profile.ign || ign,
      freeFireUid: profile.freeFireUid || freeFireUid,
      defaultDirection: direction,
      suggestedAmount: amt,
      contextLabel,
      rowKey,
    });
    setWDirection(direction);
    setWBucket(defaultBucket);
    setWAmount(amt > 0 ? String(amt) : '');
    setWReason(
      direction === 'credit'
        ? `${contextLabel} win prize`
        : `${contextLabel} match loss debit`
    );
  };

  const handleWalletSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!walletTarget) return;
    const raw = Number(wAmount);
    if (!Number.isFinite(raw) || raw <= 0) {
      onNotify('Sothik amount (₹1 ba tar beshi) din.', 'error');
      return;
    }
    const delta = wDirection === 'credit' ? raw : -raw;
    setWBusy(true);
    try {
      await adminAdjustWalletBalance(
        walletTarget.userId,
        walletTarget.ign,
        wBucket,
        delta,
        wReason.trim() || (wDirection === 'credit' ? 'Match win prize' : 'Match loss debit'),
        wDirection === 'credit' ? 'prize_win' : 'entry_fee'
      );
      if (walletTarget.rowKey) {
        if (wDirection === 'credit') {
          setPaidRowKeys((prev) => ({ ...prev, [walletTarget.rowKey!]: true }));
        } else {
          setDebitedRowKeys((prev) => ({ ...prev, [walletTarget.rowKey!]: true }));
        }
      }
      setWalletTarget(null);
      await onRefresh();
      onNotify(
        wDirection === 'credit'
          ? `${walletTarget.ign}-er wallet-e ${formatCurrency(raw)} CREDIT kora hoyeche!`
          : `${walletTarget.ign}-er wallet theke ${formatCurrency(raw)} DEBIT kora hoyeche!`,
        'success'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Wallet update failed.', 'error');
    } finally {
      setWBusy(false);
    }
  };

  const handleExportCsv = () => {
    downloadCsv(
      `ff-adda-kills-wins-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Rank', 'FF Name', 'FF ID / Game ID', 'Matches', 'Wins (#1)', 'Total Kills', 'Avg Kills', 'Best Rank', 'Total Points', 'Total Prize Won (INR)'],
      playerStats.map((s, idx) => [
        idx + 1,
        s.ign,
        s.freeFireUid,
        s.matches,
        s.wins,
        s.totalKills,
        s.matches > 0 ? (s.totalKills / s.matches).toFixed(1) : '0.0',
        `#${s.bestRank}`,
        s.totalPoints,
        s.totalPrize,
      ])
    );
    onNotify('Exported player kills & wins report (.csv).', 'success');
  };

  const playerStats = useMemo<PlayerAggregateStat[]>(() => {
    const map = new Map<string, PlayerAggregateStat>();
    for (const lb of leaderboards) {
      const key = lb.freeFireUid && lb.freeFireUid !== '000000' ? lb.freeFireUid : lb.userId;
      const isWin = Number(lb.placementRank) === 1 ? 1 : 0;
      const existing = map.get(key);
      if (existing) {
        existing.matches += 1;
        existing.wins += isWin;
        existing.totalKills += Number(lb.kills) || 0;
        existing.totalPoints += Number(lb.totalPoints) || 0;
        existing.bestRank = Math.min(existing.bestRank, Number(lb.placementRank) || 99);
        existing.totalPrize += Number(lb.prizeAwarded) || 0;
        existing.entries.push(lb);
      } else {
        map.set(key, {
          key,
          userId: lb.userId,
          ign: lb.ign,
          freeFireUid: lb.freeFireUid,
          matches: 1,
          wins: isWin,
          totalKills: Number(lb.kills) || 0,
          totalPoints: Number(lb.totalPoints) || 0,
          bestRank: Number(lb.placementRank) || 99,
          totalPrize: Number(lb.prizeAwarded) || 0,
          entries: [lb],
        });
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => b.totalKills - a.totalKills || b.wins - a.wins || b.totalPoints - a.totalPoints
    );
  }, [leaderboards]);

  const totalKillsLogged = useMemo(
    () => leaderboards.reduce((s, l) => s + (Number(l.kills) || 0), 0),
    [leaderboards]
  );
  const totalPrizeAwarded = useMemo(
    () => leaderboards.reduce((s, l) => s + (Number(l.prizeAwarded) || 0), 0),
    [leaderboards]
  );
  const currentMatchKills = useMemo(
    () => rows.reduce((s, r) => s + (Number(r.kills) || 0), 0),
    [rows]
  );
  const currentMatchPrize = useMemo(
    () => rows.reduce((s, r) => s + (Number(r.prizeAwarded) || 0), 0),
    [rows]
  );
  const dirtyCount = useMemo(() => rows.filter((r) => r.dirty).length, [rows]);

  const filteredSheetRows = useMemo(() => {
    const q = sheetSearch.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        (r.ign || '').toLowerCase().includes(q) ||
        (r.freeFireUid || '').includes(q) ||
        (r.teamName || '').toLowerCase().includes(q) ||
        String(r.slotNumber || '').includes(q)
    );
  }, [rows, sheetSearch]);

  const filteredStats = useMemo(() => {
    const q = statsSearch.trim().toLowerCase();
    if (!q) return playerStats;
    return playerStats.filter(
      (p) =>
        (p.ign || '').toLowerCase().includes(q) ||
        (p.freeFireUid || '').includes(q) ||
        p.entries.some((e) => (e.tournamentTitle || '').toLowerCase().includes(q))
    );
  }, [playerStats, statsSearch]);

  const activeWalletObj = walletTarget ? walletByUid.get(walletTarget.userId) : undefined;
  const activeBucketBal = activeWalletObj ? Number(activeWalletObj[wBucket] || 0) : 0;
  const numericAmount = Number(wAmount) || 0;
  const previewBal =
    wDirection === 'credit'
      ? activeBucketBal + Math.max(0, numericAmount)
      : activeBucketBal - Math.max(0, numericAmount);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs text-orange-400 font-semibold uppercase tracking-wider">Easy Match Control</p>
          <h2 className="text-3xl font-display font-bold text-zinc-100">Kill Tracker &amp; Wallet Payout</h2>
          <p className="text-xs text-zinc-400">
            Kills &amp; Rank save korun, ar jitle <strong className="text-[#A3FF12]">+ Win Credit</strong> ba here gele <strong className="text-red-400">- Loss Debit</strong> ek click-e korun.
          </p>
        </div>

        <div className="flex items-center gap-1.5 bg-[#111115] p-1 rounded-xl border border-zinc-800">
          <button
            type="button"
            onClick={() => setSubTab('sheet')}
            className={`h-9 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              subTab === 'sheet' ? 'bg-orange-500 text-zinc-950' : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            <Crosshair className="w-3.5 h-3.5" />
            Match Sheet
          </button>
          <button
            type="button"
            onClick={() => setSubTab('stats')}
            className={`h-9 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              subTab === 'stats' ? 'bg-[#A3FF12] text-zinc-950' : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            <Trophy className="w-3.5 h-3.5" />
            All Players ({playerStats.length})
          </button>
        </div>
      </div>

      {/* Compact KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-3.5">
          <p className="text-[11px] text-zinc-500">Total Kills (All)</p>
          <p className="text-2xl font-display font-bold text-orange-400 tabular-nums">{totalKillsLogged}</p>
        </div>
        <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-3.5">
          <p className="text-[11px] text-zinc-500">Players Tracked</p>
          <p className="text-2xl font-display font-bold text-zinc-100 tabular-nums">{playerStats.length}</p>
        </div>
        <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-3.5">
          <p className="text-[11px] text-zinc-500">This Match Kills</p>
          <p className="text-2xl font-display font-bold text-orange-300 tabular-nums">{currentMatchKills}</p>
        </div>
        <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-3.5">
          <p className="text-[11px] text-zinc-500">Total Prize Logged</p>
          <p className="text-2xl font-display font-bold text-[#A3FF12] tabular-nums">{formatCurrency(totalPrizeAwarded)}</p>
        </div>
      </div>

      {subTab === 'sheet' && (
        <div className="space-y-4">
          {/* Tournament Picker + Primary Actions */}
          <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-end gap-3">
              <label className="flex-1 min-w-[230px] space-y-1">
                <span className="text-[11px] text-zinc-400 font-semibold">1. Match / Tournament Select Korun</span>
                <select
                  value={selectedTournamentId}
                  onChange={(e) => setSelectedTournamentId(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-[#09090B] border border-zinc-700 focus:border-orange-500 focus:outline-none text-sm font-semibold text-zinc-100"
                >
                  {tournaments.length === 0 && <option value="">No tournaments created yet</option>}
                  {tournaments.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title} ({t.mode} · {t.status} · Fee ₹{t.entryFee} · ₹{t.perKillReward}/kill)
                    </option>
                  ))}
                </select>
              </label>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void loadRegs(selectedTournamentId)}
                  className="h-11 px-3.5 rounded-xl bg-zinc-900 border border-zinc-700 hover:border-zinc-500 text-xs font-semibold text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingRegs ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
                <button
                  type="button"
                  onClick={handleSaveAll}
                  disabled={savingAll || rows.length === 0}
                  className="h-11 px-5 rounded-xl bg-[#A3FF12] hover:bg-[#b5ff3b] text-zinc-950 font-bold text-xs inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  {savingAll ? 'Saving...' : dirtyCount > 0 ? `Save All (${dirtyCount} changed)` : `Save All (${rows.length})`}
                </button>
                <button
                  type="button"
                  disabled={!selectedTournament || rows.length === 0}
                  onClick={async () => {
                    if (!selectedTournament) return;
                    const txt = buildResultShareText(selectedTournament.title, selectedTournament.mode, rows);
                    try {
                      await navigator.clipboard.writeText(txt);
                      onNotify('Result message copied! Paste directly in WhatsApp / Telegram.', 'success');
                    } catch {
                      onNotify('Copy failed.', 'error');
                    }
                  }}
                  className="h-11 px-3.5 rounded-xl bg-zinc-900 border border-orange-500/40 hover:bg-orange-500/15 text-xs font-semibold text-orange-300 inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  Copy Result
                </button>
                <button
                  type="button"
                  disabled={!selectedTournament || rows.length === 0}
                  onClick={() => {
                    if (!selectedTournament) return;
                    downloadResultPosterPng(selectedTournament.title, selectedTournament.mode, rows);
                    onNotify('Result poster PNG downloaded!', 'success');
                  }}
                  className="h-11 px-3.5 rounded-xl bg-zinc-900 border border-zinc-700 hover:border-[#A3FF12]/50 text-xs font-semibold text-[#A3FF12] inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                >
                  <ImageDown className="w-3.5 h-3.5" />
                  Poster PNG
                </button>
              </div>
            </div>

            {selectedTournament && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-zinc-400 pt-1 border-t border-zinc-800/80">
                <span>
                  Entry Fee: <strong className="text-red-300 font-mono">{selectedTournament.entryFee > 0 ? formatCurrency(selectedTournament.entryFee) : 'FREE'}</strong>
                </span>
                <span>
                  Per Kill: <strong className="text-orange-400 font-mono">{formatCurrency(selectedTournament.perKillReward)}</strong>
                </span>
                {(selectedTournament.firstPrize || 0) > 0 && (
                  <span>1st: <strong className="text-[#A3FF12] font-mono">{formatCurrency(selectedTournament.firstPrize || 0)}</strong></span>
                )}
                {(selectedTournament.secondPrize || 0) > 0 && (
                  <span>2nd: <strong className="text-zinc-200 font-mono">{formatCurrency(selectedTournament.secondPrize || 0)}</strong></span>
                )}
                {(selectedTournament.thirdPrize || 0) > 0 && (
                  <span>3rd: <strong className="text-amber-400 font-mono">{formatCurrency(selectedTournament.thirdPrize || 0)}</strong></span>
                )}
                <span>
                  Match Prize Total: <strong className="text-[#A3FF12] font-mono">{formatCurrency(currentMatchPrize)}</strong>
                </span>
                <label className="ml-auto inline-flex items-center gap-1.5 text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={notifyPlayers}
                    onChange={(e) => setNotifyPlayers(e.target.checked)}
                    className="accent-[#A3FF12]"
                  />
                  Notify on save
                </label>
              </div>
            )}
          </div>

          {/* Collapsible Auto-Calculator */}
          <div className="bg-[#111115] border border-orange-500/30 rounded-2xl overflow-hidden">
            <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowCalc((v) => !v)}
                className="text-xs font-semibold text-orange-400 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Calculator className="w-4 h-4" />
                2. Auto Prize Calculator (Per-Kill + 1st/2nd/3rd)
                {showCalc ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={handleAutoCalcKillPrize}
                disabled={rows.length === 0}
                className="h-9 px-4 rounded-xl bg-orange-500 hover:bg-orange-400 text-xs font-bold text-zinc-950 inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
              >
                <Calculator className="w-3.5 h-3.5" />
                Auto-Calculate Prizes
              </button>
            </div>
            {showCalc && (
              <div className="px-4 pb-4 grid grid-cols-2 sm:grid-cols-4 gap-2.5 border-t border-zinc-800/80 pt-3">
                <label className="space-y-1">
                  <span className="text-[10px] text-zinc-400">Per-Kill (₹)</span>
                  <input
                    type="number"
                    min="0"
                    value={perKillRate}
                    onChange={(e) => setPerKillRate(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg bg-[#09090B] border border-zinc-700 font-mono text-xs text-[#A3FF12]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-zinc-400">1st Prize (₹)</span>
                  <input
                    type="number"
                    min="0"
                    value={rank1Prize}
                    onChange={(e) => setRank1Prize(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg bg-[#09090B] border border-zinc-700 font-mono text-xs text-zinc-100"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-zinc-400">2nd Prize (₹)</span>
                  <input
                    type="number"
                    min="0"
                    value={rank2Prize}
                    onChange={(e) => setRank2Prize(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg bg-[#09090B] border border-zinc-700 font-mono text-xs text-zinc-100"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-zinc-400">3rd Prize (₹)</span>
                  <input
                    type="number"
                    min="0"
                    value={rank3Prize}
                    onChange={(e) => setRank3Prize(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg bg-[#09090B] border border-zinc-700 font-mono text-xs text-zinc-100"
                  />
                </label>
              </div>
            )}
          </div>

          {/* Search & Player Cards / Easy List */}
          <div className="bg-[#111115] border border-zinc-800 rounded-2xl overflow-hidden">
            <div className="p-3.5 border-b border-zinc-800 flex flex-wrap items-center justify-between gap-2.5">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-2.5" />
                <input
                  value={sheetSearch}
                  onChange={(e) => setSheetSearch(e.target.value)}
                  placeholder="Search player name, FF ID, slot..."
                  className="w-full h-9 pl-8 pr-3 rounded-xl bg-[#09090B] border border-zinc-800 text-xs text-zinc-100 focus:border-orange-500 focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => setShowManualAdd((v) => !v)}
                className="h-9 px-3.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-orange-400 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                {showManualAdd ? 'Hide Manual Add' : '+ Add Player Manually'}
              </button>
            </div>

            {showManualAdd && (
              <form
                onSubmit={handleManualAdd}
                className="p-4 bg-[#09090B]/70 border-b border-zinc-800 space-y-3"
              >
                <p className="text-[11px] text-zinc-400">
                  List-e na thakle FF Name ar Game ID diye add korun (registered UID match korle wallet-o link hobe).
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
                  <input
                    required
                    placeholder="FF Name (IGN)"
                    value={manualIgn}
                    onChange={(e) => setManualIgn(e.target.value)}
                    className="h-9 px-3 rounded-lg bg-[#111115] border border-zinc-700 text-xs text-zinc-100 col-span-2 sm:col-span-2"
                  />
                  <input
                    required
                    inputMode="numeric"
                    placeholder="FF ID"
                    value={manualUid}
                    onChange={(e) => setManualUid(e.target.value.replace(/\D/g, '').slice(0, 20))}
                    className="h-9 px-3 rounded-lg bg-[#111115] border border-zinc-700 text-xs font-mono text-zinc-100"
                  />
                  <input
                    type="number"
                    min="0"
                    placeholder="Kills"
                    value={manualKills}
                    onChange={(e) => setManualKills(e.target.value)}
                    className="h-9 px-3 rounded-lg bg-[#111115] border border-zinc-700 text-xs font-mono text-orange-400"
                  />
                  <input
                    type="number"
                    min="1"
                    placeholder="Rank #"
                    value={manualRank}
                    onChange={(e) => setManualRank(e.target.value)}
                    className="h-9 px-3 rounded-lg bg-[#111115] border border-zinc-700 text-xs font-mono text-zinc-100"
                  />
                  <input
                    type="number"
                    min="0"
                    placeholder="Prize ₹"
                    value={manualPrize}
                    onChange={(e) => setManualPrize(e.target.value)}
                    className="h-9 px-3 rounded-lg bg-[#111115] border border-zinc-700 text-xs font-mono text-[#A3FF12]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!selectedTournament}
                  className="h-9 px-4 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Player
                </button>
              </form>
            )}

            {loadingRegs ? (
              <p className="p-6 text-xs text-zinc-400">Loading players...</p>
            ) : filteredSheetRows.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <p className="text-sm font-semibold text-zinc-200">No players in this match yet</p>
                <p className="text-xs text-zinc-500">
                  Registered players ekhane auto ashbe, ba upore <strong>+ Add Player Manually</strong> click korun.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-zinc-800/80">
                {filteredSheetRows.map((row) => {
                  const placePts = getPlacementPoints(row.placementRank);
                  const totalPts = row.kills + placePts;
                  const breakdown = getBreakdownForRow(row);
                  const linkedLb = row.entryId ? leaderboards.find((l) => l.id === row.entryId) : undefined;
                  const profile = resolveProfile(row.userId, row.freeFireUid);
                  const wallet = profile ? walletByUid.get(profile.uid) : undefined;
                  const isPaid = Boolean(paidRowKeys[row.key]);
                  const isDebited = Boolean(debitedRowKeys[row.key]);
                  const matchTitle = selectedTournament?.title || 'Match';

                  return (
                    <div
                      key={row.key}
                      className={`p-3.5 sm:p-4 transition-colors ${
                        row.dirty ? 'bg-orange-500/5' : row.placementRank === 1 ? 'bg-[#A3FF12]/[0.03]' : ''
                      }`}
                    >
                      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                        {/* Player Info + Live Wallet */}
                        <div className="flex items-start gap-3 min-w-[220px]">
                          <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-mono text-xs font-bold shrink-0 ${
                            row.placementRank === 1
                              ? 'bg-[#A3FF12] text-zinc-950'
                              : row.placementRank === 2
                                ? 'bg-zinc-200 text-zinc-950'
                                : row.placementRank === 3
                                  ? 'bg-amber-600 text-zinc-100'
                                  : 'bg-zinc-900 border border-zinc-700 text-zinc-300'
                          }`}>
                            {row.slotNumber !== undefined ? `#${row.slotNumber}` : '—'}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="font-bold text-sm text-zinc-100 truncate">{row.ign}</p>
                              {row.placementRank === 1 && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#A3FF12]/15 text-[#A3FF12]">#1 WIN</span>
                              )}
                              {isPaid && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">Credited</span>
                              )}
                              {isDebited && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-500/20 text-red-300">Debited</span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[11px]">
                              <span className="font-mono text-[#A3FF12]">ID: {row.freeFireUid}</span>
                              <button
                                type="button"
                                onClick={() => handleCopyUid(row.freeFireUid)}
                                className="text-zinc-500 hover:text-zinc-200 cursor-pointer"
                                title="Copy FF ID"
                              >
                                {copiedUid === row.freeFireUid ? <Check className="w-3 h-3 text-[#A3FF12]" /> : <Copy className="w-3 h-3" />}
                              </button>
                              {row.teamName && <span className="text-zinc-500">· {row.teamName}</span>}
                            </div>
                            {wallet ? (
                              <p className="text-[10px] font-mono text-zinc-400 mt-1">
                                Wallet: <span className="text-zinc-100">Dep {formatCurrency(wallet.availableBalance)}</span>
                                <span className="text-zinc-600"> · </span>
                                <span className="text-[#A3FF12]">Win {formatCurrency(wallet.winningBalance)}</span>
                              </p>
                            ) : (
                              <p className="text-[10px] text-zinc-600 mt-1">Manual entry (no wallet linked)</p>
                            )}
                          </div>
                        </div>

                        {/* Kills, Rank, Prize Controls */}
                        <div className="flex flex-wrap items-end gap-3 tabular-nums">
                          {/* Kills +/- */}
                          <div className="space-y-1">
                            <span className="text-[10px] text-zinc-500 block">Kills</span>
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => updateRow(row.key, { kills: Math.max(0, row.kills - 1) })}
                                className="w-8 h-9 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 flex items-center justify-center cursor-pointer"
                                aria-label="Decrease kills"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <input
                                type="number"
                                min="0"
                                max="99"
                                value={row.kills}
                                onChange={(e) =>
                                  updateRow(row.key, { kills: Math.max(0, Math.floor(Number(e.target.value) || 0)) })
                                }
                                className="w-14 h-9 text-center rounded-lg bg-[#09090B] border border-zinc-700 font-mono text-sm font-bold text-orange-400"
                              />
                              <button
                                type="button"
                                onClick={() => updateRow(row.key, { kills: row.kills + 1 })}
                                className="w-8 h-9 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 flex items-center justify-center cursor-pointer"
                                aria-label="Increase kills"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Rank */}
                          <label className="space-y-1">
                            <span className="text-[10px] text-zinc-500 block">Rank #</span>
                            <input
                              type="number"
                              min="1"
                              max="100"
                              value={row.placementRank}
                              onChange={(e) =>
                                updateRow(row.key, { placementRank: Math.max(1, Math.floor(Number(e.target.value) || 1)) })
                              }
                              className="w-16 h-9 px-2 text-center rounded-lg bg-[#09090B] border border-zinc-700 font-mono text-sm font-bold text-zinc-100"
                            />
                          </label>

                          {/* Prize */}
                          <label className="space-y-1">
                            <span className="text-[10px] text-zinc-500 block">
                              Prize (₹) {breakdown.total > 0 && breakdown.total !== row.prizeAwarded ? (
                                <button
                                  type="button"
                                  onClick={() => updateRow(row.key, { prizeAwarded: breakdown.total })}
                                  className="text-orange-400 underline ml-1 cursor-pointer"
                                >
                                  use ₹{breakdown.total}
                                </button>
                              ) : null}
                            </span>
                            <input
                              type="number"
                              min="0"
                              value={row.prizeAwarded}
                              onChange={(e) =>
                                updateRow(row.key, { prizeAwarded: Math.max(0, Number(e.target.value) || 0) })
                              }
                              className="w-24 h-9 px-2.5 rounded-lg bg-[#09090B] border border-zinc-700 font-mono text-sm font-bold text-[#A3FF12]"
                            />
                          </label>

                          {/* Total Points Chip */}
                          <div className="h-9 px-2.5 rounded-lg bg-[#09090B] border border-zinc-800 flex items-center text-[11px] font-mono text-zinc-400 whitespace-nowrap">
                            <strong className="text-[#A3FF12] mr-1">{totalPts}</strong> pts
                          </div>
                        </div>

                        {/* One-Click Save + Win Credit + Loss Debit */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={savingKey === row.key}
                            onClick={() => handleSaveSingle(row)}
                            className={`h-9 px-3 rounded-xl text-xs font-bold cursor-pointer inline-flex items-center gap-1 ${
                              row.dirty
                                ? 'bg-orange-500 hover:bg-orange-400 text-zinc-950'
                                : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200'
                            }`}
                          >
                            <Save className="w-3.5 h-3.5" />
                            {savingKey === row.key ? '...' : row.dirty ? 'Save*' : row.isSaved ? 'Saved' : 'Save'}
                          </button>

                          {profile && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  openWalletModal(
                                    row.userId,
                                    row.ign,
                                    row.freeFireUid,
                                    'credit',
                                    row.prizeAwarded > 0 ? row.prizeAwarded : breakdown.total,
                                    matchTitle,
                                    row.key
                                  )
                                }
                                className="h-9 px-3 rounded-xl bg-[#A3FF12] hover:bg-[#b5ff3b] text-zinc-950 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                                title="Player jitle wallet-e cash Credit korun"
                              >
                                <ArrowDownLeft className="w-3.5 h-3.5" />
                                Win Credit
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  openWalletModal(
                                    row.userId,
                                    row.ign,
                                    row.freeFireUid,
                                    'debit',
                                    selectedTournament?.entryFee || 0,
                                    matchTitle,
                                    row.key
                                  )
                                }
                                className="h-9 px-3 rounded-xl bg-red-500/20 border border-red-500/40 hover:bg-red-500/30 text-red-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                                title="Player here gele wallet theke cash Debit korun"
                              >
                                <ArrowUpRight className="w-3.5 h-3.5" />
                                Loss Debit
                              </button>
                            </>
                          )}

                          {linkedLb && (
                            confirmDeleteKey === row.key ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteEntry(linkedLb)}
                                  className="h-9 px-2.5 rounded-xl bg-red-500 text-white text-[11px] font-bold cursor-pointer"
                                >
                                  Delete
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteKey(null)}
                                  className="h-9 px-2 rounded-xl bg-zinc-800 text-zinc-300 text-[11px] cursor-pointer"
                                >
                                  No
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(row.key)}
                                className="w-9 h-9 rounded-xl text-red-400 hover:bg-red-500/10 flex items-center justify-center cursor-pointer"
                                title="Delete result entry"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'stats' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-3" />
              <input
                value={statsSearch}
                onChange={(e) => setStatsSearch(e.target.value)}
                placeholder="Search player name, FF ID, tournament..."
                className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#111115] border border-zinc-800 text-xs text-zinc-100 focus:border-orange-500 focus:outline-none"
              />
            </div>
            <button
              type="button"
              disabled={playerStats.length === 0}
              onClick={handleExportCsv}
              className="h-9 px-3.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-[#A3FF12] inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>

          <div className="space-y-2.5">
            {filteredStats.length === 0 ? (
              <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-8 text-center text-xs text-zinc-500">
                No player kill records logged yet.
              </div>
            ) : (
              filteredStats.map((stat, idx) => {
                const expanded = expandedPlayer === stat.key;
                const avgKills = stat.matches > 0 ? (stat.totalKills / stat.matches).toFixed(1) : '0.0';
                const profile = resolveProfile(stat.userId, stat.freeFireUid);
                const wallet = profile ? walletByUid.get(profile.uid) : undefined;
                return (
                  <div
                    key={stat.key}
                    className="bg-[#111115] border border-zinc-800 rounded-2xl overflow-hidden"
                  >
                    <div className="p-4 flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => setExpandedPlayer(expanded ? null : stat.key)}
                        className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
                      >
                        <span
                          className={`w-8 h-8 rounded-xl font-display font-bold text-sm flex items-center justify-center shrink-0 ${
                            idx === 0
                              ? 'bg-orange-500 text-zinc-950'
                              : idx === 1
                                ? 'bg-zinc-200 text-zinc-950'
                                : idx === 2
                                  ? 'bg-amber-700 text-zinc-100'
                                  : 'bg-zinc-800 text-zinc-300'
                          }`}
                        >
                          #{idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-zinc-100 truncate">{stat.ign}</p>
                          <p className="text-[11px] font-mono text-[#A3FF12]">
                            FF ID: {stat.freeFireUid}
                            {wallet ? (
                              <span className="text-zinc-400 ml-2">
                                (Dep {formatCurrency(wallet.availableBalance)} · Win {formatCurrency(wallet.winningBalance)})
                              </span>
                            ) : null}
                          </p>
                        </div>
                      </button>

                      <div className="flex flex-wrap items-center gap-3 sm:gap-5 text-xs tabular-nums">
                        <div className="text-center">
                          <p className="text-[10px] text-zinc-500">Kills</p>
                          <p className="text-base font-display font-bold text-orange-400">{stat.totalKills}</p>
                        </div>
                        <div className="text-center">
                          <p className="text-[10px] text-zinc-500">Wins</p>
                          <p className="text-base font-display font-bold text-[#A3FF12]">{stat.wins}</p>
                        </div>
                        <div className="text-center">
                          <p className="text-[10px] text-zinc-500">M / Avg</p>
                          <p className="text-xs font-mono text-zinc-200">{stat.matches} ({avgKills})</p>
                        </div>
                        {profile && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openWalletModal(stat.userId, stat.ign, stat.freeFireUid, 'credit', 20, 'Match')}
                              className="h-8 px-2.5 rounded-lg bg-[#A3FF12] text-zinc-950 font-bold text-[11px] cursor-pointer"
                            >
                              + Credit
                            </button>
                            <button
                              type="button"
                              onClick={() => openWalletModal(stat.userId, stat.ign, stat.freeFireUid, 'debit', 20, 'Match')}
                              className="h-8 px-2.5 rounded-lg bg-red-500/20 border border-red-500/40 text-red-300 font-bold text-[11px] cursor-pointer"
                            >
                              - Debit
                            </button>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => setExpandedPlayer(expanded ? null : stat.key)}
                          className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 cursor-pointer"
                          aria-label="Toggle match breakdown"
                        >
                          {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {expanded && (
                      <div className="border-t border-zinc-800 bg-[#09090B]/60 p-4 space-y-2">
                        <p className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider">
                          Match-by-Match Breakdown
                        </p>
                        {stat.entries.map((e) => (
                          <div
                            key={e.id}
                            className="flex flex-wrap items-center justify-between gap-2 py-2 px-3 rounded-xl bg-[#111115] border border-zinc-800 text-xs tabular-nums"
                          >
                            <div className="min-w-0">
                              <p className="font-semibold text-zinc-100 truncate">{e.tournamentTitle}</p>
                              <p className="text-[10px] text-zinc-500">FF ID: {e.freeFireUid}</p>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="font-mono font-bold text-orange-400">{e.kills}k</span>
                              <span className="text-zinc-400">#{e.placementRank}</span>
                              <span className="font-mono font-bold text-[#A3FF12]">{formatCurrency(e.prizeAwarded)}</span>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedTournamentId(e.tournamentId);
                                  setSubTab('sheet');
                                }}
                                className="px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-[10px] text-orange-300 cursor-pointer"
                              >
                                Open
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteEntry(e)}
                                className="p-1 rounded text-red-400 hover:bg-red-500/10 cursor-pointer"
                                title="Remove entry"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Quick Win Credit / Loss Debit Modal */}
      {walletTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setWalletTarget(null)}
        >
          <form
            onSubmit={handleWalletSubmit}
            onClick={(e) => e.stopPropagation()}
            className="max-w-md w-full bg-[#111115] border border-zinc-700 rounded-2xl p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold text-orange-400 inline-flex items-center gap-1">
                  <WalletIcon className="w-3.5 h-3.5" />
                  Easy Wallet Credit / Debit
                </p>
                <h3 className="text-xl font-display font-bold text-zinc-100">{walletTarget.ign}</h3>
                <p className="text-[11px] font-mono text-zinc-400">FF ID: {walletTarget.freeFireUid}</p>
              </div>
              <button
                type="button"
                onClick={() => setWalletTarget(null)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Live Balance Strip */}
            <div className="grid grid-cols-2 gap-2.5 text-xs tabular-nums">
              <button
                type="button"
                onClick={() => setWBucket('availableBalance')}
                className={`p-3 rounded-xl border text-left cursor-pointer transition-colors ${
                  wBucket === 'availableBalance'
                    ? 'bg-zinc-900 border-orange-500 text-zinc-100'
                    : 'bg-[#09090B] border-zinc-800 text-zinc-400'
                }`}
              >
                <p className="text-[10px]">Deposit (Available)</p>
                <p className="font-mono font-bold text-base mt-0.5">{formatCurrency(activeWalletObj?.availableBalance ?? 0)}</p>
              </button>
              <button
                type="button"
                onClick={() => setWBucket('winningBalance')}
                className={`p-3 rounded-xl border text-left cursor-pointer transition-colors ${
                  wBucket === 'winningBalance'
                    ? 'bg-zinc-900 border-[#A3FF12] text-zinc-100'
                    : 'bg-[#09090B] border-zinc-800 text-zinc-400'
                }`}
              >
                <p className="text-[10px]">Winning (Withdrawable)</p>
                <p className="font-mono font-bold text-base text-[#A3FF12] mt-0.5">{formatCurrency(activeWalletObj?.winningBalance ?? 0)}</p>
              </button>
            </div>

            {/* Credit / Debit Toggle */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setWDirection('credit');
                  setWBucket('winningBalance');
                  setWReason(`${walletTarget.contextLabel} win prize`);
                }}
                className={`h-10 rounded-xl text-xs font-bold cursor-pointer ${
                  wDirection === 'credit'
                    ? 'bg-[#A3FF12] text-zinc-950'
                    : 'bg-zinc-900 border border-zinc-800 text-zinc-400'
                }`}
              >
                + Credit (Win)
              </button>
              <button
                type="button"
                onClick={() => {
                  setWDirection('debit');
                  if (activeWalletObj && activeWalletObj.availableBalance > 0) {
                    setWBucket('availableBalance');
                  }
                  setWReason(`${walletTarget.contextLabel} match loss debit`);
                }}
                className={`h-10 rounded-xl text-xs font-bold cursor-pointer ${
                  wDirection === 'debit'
                    ? 'bg-red-500 text-white'
                    : 'bg-zinc-900 border border-zinc-800 text-zinc-400'
                }`}
              >
                - Debit (Loss)
              </button>
            </div>

            {/* Amount + Quick Presets */}
            <div className="space-y-2">
              <label className="block space-y-1">
                <span className="text-xs text-zinc-400">Amount (₹)</span>
                <input
                  type="number"
                  required
                  min="1"
                  step="any"
                  value={wAmount}
                  onChange={(e) => setWAmount(e.target.value)}
                  placeholder="Enter amount"
                  className="w-full h-11 px-3 rounded-xl bg-[#09090B] border border-zinc-700 font-mono text-base font-bold text-zinc-100 focus:border-orange-500 focus:outline-none"
                />
              </label>
              <div className="flex flex-wrap gap-1.5">
                {walletTarget.suggestedAmount > 0 && (
                  <button
                    type="button"
                    onClick={() => setWAmount(String(walletTarget.suggestedAmount))}
                    className="h-7 px-2.5 rounded-lg bg-orange-500/20 border border-orange-500/40 text-orange-300 font-mono text-[11px] font-bold cursor-pointer"
                  >
                    ₹{walletTarget.suggestedAmount}
                  </button>
                )}
                {QUICK_AMOUNTS.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setWAmount(String(amt))}
                    className="h-7 px-2.5 rounded-lg bg-zinc-900 border border-zinc-700 hover:border-zinc-500 text-zinc-200 font-mono text-[11px] cursor-pointer"
                  >
                    ₹{amt}
                  </button>
                ))}
              </div>
            </div>

            {/* Note */}
            <div className="space-y-1.5">
              <input
                value={wReason}
                onChange={(e) => setWReason(e.target.value)}
                placeholder="Reason (optional)"
                className="w-full h-9 px-3 rounded-xl bg-[#09090B] border border-zinc-800 text-xs text-zinc-100"
              />
              <div className="flex flex-wrap gap-1.5 text-[10px]">
                {(wDirection === 'credit'
                  ? ['Match Win Prize', 'Kill Prize Bonus', 'Referral / Gift']
                  : ['Match Loss Debit', 'Entry Fee Deduction', 'Rule Penalty']
                ).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setWReason(`${walletTarget.contextLabel} — ${preset}`)}
                    className="px-2 py-1 rounded bg-zinc-900 hover:bg-zinc-800 text-zinc-400 cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            {/* Live Balance Preview */}
            <div
              className={`rounded-xl px-3.5 py-2.5 text-xs flex items-center justify-between tabular-nums ${
                previewBal < 0
                  ? 'bg-red-500/15 border border-red-500/40 text-red-300'
                  : 'bg-[#09090B] border border-zinc-800 text-zinc-300'
              }`}
            >
              <span>New {wBucket === 'winningBalance' ? 'Winning' : 'Deposit'} Balance:</span>
              <span className="font-mono font-bold">
                {formatCurrency(activeBucketBal)} → {formatCurrency(previewBal)}
              </span>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setWalletTarget(null)}
                className="h-10 px-4 rounded-xl bg-zinc-800 text-xs text-zinc-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={wBusy || previewBal < 0 || numericAmount <= 0}
                className={`h-10 px-5 rounded-xl font-bold text-xs cursor-pointer disabled:opacity-40 ${
                  wDirection === 'credit'
                    ? 'bg-[#A3FF12] hover:bg-[#b5ff3b] text-zinc-950'
                    : 'bg-red-500 hover:bg-red-400 text-white'
                }`}
              >
                {wBusy
                  ? 'Processing...'
                  : wDirection === 'credit'
                    ? `Credit ₹${numericAmount || 0}`
                    : `Debit ₹${numericAmount || 0}`}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
