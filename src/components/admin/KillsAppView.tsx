import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calculator,
  Check,
  Copy,
  Crosshair,
  ImageDown,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Share2,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import type {
  LeaderboardEntry,
  TeammateEntry,
  Tournament,
  TournamentRegistration,
} from '../../types';
import { formatCurrency, getPlacementPoints } from '../../lib/constants';
import { buildResultShareText, downloadResultPosterPng } from '../../lib/resultPoster';
import {
  adminSaveMatchKillsBatch,
  loadTournamentRegistrationsAdmin,
  type KillEntryDraft,
} from '../../lib/firestoreService';
import { PWAInstallButton } from '../PWAInstallButton';

interface KillsAppViewProps {
  tournaments: Tournament[];
  leaderboards: LeaderboardEntry[];
  isAdmin: boolean;
  signedIn: boolean;
  authReady: boolean;
  userEmail?: string;
  onRequireAuth: () => void;
  onExit: () => void;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

interface LiveRow {
  key: string;
  entryId?: string;
  userId: string;
  ign: string;
  freeFireUid: string;
  slotNumber: number;
  teamName: string;
  teammates: TeammateEntry[];
  kills: number;
  placementRank: number;
  prizeAwarded: number;
  published: boolean;
  dirty: boolean;
}

interface CalcRow {
  id: string;
  teamName: string;
  ign: string;
  kills: number;
  placementRank: number;
}

const CALC_STORAGE_KEY = 'ff_adda_kills_quick_calc_v1';

interface SavedCalcState {
  matchTitle: string;
  mode: string;
  perKill: string;
  rank1: string;
  rank2: string;
  rank3: string;
  rows: CalcRow[];
}

function loadSavedCalc(): SavedCalcState {
  try {
    const raw = localStorage.getItem(CALC_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedCalcState>;
      return {
        matchTitle: typeof parsed.matchTitle === 'string' ? parsed.matchTitle : 'Custom Match',
        mode: typeof parsed.mode === 'string' ? parsed.mode : 'Squad',
        perKill: typeof parsed.perKill === 'string' ? parsed.perKill : '10',
        rank1: typeof parsed.rank1 === 'string' ? parsed.rank1 : '100',
        rank2: typeof parsed.rank2 === 'string' ? parsed.rank2 : '50',
        rank3: typeof parsed.rank3 === 'string' ? parsed.rank3 : '25',
        rows: Array.isArray(parsed.rows) ? parsed.rows : [],
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    matchTitle: 'Custom Match',
    mode: 'Squad',
    perKill: '10',
    rank1: '100',
    rank2: '50',
    rank3: '25',
    rows: [],
  };
}

function calcPrizeAmount(
  kills: number,
  rank: number,
  perKill: number,
  r1: number,
  r2: number,
  r3: number
): number {
  const rankBonus = rank === 1 ? r1 : rank === 2 ? r2 : rank === 3 ? r3 : 0;
  return Math.max(0, Math.round(kills * perKill + rankBonus));
}

export const KillsAppView: React.FC<KillsAppViewProps> = ({
  tournaments,
  leaderboards,
  isAdmin,
  signedIn,
  authReady,
  userEmail,
  onRequireAuth,
  onExit,
  onRefresh,
  onNotify,
}) => {
  const [tab, setTab] = useState<'live' | 'calc'>(() => (isAdmin ? 'live' : 'calc'));

  useEffect(() => {
    if (authReady && isAdmin) {
      setTab('live');
    }
  }, [authReady, isAdmin]);

  // --- LIVE MATCH SHEET STATE (Admin only) ---
  const [selectedId, setSelectedId] = useState<string>(tournaments[0]?.id || '');
  const [regs, setRegs] = useState<TournamentRegistration[]>([]);
  const [loadingRegs, setLoadingRegs] = useState(false);
  const [rows, setRows] = useState<LiveRow[]>([]);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'slot' | 'kills' | 'rank'>('slot');
  const [notifyPlayers, setNotifyPlayers] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [perKillRate, setPerKillRate] = useState('0');
  const [rank1Prize, setRank1Prize] = useState('0');
  const [rank2Prize, setRank2Prize] = useState('0');
  const [rank3Prize, setRank3Prize] = useState('0');

  useEffect(() => {
    if (!selectedId && tournaments[0]) {
      setSelectedId(tournaments[0].id);
    }
  }, [selectedId, tournaments]);

  const selectedTournament = useMemo(
    () => tournaments.find((t) => t.id === selectedId) || null,
    [tournaments, selectedId]
  );

  useEffect(() => {
    if (!selectedTournament) return;
    setPerKillRate(String(Math.max(0, Number(selectedTournament.perKillReward) || 0)));
    setRank1Prize(String(Math.max(0, Number(selectedTournament.firstPrize) || 0)));
    setRank2Prize(String(Math.max(0, Number(selectedTournament.secondPrize) || 0)));
    setRank3Prize(String(Math.max(0, Number(selectedTournament.thirdPrize) || 0)));
  }, [
    selectedTournament?.id,
    selectedTournament?.perKillReward,
    selectedTournament?.firstPrize,
    selectedTournament?.secondPrize,
    selectedTournament?.thirdPrize,
  ]);

  const fetchRegs = async (tId: string) => {
    if (!isAdmin || !tId) {
      setRegs([]);
      return;
    }
    setLoadingRegs(true);
    try {
      const list = await loadTournamentRegistrationsAdmin(tId);
      setRegs(list.filter((r) => r.status === 'Confirmed'));
    } catch {
      setRegs([]);
      onNotify('Could not load match players.', 'error');
    } finally {
      setLoadingRegs(false);
    }
  };

  useEffect(() => {
    if (isAdmin && selectedId) {
      void fetchRegs(selectedId);
    }
  }, [isAdmin, selectedId]);

  useEffect(() => {
    if (!selectedId) {
      setRows([]);
      return;
    }
    const existing = leaderboards.filter((l) => l.tournamentId === selectedId);
    const byKey = new Map<string, LeaderboardEntry>();
    for (const entry of existing) {
      byKey.set(entry.userId, entry);
      if (entry.freeFireUid) byKey.set(`uid:${entry.freeFireUid}`, entry);
    }
    const usedIds = new Set<string>();
    const nextRows: LiveRow[] = [];

    for (const reg of regs) {
      const match = byKey.get(reg.userId) || byKey.get(`uid:${reg.freeFireUid}`);
      if (match) usedIds.add(match.id);
      nextRows.push({
        key: `reg_${reg.userId}`,
        entryId: match?.id,
        userId: reg.userId,
        ign: reg.ign,
        freeFireUid: reg.freeFireUid,
        slotNumber: reg.slotNumber || 0,
        teamName: reg.teamName || '',
        teammates: Array.isArray(reg.teammates) ? reg.teammates : [],
        kills: match ? match.kills : 0,
        placementRank: match ? match.placementRank : Math.max(1, reg.slotNumber || 1),
        prizeAwarded: match ? match.prizeAwarded : 0,
        published: match ? match.published : true,
        dirty: false,
      });
    }

    for (const entry of existing) {
      if (usedIds.has(entry.id)) continue;
      nextRows.push({
        key: `lb_${entry.id}`,
        entryId: entry.id,
        userId: entry.userId,
        ign: entry.ign,
        freeFireUid: entry.freeFireUid,
        slotNumber: 0,
        teamName: '',
        teammates: [],
        kills: entry.kills,
        placementRank: entry.placementRank,
        prizeAwarded: entry.prizeAwarded,
        published: entry.published,
        dirty: false,
      });
    }

    setRows(nextRows);
  }, [selectedId, regs, leaderboards]);

  const filteredLiveRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = rows.filter((r) => {
      if (!q) return true;
      const inTeammates = r.teammates.some(
        (tm) =>
          tm.ign.toLowerCase().includes(q) || tm.freeFireUid.toLowerCase().includes(q)
      );
      return (
        r.ign.toLowerCase().includes(q) ||
        r.freeFireUid.toLowerCase().includes(q) ||
        r.teamName.toLowerCase().includes(q) ||
        String(r.slotNumber) === q ||
        inTeammates
      );
    });
    return filtered.sort((a, b) => {
      if (sortBy === 'kills') return b.kills - a.kills || a.placementRank - b.placementRank;
      if (sortBy === 'rank') return a.placementRank - b.placementRank || b.kills - a.kills;
      return (a.slotNumber || 999) - (b.slotNumber || 999) || a.ign.localeCompare(b.ign);
    });
  }, [rows, search, sortBy]);

  const liveTotals = useMemo(() => {
    return rows.reduce(
      (acc, r) => ({
        kills: acc.kills + (Number(r.kills) || 0),
        prize: acc.prize + (Number(r.prizeAwarded) || 0),
        dirty: acc.dirty + (r.dirty ? 1 : 0),
      }),
      { kills: 0, prize: 0, dirty: 0 }
    );
  }, [rows]);

  const updateRow = (key: string, patch: Partial<LiveRow>) => {
    setRows((prev) =>
      prev.map((r) => (r.key === key ? { ...r, ...patch, dirty: true } : r))
    );
  };

  const applyAutoCalcLive = () => {
    const pk = Math.max(0, Number(perKillRate) || 0);
    const r1 = Math.max(0, Number(rank1Prize) || 0);
    const r2 = Math.max(0, Number(rank2Prize) || 0);
    const r3 = Math.max(0, Number(rank3Prize) || 0);
    setRows((prev) =>
      prev.map((r) => ({
        ...r,
        prizeAwarded: calcPrizeAmount(r.kills, r.placementRank, pk, r1, r2, r3),
        dirty: true,
      }))
    );
    onNotify('All prizes auto-calculated!', 'success');
  };

  const handleSaveAllLive = async () => {
    if (!selectedTournament || rows.length === 0) return;
    setSaving(true);
    try {
      const drafts: KillEntryDraft[] = rows.map((r) => ({
        entryId: r.entryId,
        tournamentId: selectedTournament.id,
        tournamentTitle: selectedTournament.title,
        userId: r.userId,
        ign: r.ign,
        freeFireUid: r.freeFireUid,
        kills: Math.max(0, Number(r.kills) || 0),
        placementRank: Math.max(1, Number(r.placementRank) || 1),
        prizeAwarded: Math.max(0, Number(r.prizeAwarded) || 0),
        published: r.published,
      }));
      const count = await adminSaveMatchKillsBatch(drafts, notifyPlayers);
      await onRefresh();
      setRows((prev) => prev.map((r) => ({ ...r, dirty: false })));
      onNotify(`Saved ${count} players' kills & prizes!`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Save failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const copyText = async (value: string, label: string, keyId: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(keyId);
      setTimeout(() => setCopiedId((prev) => (prev === keyId ? null : prev)), 1500);
      onNotify(`${label} copied!`, 'info');
    } catch {
      onNotify('Copy failed.', 'error');
    }
  };

  const handleShareLive = async () => {
    if (!selectedTournament || rows.length === 0) return;
    const text = buildResultShareText(
      selectedTournament.title,
      selectedTournament.mode,
      rows.map((r) => ({
        ign: r.teamName ? `${r.teamName} (${r.ign})` : r.ign,
        freeFireUid: r.freeFireUid,
        kills: r.kills,
        placementRank: r.placementRank,
        prizeAwarded: r.prizeAwarded,
      }))
    );
    await copyText(text, 'Match result', 'share_live');
  };

  const handlePosterLive = () => {
    if (!selectedTournament || rows.length === 0) return;
    downloadResultPosterPng(
      selectedTournament.title,
      selectedTournament.mode,
      rows.map((r) => ({
        ign: r.teamName ? `${r.teamName} (${r.ign})` : r.ign,
        freeFireUid: r.freeFireUid,
        kills: r.kills,
        placementRank: r.placementRank,
        prizeAwarded: r.prizeAwarded,
      }))
    );
    onNotify('Result poster PNG downloaded!', 'success');
  };

  // --- OFFLINE QUICK CALCULATOR STATE ---
  const [calcState, setCalcState] = useState<SavedCalcState>(() => loadSavedCalc());
  const [newTeam, setNewTeam] = useState('');
  const [newIgn, setNewIgn] = useState('');
  const [newKills, setNewKills] = useState('0');
  const [newRank, setNewRank] = useState('1');

  useEffect(() => {
    try {
      localStorage.setItem(CALC_STORAGE_KEY, JSON.stringify(calcState));
    } catch {
      // ignore storage errors
    }
  }, [calcState]);

  const cPerKill = Math.max(0, Number(calcState.perKill) || 0);
  const cR1 = Math.max(0, Number(calcState.rank1) || 0);
  const cR2 = Math.max(0, Number(calcState.rank2) || 0);
  const cR3 = Math.max(0, Number(calcState.rank3) || 0);

  const calcTotals = useMemo(() => {
    return calcState.rows.reduce(
      (acc, r) => ({
        kills: acc.kills + r.kills,
        prize: acc.prize + calcPrizeAmount(r.kills, r.placementRank, cPerKill, cR1, cR2, cR3),
      }),
      { kills: 0, prize: 0 }
    );
  }, [calcState.rows, cPerKill, cR1, cR2, cR3]);

  const addCalcRow = (e: React.FormEvent) => {
    e.preventDefault();
    const team = newTeam.trim();
    const ign = newIgn.trim();
    if (!team && !ign) {
      onNotify('Enter team name or player IGN.', 'error');
      return;
    }
    const row: CalcRow = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      teamName: team,
      ign: ign || team,
      kills: Math.max(0, parseInt(newKills, 10) || 0),
      placementRank: Math.max(1, parseInt(newRank, 10) || calcState.rows.length + 1),
    };
    setCalcState((prev) => ({ ...prev, rows: [...prev.rows, row] }));
    setNewTeam('');
    setNewIgn('');
    setNewKills('0');
    setNewRank(String(row.placementRank + 1));
  };

  const updateCalcRow = (id: string, patch: Partial<CalcRow>) => {
    setCalcState((prev) => ({
      ...prev,
      rows: prev.rows.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    }));
  };

  const removeCalcRow = (id: string) => {
    setCalcState((prev) => ({
      ...prev,
      rows: prev.rows.filter((r) => r.id !== id),
    }));
  };

  const handleShareCalc = async () => {
    if (calcState.rows.length === 0) return;
    const text = buildResultShareText(
      calcState.matchTitle || 'FF ADDA Match',
      calcState.mode || 'Squad',
      calcState.rows.map((r) => ({
        ign: r.teamName && r.ign !== r.teamName ? `${r.teamName} (${r.ign})` : r.teamName || r.ign,
        freeFireUid: '',
        kills: r.kills,
        placementRank: r.placementRank,
        prizeAwarded: calcPrizeAmount(r.kills, r.placementRank, cPerKill, cR1, cR2, cR3),
      }))
    );
    await copyText(text, 'Calculation result', 'share_calc');
  };

  const handlePosterCalc = () => {
    if (calcState.rows.length === 0) return;
    downloadResultPosterPng(
      calcState.matchTitle || 'FF ADDA Match',
      calcState.mode || 'Squad',
      calcState.rows.map((r) => ({
        ign: r.teamName && r.ign !== r.teamName ? `${r.teamName} (${r.ign})` : r.teamName || r.ign,
        freeFireUid: '',
        kills: r.kills,
        placementRank: r.placementRank,
        prizeAwarded: calcPrizeAmount(r.kills, r.placementRank, cPerKill, cR1, cR2, cR3),
      }))
    );
    onNotify('Result poster PNG downloaded!', 'success');
  };

  return (
    <div className="min-h-screen bg-[#09090B] text-zinc-100 pb-28">
      {/* Standalone Top Header */}
      <header className="sticky top-0 z-30 bg-[#09090B]/95 backdrop-blur-md border-b border-zinc-800">
        <div className="max-w-4xl mx-auto px-3 sm:px-5 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onExit}
              className="h-9 w-9 shrink-0 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-orange-500/50 flex items-center justify-center text-zinc-300 cursor-pointer"
              aria-label="Back"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <Crosshair className="w-4 h-4 text-[#A3FF12] shrink-0" />
                <h1 className="font-display font-extrabold text-lg sm:text-xl tracking-wide truncate leading-none">
                  FF ADDA <span className="text-orange-400">Kills</span>
                </h1>
              </div>
              <p className="text-[10px] text-zinc-400 truncate">
                Team Name · Slot · Kill &amp; Prize Calculator
              </p>
            </div>
          </div>

          <PWAInstallButton appName="FF ADDA Kills" label="Install App" compact />
        </div>

        {/* Mode Tabs */}
        <div className="max-w-4xl mx-auto px-3 sm:px-5 pb-2.5 flex gap-2">
          <button
            type="button"
            onClick={() => setTab('live')}
            className={`flex-1 h-9 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 border cursor-pointer transition-colors ${
              tab === 'live'
                ? 'bg-orange-500 text-zinc-950 border-orange-400'
                : 'bg-[#111115] text-zinc-300 border-zinc-800 hover:border-zinc-700'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            Live Match Sheet
          </button>
          <button
            type="button"
            onClick={() => setTab('calc')}
            className={`flex-1 h-9 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 border cursor-pointer transition-colors ${
              tab === 'calc'
                ? 'bg-[#A3FF12] text-zinc-950 border-[#A3FF12]'
                : 'bg-[#111115] text-zinc-300 border-zinc-800 hover:border-zinc-700'
            }`}
          >
            <Calculator className="w-3.5 h-3.5" />
            Quick Calculator
          </button>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-3 sm:px-5 py-4 space-y-4">
        {/* TAB 1: LIVE MATCH SHEET */}
        {tab === 'live' && (
          <>
            {!authReady ? (
              <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-8 text-center text-xs text-zinc-400">
                Checking access...
              </div>
            ) : !signedIn ? (
              <div className="bg-[#111115] border border-orange-500/35 rounded-2xl p-6 text-center space-y-3">
                <ShieldCheck className="w-9 h-9 text-orange-400 mx-auto" />
                <h2 className="text-xl font-display font-bold">Admin Sign-In Required</h2>
                <p className="text-xs text-zinc-400 max-w-sm mx-auto">
                  Live match players, team names, slots ও kills সেভ করতে Owner/Admin অ্যাকাউন্ট দিয়ে সাইন ইন করুন। অথবা <b>Quick Calculator</b> দিয়ে অফলাইনেই হিসাব করুন।
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={onRequireAuth}
                    className="h-10 px-5 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-bold text-xs cursor-pointer"
                  >
                    Sign In as Admin
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('calc')}
                    className="h-10 px-4 rounded-xl bg-zinc-900 border border-zinc-700 text-xs text-zinc-200 cursor-pointer"
                  >
                    Use Quick Calculator
                  </button>
                </div>
              </div>
            ) : !isAdmin ? (
              <div className="bg-[#111115] border border-red-500/35 rounded-2xl p-6 text-center space-y-3">
                <ShieldCheck className="w-9 h-9 text-red-400 mx-auto" />
                <h2 className="text-xl font-display font-bold">Admin Access Only</h2>
                <p className="text-xs text-zinc-400">
                  Signed in as <span className="font-mono text-zinc-200">{userEmail}</span>. Live match data শুধুমাত্র Admin-এর জন্য।
                </p>
                <button
                  type="button"
                  onClick={() => setTab('calc')}
                  className="h-10 px-5 rounded-xl bg-[#A3FF12] text-zinc-950 font-bold text-xs cursor-pointer"
                >
                  Open Quick Calculator
                </button>
              </div>
            ) : (
              <>
                {/* Match Picker + Search */}
                <section className="bg-[#111115] border border-zinc-800 rounded-2xl p-3.5 sm:p-4 space-y-3">
                  <div className="flex items-center gap-2">
                    <select
                      value={selectedId}
                      onChange={(e) => setSelectedId(e.target.value)}
                      className="flex-1 h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-700 focus:border-orange-500 focus:outline-none text-xs sm:text-sm font-semibold text-zinc-100"
                    >
                      {tournaments.length === 0 && <option value="">No tournaments</option>}
                      {tournaments.map((t) => (
                        <option key={t.id} value={t.id}>
                          [{t.status}] {t.title} ({t.mode}) · {t.filledSlots} joined
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={loadingRegs || !selectedId}
                      onClick={() => void fetchRegs(selectedId)}
                      className="h-10 w-10 shrink-0 rounded-xl bg-zinc-900 border border-zinc-700 hover:border-orange-500/50 flex items-center justify-center text-zinc-200 cursor-pointer disabled:opacity-50"
                      title="Refresh players"
                    >
                      <RefreshCw className={`w-4 h-4 ${loadingRegs ? 'animate-spin' : ''}`} />
                    </button>
                  </div>

                  {/* Prize Calculator Rates */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-zinc-400">Per Kill (₹)</span>
                      <input
                        type="number"
                        min={0}
                        value={perKillRate}
                        onChange={(e) => setPerKillRate(e.target.value)}
                        className="w-full h-9 px-2.5 rounded-lg bg-[#09090B] border border-zinc-800 text-xs font-mono text-[#A3FF12]"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-zinc-400">1st Prize (₹)</span>
                      <input
                        type="number"
                        min={0}
                        value={rank1Prize}
                        onChange={(e) => setRank1Prize(e.target.value)}
                        className="w-full h-9 px-2.5 rounded-lg bg-[#09090B] border border-zinc-800 text-xs font-mono text-zinc-100"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-zinc-400">2nd Prize (₹)</span>
                      <input
                        type="number"
                        min={0}
                        value={rank2Prize}
                        onChange={(e) => setRank2Prize(e.target.value)}
                        className="w-full h-9 px-2.5 rounded-lg bg-[#09090B] border border-zinc-800 text-xs font-mono text-zinc-100"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-zinc-400">3rd Prize (₹)</span>
                      <input
                        type="number"
                        min={0}
                        value={rank3Prize}
                        onChange={(e) => setRank3Prize(e.target.value)}
                        className="w-full h-9 px-2.5 rounded-lg bg-[#09090B] border border-zinc-800 text-xs font-mono text-zinc-100"
                      />
                    </label>
                    <div className="col-span-2 sm:col-span-1 flex items-end">
                      <button
                        type="button"
                        onClick={applyAutoCalcLive}
                        disabled={rows.length === 0}
                        className="w-full h-9 px-3 rounded-lg bg-[#A3FF12]/15 border border-[#A3FF12]/40 hover:bg-[#A3FF12]/25 text-[#A3FF12] font-bold text-xs inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <Calculator className="w-3.5 h-3.5" />
                        Auto Calc
                      </button>
                    </div>
                  </div>

                  {/* Search + Sort */}
                  <div className="flex flex-wrap gap-2">
                    <div className="relative flex-1 min-w-[180px]">
                      <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search slot, team, IGN, UID..."
                        className="w-full h-9 pl-8 pr-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-xs text-zinc-100"
                      />
                    </div>
                    <select
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as 'slot' | 'kills' | 'rank')}
                      className="h-9 px-2.5 rounded-xl bg-[#09090B] border border-zinc-800 text-xs text-zinc-200"
                    >
                      <option value="slot">Sort: Slot #</option>
                      <option value="kills">Sort: Kills</option>
                      <option value="rank">Sort: Rank</option>
                    </select>
                  </div>
                </section>

                {/* Live KPI Bar */}
                <div className="grid grid-cols-3 gap-2">
                  <div className="bg-[#111115] border border-zinc-800 rounded-xl p-2.5 text-center">
                    <p className="text-[10px] text-zinc-500 uppercase">Teams/Players</p>
                    <p className="font-display font-bold text-xl tabular-nums">{rows.length}</p>
                  </div>
                  <div className="bg-[#111115] border border-orange-500/30 rounded-xl p-2.5 text-center">
                    <p className="text-[10px] text-orange-400 uppercase">Total Kills</p>
                    <p className="font-display font-bold text-xl text-orange-400 tabular-nums">
                      {liveTotals.kills}
                    </p>
                  </div>
                  <div className="bg-[#111115] border border-[#A3FF12]/30 rounded-xl p-2.5 text-center">
                    <p className="text-[10px] text-[#A3FF12] uppercase">Total Prize</p>
                    <p className="font-display font-bold text-xl text-[#A3FF12] tabular-nums">
                      {formatCurrency(liveTotals.prize)}
                    </p>
                  </div>
                </div>

                {/* Player / Team Cards */}
                {loadingRegs ? (
                  <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-8 text-center text-xs text-zinc-400">
                    Loading players &amp; team names...
                  </div>
                ) : filteredLiveRows.length === 0 ? (
                  <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-8 text-center text-xs text-zinc-500">
                    No players found in this tournament.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {filteredLiveRows.map((row) => {
                      const placementPts = getPlacementPoints(row.placementRank);
                      const totalPts = row.kills + placementPts;
                      return (
                        <article
                          key={row.key}
                          className={`bg-[#111115] border rounded-2xl p-3.5 space-y-2.5 ${
                            row.dirty ? 'border-orange-500/60' : 'border-zinc-800'
                          }`}
                        >
                          {/* Header: Slot + Team + Leader */}
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-start gap-2.5 min-w-0">
                              <span className="shrink-0 h-9 min-w-[38px] px-2 rounded-xl bg-orange-500/15 border border-orange-500/40 text-orange-400 font-display font-extrabold text-base flex items-center justify-center tabular-nums">
                                #{row.slotNumber || '-'}
                              </span>
                              <div className="min-w-0">
                                {row.teamName && (
                                  <p className="text-xs font-extrabold text-[#A3FF12] uppercase tracking-wide truncate">
                                    {row.teamName}
                                  </p>
                                )}
                                <p className="text-sm font-bold text-zinc-100 truncate">
                                  {row.ign}
                                </p>
                                {row.freeFireUid && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void copyText(row.freeFireUid, 'FF UID', `uid_${row.key}`)
                                    }
                                    className="inline-flex items-center gap-1 text-[11px] font-mono text-zinc-400 hover:text-zinc-200 cursor-pointer"
                                  >
                                    UID: {row.freeFireUid}
                                    {copiedId === `uid_${row.key}` ? (
                                      <Check className="w-3 h-3 text-[#A3FF12]" />
                                    ) : (
                                      <Copy className="w-3 h-3" />
                                    )}
                                  </button>
                                )}
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <p className="text-[10px] text-zinc-500 uppercase">Points</p>
                              <p className="font-mono font-bold text-xs text-zinc-200 tabular-nums">
                                {totalPts} pts
                              </p>
                              {row.dirty && (
                                <span className="text-[10px] text-orange-400 font-semibold">
                                  Unsaved
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Teammates List */}
                          {row.teammates.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-0.5">
                              {row.teammates.map((tm, idx) => (
                                <button
                                  key={`${row.key}_tm_${idx}`}
                                  type="button"
                                  onClick={() =>
                                    void copyText(
                                      tm.freeFireUid || tm.ign,
                                      `${tm.ign} UID`,
                                      `tm_${row.key}_${idx}`
                                    )
                                  }
                                  className="px-2 py-1 rounded-lg bg-[#09090B] border border-zinc-800 hover:border-zinc-600 text-[10px] text-zinc-300 inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <span className="font-semibold text-zinc-100">{tm.ign}</span>
                                  {tm.freeFireUid && (
                                    <span className="font-mono text-zinc-500">
                                      ({tm.freeFireUid})
                                    </span>
                                  )}
                                </button>
                              ))}
                            </div>
                          )}

                          {/* Touch-friendly Controls: Kills / Rank / Prize */}
                          <div className="grid grid-cols-3 gap-2 pt-1">
                            {/* Kills Counter */}
                            <div className="space-y-0.5">
                              <span className="text-[10px] text-zinc-400 font-semibold">Kills</span>
                              <div className="flex items-center h-9 rounded-xl bg-[#09090B] border border-zinc-700 overflow-hidden">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateRow(row.key, { kills: Math.max(0, row.kills - 1) })
                                  }
                                  className="w-8 h-full flex items-center justify-center text-zinc-300 hover:bg-zinc-800 cursor-pointer"
                                  aria-label="Decrease kills"
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                </button>
                                <input
                                  type="number"
                                  min={0}
                                  value={row.kills}
                                  onChange={(e) =>
                                    updateRow(row.key, {
                                      kills: Math.max(0, parseInt(e.target.value, 10) || 0),
                                    })
                                  }
                                  className="flex-1 min-w-0 h-full bg-transparent text-center font-mono font-bold text-sm text-orange-400 focus:outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => updateRow(row.key, { kills: row.kills + 1 })}
                                  className="w-8 h-full flex items-center justify-center text-zinc-300 hover:bg-zinc-800 cursor-pointer"
                                  aria-label="Increase kills"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            {/* Rank */}
                            <div className="space-y-0.5">
                              <span className="text-[10px] text-zinc-400 font-semibold">Rank #</span>
                              <input
                                type="number"
                                min={1}
                                max={100}
                                value={row.placementRank}
                                onChange={(e) =>
                                  updateRow(row.key, {
                                    placementRank: Math.max(
                                      1,
                                      parseInt(e.target.value, 10) || 1
                                    ),
                                  })
                                }
                                className="w-full h-9 px-2 rounded-xl bg-[#09090B] border border-zinc-700 text-center font-mono font-bold text-sm text-zinc-100 focus:border-orange-500 focus:outline-none"
                              />
                            </div>

                            {/* Prize */}
                            <div className="space-y-0.5">
                              <span className="text-[10px] text-zinc-400 font-semibold">Prize (₹)</span>
                              <input
                                type="number"
                                min={0}
                                value={row.prizeAwarded}
                                onChange={(e) =>
                                  updateRow(row.key, {
                                    prizeAwarded: Math.max(0, Number(e.target.value) || 0),
                                  })
                                }
                                className="w-full h-9 px-2 rounded-xl bg-[#09090B] border border-zinc-700 text-center font-mono font-bold text-sm text-[#A3FF12] focus:border-[#A3FF12] focus:outline-none"
                              />
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}

                {/* Sticky Bottom Save / Share Bar */}
                {rows.length > 0 && (
                  <div className="fixed bottom-0 left-0 right-0 z-30 bg-[#09090B]/95 backdrop-blur-md border-t border-zinc-800 px-3 py-2.5 pb-safe">
                    <div className="max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-1.5 text-[11px] text-zinc-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={notifyPlayers}
                          onChange={(e) => setNotifyPlayers(e.target.checked)}
                          className="accent-[#A3FF12]"
                        />
                        Notify players
                      </label>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleShareLive()}
                          className="h-9 px-3 rounded-xl bg-zinc-900 border border-zinc-700 text-xs font-semibold text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                          Copy
                        </button>
                        <button
                          type="button"
                          onClick={handlePosterLive}
                          className="h-9 px-3 rounded-xl bg-zinc-900 border border-zinc-700 text-xs font-semibold text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <ImageDown className="w-3.5 h-3.5" />
                          Poster
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleSaveAllLive()}
                          className="h-9 px-4 rounded-xl bg-[#A3FF12] hover:bg-[#b5ff3b] disabled:opacity-50 text-zinc-950 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Save className="w-3.5 h-3.5" />
                          {saving
                            ? 'Saving...'
                            : liveTotals.dirty > 0
                              ? `Save (${liveTotals.dirty})`
                              : 'Save All'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </>
        )}

        {/* TAB 2: OFFLINE QUICK CALCULATOR */}
        {tab === 'calc' && (
          <div className="space-y-4">
            <section className="bg-[#111115] border border-[#A3FF12]/30 rounded-2xl p-3.5 sm:p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display font-bold text-xl text-zinc-100">
                    Offline Kill &amp; Prize Calculator
                  </h2>
                  <p className="text-[11px] text-zinc-400">
                    কোনো Firebase সীমা খরচ হবে না — ফোনেই সেভ থাকবে।
                  </p>
                </div>
                {calcState.rows.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setCalcState((prev) => ({ ...prev, rows: [] }))
                    }
                    className="h-8 px-2.5 rounded-lg bg-zinc-900 border border-zinc-700 text-[11px] text-red-300 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Clear
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                <label className="col-span-2 sm:col-span-2 space-y-0.5">
                  <span className="text-[10px] text-zinc-400">Match Name</span>
                  <input
                    value={calcState.matchTitle}
                    onChange={(e) =>
                      setCalcState((prev) => ({ ...prev, matchTitle: e.target.value }))
                    }
                    className="w-full h-9 px-2.5 rounded-lg bg-[#09090B] border border-zinc-800 text-xs text-zinc-100"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[10px] text-zinc-400">Per Kill ₹</span>
                  <input
                    type="number"
                    min={0}
                    value={calcState.perKill}
                    onChange={(e) =>
                      setCalcState((prev) => ({ ...prev, perKill: e.target.value }))
                    }
                    className="w-full h-9 px-2.5 rounded-lg bg-[#09090B] border border-zinc-800 text-xs font-mono text-[#A3FF12]"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[10px] text-zinc-400">1st ₹</span>
                  <input
                    type="number"
                    min={0}
                    value={calcState.rank1}
                    onChange={(e) =>
                      setCalcState((prev) => ({ ...prev, rank1: e.target.value }))
                    }
                    className="w-full h-9 px-2.5 rounded-lg bg-[#09090B] border border-zinc-800 text-xs font-mono text-zinc-100"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[10px] text-zinc-400">2nd ₹</span>
                  <input
                    type="number"
                    min={0}
                    value={calcState.rank2}
                    onChange={(e) =>
                      setCalcState((prev) => ({ ...prev, rank2: e.target.value }))
                    }
                    className="w-full h-9 px-2.5 rounded-lg bg-[#09090B] border border-zinc-800 text-xs font-mono text-zinc-100"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[10px] text-zinc-400">3rd ₹</span>
                  <input
                    type="number"
                    min={0}
                    value={calcState.rank3}
                    onChange={(e) =>
                      setCalcState((prev) => ({ ...prev, rank3: e.target.value }))
                    }
                    className="w-full h-9 px-2.5 rounded-lg bg-[#09090B] border border-zinc-800 text-xs font-mono text-zinc-100"
                  />
                </label>
              </div>
            </section>

            {/* Quick Add Form */}
            <form
              onSubmit={addCalcRow}
              className="bg-[#111115] border border-zinc-800 rounded-2xl p-3.5 grid grid-cols-2 sm:grid-cols-12 gap-2 items-end"
            >
              <label className="col-span-2 sm:col-span-4 space-y-0.5">
                <span className="text-[10px] text-zinc-400">Team Name</span>
                <input
                  value={newTeam}
                  onChange={(e) => setNewTeam(e.target.value)}
                  placeholder="e.g. Team Shadow"
                  className="w-full h-9 px-2.5 rounded-xl bg-[#09090B] border border-zinc-800 text-xs text-zinc-100"
                />
              </label>
              <label className="col-span-2 sm:col-span-3 space-y-0.5">
                <span className="text-[10px] text-zinc-400">Player IGN</span>
                <input
                  value={newIgn}
                  onChange={(e) => setNewIgn(e.target.value)}
                  placeholder="Optional"
                  className="w-full h-9 px-2.5 rounded-xl bg-[#09090B] border border-zinc-800 text-xs text-zinc-100"
                />
              </label>
              <label className="sm:col-span-2 space-y-0.5">
                <span className="text-[10px] text-zinc-400">Kills</span>
                <input
                  type="number"
                  min={0}
                  value={newKills}
                  onChange={(e) => setNewKills(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-xl bg-[#09090B] border border-zinc-800 text-xs font-mono text-orange-400"
                />
              </label>
              <label className="sm:col-span-1 space-y-0.5">
                <span className="text-[10px] text-zinc-400">Rank</span>
                <input
                  type="number"
                  min={1}
                  value={newRank}
                  onChange={(e) => setNewRank(e.target.value)}
                  className="w-full h-9 px-2 rounded-xl bg-[#09090B] border border-zinc-800 text-xs font-mono text-zinc-100"
                />
              </label>
              <button
                type="submit"
                className="col-span-2 sm:col-span-2 h-9 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-bold text-xs inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </form>

            {/* Calc Summary */}
            <div className="grid grid-cols-3 gap-2">
              <div className="bg-[#111115] border border-zinc-800 rounded-xl p-2.5 text-center">
                <p className="text-[10px] text-zinc-500 uppercase">Entries</p>
                <p className="font-display font-bold text-xl tabular-nums">
                  {calcState.rows.length}
                </p>
              </div>
              <div className="bg-[#111115] border border-orange-500/30 rounded-xl p-2.5 text-center">
                <p className="text-[10px] text-orange-400 uppercase">Total Kills</p>
                <p className="font-display font-bold text-xl text-orange-400 tabular-nums">
                  {calcTotals.kills}
                </p>
              </div>
              <div className="bg-[#111115] border border-[#A3FF12]/30 rounded-xl p-2.5 text-center">
                <p className="text-[10px] text-[#A3FF12] uppercase">Total Prize</p>
                <p className="font-display font-bold text-xl text-[#A3FF12] tabular-nums">
                  {formatCurrency(calcTotals.prize)}
                </p>
              </div>
            </div>

            {/* Calc Rows */}
            {calcState.rows.length === 0 ? (
              <div className="bg-[#111115] border border-dashed border-zinc-800 rounded-2xl p-8 text-center text-xs text-zinc-500">
                ওপর থেকে Team Name ও Kills দিয়ে যোগ করুন — অটোমেটিক Prize হিসাব হয়ে যাবে।
              </div>
            ) : (
              <div className="space-y-2">
                {calcState.rows.map((r) => {
                  const prize = calcPrizeAmount(r.kills, r.placementRank, cPerKill, cR1, cR2, cR3);
                  return (
                    <div
                      key={r.id}
                      className="bg-[#111115] border border-zinc-800 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-zinc-100 truncate">
                          {r.teamName || r.ign}
                        </p>
                        {r.teamName && r.ign && r.ign !== r.teamName && (
                          <p className="text-[11px] text-zinc-400 truncate">{r.ign}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="flex items-center h-8 rounded-lg bg-[#09090B] border border-zinc-700 overflow-hidden">
                          <button
                            type="button"
                            onClick={() => updateCalcRow(r.id, { kills: Math.max(0, r.kills - 1) })}
                            className="w-7 h-full flex items-center justify-center text-zinc-300 hover:bg-zinc-800 cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="w-8 text-center font-mono font-bold text-xs text-orange-400">
                            {r.kills}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateCalcRow(r.id, { kills: r.kills + 1 })}
                            className="w-7 h-full flex items-center justify-center text-zinc-300 hover:bg-zinc-800 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>

                        <input
                          type="number"
                          min={1}
                          value={r.placementRank}
                          onChange={(e) =>
                            updateCalcRow(r.id, {
                              placementRank: Math.max(1, parseInt(e.target.value, 10) || 1),
                            })
                          }
                          className="w-12 h-8 px-1.5 rounded-lg bg-[#09090B] border border-zinc-700 text-center font-mono text-xs text-zinc-100"
                          title="Rank"
                        />

                        <span className="min-w-[54px] text-right font-mono font-bold text-sm text-[#A3FF12] tabular-nums">
                          {formatCurrency(prize)}
                        </span>

                        <button
                          type="button"
                          onClick={() => removeCalcRow(r.id)}
                          className="w-8 h-8 rounded-lg bg-zinc-900 border border-zinc-800 hover:border-red-500/40 flex items-center justify-center text-red-400 cursor-pointer"
                          aria-label="Remove"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Calc Sticky Footer */}
            {calcState.rows.length > 0 && (
              <div className="fixed bottom-0 left-0 right-0 z-30 bg-[#09090B]/95 backdrop-blur-md border-t border-zinc-800 px-3 py-2.5 pb-safe">
                <div className="max-w-4xl mx-auto flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => void handleShareCalc()}
                    className="h-9 px-4 rounded-xl bg-zinc-900 border border-zinc-700 text-xs font-semibold text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    Copy Result
                  </button>
                  <button
                    type="button"
                    onClick={handlePosterCalc}
                    className="h-9 px-4 rounded-xl bg-[#A3FF12] hover:bg-[#b5ff3b] text-zinc-950 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ImageDown className="w-3.5 h-3.5" />
                    Poster PNG
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
};
