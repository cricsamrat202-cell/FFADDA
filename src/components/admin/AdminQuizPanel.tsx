import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Brain,
  Calculator,
  Check,
  Edit3,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Trash2,
  Trophy,
  Wallet as WalletIcon,
  X,
} from 'lucide-react';
import type { PlatformConfig, QuizEntry, QuizStatus, QuizTournament } from '../../types';
import { formatCurrency } from '../../lib/constants';
import {
  adminAdjustWalletBalance,
  adminAwardQuizPrize,
  adminRefundQuizEntry,
  deleteQuizTournamentAdmin,
  loadQuizEntries,
  loadQuizTournaments,
  savePlatformConfig,
  saveQuizTournamentAdmin,
} from '../../lib/firestoreService';
import { formatQuizTimeSec } from '../../lib/quizQuestions';

interface AdminQuizPanelProps {
  config: PlatformConfig;
  onPlatformRefresh: () => Promise<void>;
  onRefreshAdmin: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export const AdminQuizPanel: React.FC<AdminQuizPanelProps> = ({
  config,
  onPlatformRefresh,
  onRefreshAdmin,
  onNotify,
}) => {
  const [quizzes, setQuizzes] = useState<QuizTournament[]>([]);
  const [loading, setLoading] = useState(true);
  const [togglingGlobal, setTogglingGlobal] = useState(false);

  // Selected quiz & entries
  const [selectedQuizId, setSelectedQuizId] = useState<string>('');
  const [entries, setEntries] = useState<QuizEntry[]>([]);
  const [entriesLoading, setEntriesLoading] = useState(false);

  // Create / Edit Form
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [entryType, setEntryType] = useState<'Free' | 'Paid'>('Paid');
  const [entryFee, setEntryFee] = useState('5');
  const [prizePool, setPrizePool] = useState('100');
  const [maxSlots, setMaxSlots] = useState('50');
  const [questionCount, setQuestionCount] = useState('10');
  const [secondsPerQuestion, setSecondsPerQuestion] = useState('8');
  const [status, setStatus] = useState<QuizStatus>('Live');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Calculator state
  const [calcCommissionPct, setCalcCommissionPct] = useState('20');
  const [calcRank1Pct, setCalcRank1Pct] = useState('50');
  const [calcRank2Pct, setCalcRank2Pct] = useState('30');
  const [calcRank3Pct, setCalcRank3Pct] = useState('20');
  const [calcQuickPlayers, setCalcQuickPlayers] = useState('20');
  const [calcQuickFee, setCalcQuickFee] = useState('5');

  // Action busy
  const [payingBusy, setPayingBusy] = useState<string | null>(null);

  // Manual Debit / Credit modal
  const [walletModal, setWalletModal] = useState<QuizEntry | null>(null);
  const [adjDir, setAdjDir] = useState<'credit' | 'debit'>('credit');
  const [adjBucket, setAdjBucket] = useState<'winningBalance' | 'availableBalance'>('winningBalance');
  const [adjAmount, setAdjAmount] = useState('10');
  const [adjReason, setAdjReason] = useState('');
  const [adjBusy, setAdjBusy] = useState(false);

  const quizEnabled = config.quizEnabled !== false;

  const refreshQuizzes = useCallback(async () => {
    setLoading(true);
    try {
      const list = await loadQuizTournaments();
      setQuizzes(list);
      if (list.length > 0 && !list.some((q) => q.id === selectedQuizId)) {
        setSelectedQuizId(list[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedQuizId]);

  const refreshEntries = useCallback(async (quizId: string) => {
    if (!quizId) {
      setEntries([]);
      return;
    }
    setEntriesLoading(true);
    try {
      const list = await loadQuizEntries(quizId);
      setEntries(list);
    } finally {
      setEntriesLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshQuizzes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (selectedQuizId) {
      void refreshEntries(selectedQuizId);
    }
  }, [selectedQuizId, refreshEntries]);

  const selectedQuiz = useMemo(
    () => quizzes.find((q) => q.id === selectedQuizId) || null,
    [quizzes, selectedQuizId]
  );

  const completedEntries = useMemo(
    () => entries.filter((e) => e.status === 'completed'),
    [entries]
  );

  // Live tournament prize & profit math
  const poolStats = useMemo(() => {
    const collected = entries.reduce((sum, e) => sum + (e.refunded ? 0 : Number(e.entryFeePaid) || 0), 0);
    const basePool = collected > 0 ? collected : Number(selectedQuiz?.prizePool || 0);
    const commPct = Math.max(0, Math.min(90, Number(calcCommissionPct) || 0));
    const adminProfit = collected > 0 ? Number(((collected * commPct) / 100).toFixed(2)) : 0;
    const netPrizePool = collected > 0 ? Number((collected - adminProfit).toFixed(2)) : basePool;
    const r1 = Math.max(0, Number(calcRank1Pct) || 0);
    const r2 = Math.max(0, Number(calcRank2Pct) || 0);
    const r3 = Math.max(0, Number(calcRank3Pct) || 0);
    const pSum = r1 + r2 + r3 || 100;
    return {
      collected,
      adminProfit,
      netPrizePool,
      rank1Amt: Math.floor((netPrizePool * r1) / pSum),
      rank2Amt: Math.floor((netPrizePool * r2) / pSum),
      rank3Amt: Math.floor((netPrizePool * r3) / pSum),
    };
  }, [entries, selectedQuiz, calcCommissionPct, calcRank1Pct, calcRank2Pct, calcRank3Pct]);

  // Standalone Quick Calculator math
  const quickCalc = useMemo(() => {
    const players = Math.max(0, Number(calcQuickPlayers) || 0);
    const fee = Math.max(0, Number(calcQuickFee) || 0);
    const commPct = Math.max(0, Math.min(90, Number(calcCommissionPct) || 0));
    const total = players * fee;
    const profit = Number(((total * commPct) / 100).toFixed(2));
    const net = Number((total - profit).toFixed(2));
    return { total, profit, net };
  }, [calcQuickPlayers, calcQuickFee, calcCommissionPct]);

  const handleToggleGlobal = async () => {
    setTogglingGlobal(true);
    try {
      await savePlatformConfig({
        ...config,
        quizEnabled: !quizEnabled,
      });
      await onPlatformRefresh();
      onNotify(!quizEnabled ? 'Quiz Arena turned ON!' : 'Quiz Arena turned OFF (Paused).', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to toggle Quiz Arena.', 'error');
    } finally {
      setTogglingGlobal(false);
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setEntryType('Paid');
    setEntryFee('5');
    setPrizePool('100');
    setMaxSlots('50');
    setQuestionCount('10');
    setSecondsPerQuestion('8');
    setStatus('Live');
    setNotes('');
  };

  const startEdit = (q: QuizTournament) => {
    setEditingId(q.id);
    setTitle(q.title);
    setEntryType(q.entryType);
    setEntryFee(String(q.entryFee));
    setPrizePool(String(q.prizePool));
    setMaxSlots(String(q.maxSlots));
    setQuestionCount(String(q.questionCount));
    setSecondsPerQuestion(String(q.secondsPerQuestion));
    setStatus(q.status);
    setNotes(q.notes || '');
  };

  const handleSaveQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const id = await saveQuizTournamentAdmin({
        id: editingId || undefined,
        title,
        entryType,
        entryFee: Number(entryFee) || 0,
        prizePool: Number(prizePool) || 0,
        maxSlots: Number(maxSlots) || 50,
        questionCount: Number(questionCount) || 10,
        secondsPerQuestion: Number(secondsPerQuestion) || 8,
        status,
        notes,
      });
      onNotify(editingId ? 'Quiz updated!' : 'Quiz Tournament created!', 'success');
      resetForm();
      await refreshQuizzes();
      setSelectedQuizId(id);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save quiz.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatus = async (q: QuizTournament, nextStatus: QuizStatus) => {
    try {
      await saveQuizTournamentAdmin({
        id: q.id,
        title: q.title,
        entryType: q.entryType,
        entryFee: q.entryFee,
        prizePool: q.prizePool,
        maxSlots: q.maxSlots,
        questionCount: q.questionCount,
        secondsPerQuestion: q.secondsPerQuestion,
        status: nextStatus,
        notes: q.notes,
      });
      onNotify(`Status set to ${nextStatus}`, 'success');
      await refreshQuizzes();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Status update failed.', 'error');
    }
  };

  const handleDeleteQuiz = async (q: QuizTournament) => {
    try {
      await deleteQuizTournamentAdmin(q.id);
      onNotify(`Deleted "${q.title}"`, 'info');
      if (selectedQuizId === q.id) setSelectedQuizId('');
      await refreshQuizzes();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    }
  };

  const handleAwardSingle = async (entry: QuizEntry, amount: number, rankLabel: string) => {
    if (!selectedQuiz) return;
    if (amount <= 0) {
      onNotify('Enter a prize amount above ₹0.', 'error');
      return;
    }
    setPayingBusy(entry.id);
    try {
      await adminAwardQuizPrize(entry, selectedQuiz.title, amount, rankLabel);
      onNotify(`Paid ₹${amount} to ${entry.ign} (${rankLabel})!`, 'success');
      await refreshEntries(selectedQuiz.id);
      await onRefreshAdmin();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Prize payout failed.', 'error');
    } finally {
      setPayingBusy(null);
    }
  };

  const handlePayTop3 = async () => {
    if (!selectedQuiz) return;
    const amounts = [poolStats.rank1Amt, poolStats.rank2Amt, poolStats.rank3Amt];
    const labels = ['Rank #1', 'Rank #2', 'Rank #3'];
    const targets = completedEntries.slice(0, 3).filter((e, idx) => !e.prizePaid && amounts[idx] > 0);
    if (targets.length === 0) {
      onNotify('No unpaid top-3 winners with prize > ₹0.', 'info');
      return;
    }
    setPayingBusy('top3');
    let paidCount = 0;
    try {
      for (let i = 0; i < Math.min(3, completedEntries.length); i++) {
        const entry = completedEntries[i];
        const amt = amounts[i];
        if (!entry.prizePaid && amt > 0) {
          await adminAwardQuizPrize(entry, selectedQuiz.title, amt, labels[i]);
          paidCount += 1;
        }
      }
      onNotify(`Paid ${paidCount} winner(s) automatically!`, 'success');
      await refreshEntries(selectedQuiz.id);
      await onRefreshAdmin();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Top-3 payout stopped.', 'error');
    } finally {
      setPayingBusy(null);
    }
  };

  const handleRefund = async (entry: QuizEntry) => {
    if (!selectedQuiz) return;
    setPayingBusy(`ref_${entry.id}`);
    try {
      await adminRefundQuizEntry(entry, selectedQuiz.title);
      onNotify(`Refunded ₹${entry.entryFeePaid} to ${entry.ign}`, 'success');
      await refreshEntries(selectedQuiz.id);
      await onRefreshAdmin();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Refund failed.', 'error');
    } finally {
      setPayingBusy(null);
    }
  };

  const handleWalletAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!walletModal) return;
    const amt = Number(adjAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      onNotify('Enter a valid positive amount.', 'error');
      return;
    }
    setAdjBusy(true);
    try {
      const delta = adjDir === 'credit' ? amt : -amt;
      await adminAdjustWalletBalance(
        walletModal.userId,
        walletModal.ign,
        adjBucket,
        delta,
        adjReason || `Quiz adjustment (${selectedQuiz?.title || 'FF Quiz'})`,
        adjDir === 'credit' ? 'prize_win' : 'entry_fee'
      );
      onNotify(
        `${adjDir === 'credit' ? 'Credited +' : 'Debited -'}₹${amt} for ${walletModal.ign}`,
        'success'
      );
      setWalletModal(null);
      setAdjReason('');
      await onRefreshAdmin();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Wallet adjustment failed.', 'error');
    } finally {
      setAdjBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Global Quiz ON/OFF Controller */}
      <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${quizEnabled ? 'bg-[#A3FF12]/15 text-[#A3FF12]' : 'bg-zinc-800 text-zinc-500'}`}>
            <Brain className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-display font-bold text-zinc-100">
              Free Fire Hard Quiz Arena
            </h2>
            <p className="text-xs text-zinc-400">
              10 random hard questions · 8s timer · Free &amp; Paid entry · Auto profit calculator.
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={togglingGlobal}
          onClick={() => void handleToggleGlobal()}
          className={`h-10 px-5 rounded-xl font-bold text-xs cursor-pointer transition-colors ${
            quizEnabled
              ? 'bg-[#A3FF12] hover:bg-[#b5ff3b] text-zinc-950'
              : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700'
          }`}
        >
          {togglingGlobal ? 'Updating...' : quizEnabled ? '● QUIZ IS ON (Tap to OFF)' : '○ QUIZ IS OFF (Tap to ON)'}
        </button>
      </div>

      {/* Create / Edit Quiz Form */}
      <form
        onSubmit={handleSaveQuiz}
        className="bg-[#111115] border border-orange-500/35 rounded-2xl p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-lg font-display font-bold text-zinc-100 flex items-center gap-2">
            <Plus className="w-4 h-4 text-orange-400" />
            {editingId ? 'Edit Quiz Tournament' : 'Create Quiz Tournament'}
          </h3>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs text-zinc-400 hover:text-zinc-200 cursor-pointer"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="block space-y-1 sm:col-span-2">
            <span className="text-[11px] text-zinc-400">Quiz Title *</span>
            <input
              type="text"
              required
              minLength={3}
              maxLength={100}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="FF Pro Hard Quiz #1"
              className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-sm text-zinc-100"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] text-zinc-400">Entry Type</span>
            <select
              value={entryType}
              onChange={(e) => setEntryType(e.target.value === 'Free' ? 'Free' : 'Paid')}
              className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-sm text-zinc-100"
            >
              <option value="Paid">Paid Entry</option>
              <option value="Free">Free Entry</option>
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] text-zinc-400">Entry Fee (₹)</span>
            <input
              type="number"
              min={0}
              max={5000}
              disabled={entryType === 'Free'}
              value={entryType === 'Free' ? '0' : entryFee}
              onChange={(e) => setEntryFee(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 disabled:opacity-40 text-sm text-zinc-100"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] text-zinc-400">Prize Pool (₹)</span>
            <input
              type="number"
              min={0}
              max={500000}
              value={prizePool}
              onChange={(e) => setPrizePool(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 text-sm text-zinc-100"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] text-zinc-400">Max Slots</span>
            <input
              type="number"
              min={2}
              max={1000}
              value={maxSlots}
              onChange={(e) => setMaxSlots(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 text-sm text-zinc-100"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] text-zinc-400">Questions / Match</span>
            <input
              type="number"
              min={5}
              max={25}
              value={questionCount}
              onChange={(e) => setQuestionCount(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 text-sm text-zinc-100"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] text-zinc-400">Seconds / Question</span>
            <input
              type="number"
              min={5}
              max={20}
              value={secondsPerQuestion}
              onChange={(e) => setSecondsPerQuestion(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 text-sm text-zinc-100"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] text-zinc-400">Status</span>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as QuizStatus)}
              className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 text-sm text-zinc-100"
            >
              <option value="Live">Live (Playable)</option>
              <option value="Upcoming">Upcoming</option>
              <option value="Paused">Paused</option>
              <option value="Ended">Ended</option>
            </select>
          </label>

          <label className="block space-y-1 sm:col-span-2 lg:col-span-3">
            <span className="text-[11px] text-zinc-400">Notes / Prize Rules (Optional)</span>
            <input
              type="text"
              maxLength={400}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Top 3 winners split prize pool after match ends."
              className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 text-sm text-zinc-100"
            />
          </label>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="h-10 px-5 rounded-xl bg-orange-500 hover:bg-orange-400 disabled:opacity-50 text-zinc-950 font-bold text-xs cursor-pointer"
        >
          {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Launch Quiz Tournament'}
        </button>
      </form>

      {/* Prize & Profit Calculator */}
      <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-lg font-display font-bold text-zinc-100 flex items-center gap-2">
            <Calculator className="w-5 h-5 text-[#A3FF12]" />
            Quiz Profit &amp; Prize Calculator
          </h3>
          <span className="text-[11px] text-zinc-500">Live split math</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label className="block space-y-1">
            <span className="text-[10px] text-zinc-400">Admin Profit %</span>
            <input
              type="number"
              min={0}
              max={90}
              value={calcCommissionPct}
              onChange={(e) => setCalcCommissionPct(e.target.value)}
              className="w-full h-9 px-3 rounded-lg bg-[#09090B] border border-zinc-800 text-sm font-mono text-zinc-100"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[10px] text-zinc-400">Rank #1 Split %</span>
            <input
              type="number"
              min={0}
              max={100}
              value={calcRank1Pct}
              onChange={(e) => setCalcRank1Pct(e.target.value)}
              className="w-full h-9 px-3 rounded-lg bg-[#09090B] border border-zinc-800 text-sm font-mono text-zinc-100"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[10px] text-zinc-400">Rank #2 Split %</span>
            <input
              type="number"
              min={0}
              max={100}
              value={calcRank2Pct}
              onChange={(e) => setCalcRank2Pct(e.target.value)}
              className="w-full h-9 px-3 rounded-lg bg-[#09090B] border border-zinc-800 text-sm font-mono text-zinc-100"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[10px] text-zinc-400">Rank #3 Split %</span>
            <input
              type="number"
              min={0}
              max={100}
              value={calcRank3Pct}
              onChange={(e) => setCalcRank3Pct(e.target.value)}
              className="w-full h-9 px-3 rounded-lg bg-[#09090B] border border-zinc-800 text-sm font-mono text-zinc-100"
            />
          </label>
        </div>

        {/* Quick Simulator */}
        <div className="rounded-xl bg-[#09090B] border border-zinc-800 p-3.5 grid grid-cols-2 sm:grid-cols-5 gap-3 items-end">
          <label className="block space-y-1">
            <span className="text-[10px] text-zinc-500">Sim Players</span>
            <input
              type="number"
              min={0}
              value={calcQuickPlayers}
              onChange={(e) => setCalcQuickPlayers(e.target.value)}
              className="w-full h-8 px-2.5 rounded-lg bg-[#111115] border border-zinc-800 text-xs font-mono text-zinc-100"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[10px] text-zinc-500">Sim Fee (₹)</span>
            <input
              type="number"
              min={0}
              value={calcQuickFee}
              onChange={(e) => setCalcQuickFee(e.target.value)}
              className="w-full h-8 px-2.5 rounded-lg bg-[#111115] border border-zinc-800 text-xs font-mono text-zinc-100"
            />
          </label>
          <div>
            <p className="text-[10px] text-zinc-500">Total Collected</p>
            <p className="text-sm font-mono font-bold text-zinc-100">{formatCurrency(quickCalc.total)}</p>
          </div>
          <div>
            <p className="text-[10px] text-zinc-500">Your Profit</p>
            <p className="text-sm font-mono font-bold text-[#A3FF12]">{formatCurrency(quickCalc.profit)}</p>
          </div>
          <div>
            <p className="text-[10px] text-zinc-500">Net Prize Pool</p>
            <p className="text-sm font-mono font-bold text-orange-400">{formatCurrency(quickCalc.net)}</p>
          </div>
        </div>
      </div>

      {/* Quiz List */}
      <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-lg font-display font-bold text-zinc-100">
            All Quiz Tournaments ({quizzes.length})
          </h3>
          <button
            type="button"
            onClick={() => void refreshQuizzes()}
            className="h-8 px-3 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-zinc-300 inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {quizzes.length === 0 ? (
          <p className="text-xs text-zinc-500 py-4">No quiz tournaments created yet. Use the form above!</p>
        ) : (
          <div className="space-y-2.5">
            {quizzes.map((q) => (
              <div
                key={q.id}
                onClick={() => setSelectedQuizId(q.id)}
                className={`rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3 cursor-pointer transition-colors ${
                  selectedQuizId === q.id
                    ? 'border-[#A3FF12]/60 bg-[#A3FF12]/5'
                    : 'border-zinc-800 bg-[#09090B] hover:border-zinc-700'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-zinc-100 truncate">{q.title}</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-zinc-800 text-zinc-300">
                      {q.status}
                    </span>
                    <span className="text-[11px] font-semibold text-orange-400">
                      {q.entryType === 'Free' ? 'FREE' : `₹${q.entryFee}`}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-500 mt-0.5">
                    {q.filledSlots}/{q.maxSlots} joined · Prize {formatCurrency(q.prizePool)} · {q.questionCount}Q / {q.secondsPerQuestion}s
                  </p>
                </div>

                <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                  {q.status !== 'Live' && (
                    <button
                      type="button"
                      onClick={() => void handleQuickStatus(q, 'Live')}
                      className="h-8 px-2.5 rounded-lg bg-[#A3FF12]/15 text-[#A3FF12] text-[11px] font-bold cursor-pointer"
                    >
                      Live
                    </button>
                  )}
                  {q.status === 'Live' && (
                    <button
                      type="button"
                      onClick={() => void handleQuickStatus(q, 'Paused')}
                      className="h-8 px-2.5 rounded-lg bg-zinc-800 text-zinc-300 text-[11px] font-semibold cursor-pointer"
                    >
                      Pause
                    </button>
                  )}
                  {q.status !== 'Ended' && (
                    <button
                      type="button"
                      onClick={() => void handleQuickStatus(q, 'Ended')}
                      className="h-8 px-2.5 rounded-lg bg-orange-500/15 text-orange-300 text-[11px] font-semibold cursor-pointer"
                    >
                      End
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => startEdit(q)}
                    aria-label="Edit quiz"
                    className="h-8 w-8 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-300 hover:border-orange-500 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteQuiz(q)}
                    aria-label="Delete quiz"
                    className="h-8 w-8 rounded-lg bg-red-500/10 border border-red-500/30 flex items-center justify-center text-red-400 hover:bg-red-500/20 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Selected Quiz Leaderboard & Payout Controls */}
      {selectedQuiz && (
        <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-display font-bold text-zinc-100 flex items-center gap-2">
                <Trophy className="w-5 h-5 text-[#A3FF12]" />
                {selectedQuiz.title} — Players &amp; Payouts
              </h3>
              <p className="text-xs text-zinc-400">
                Collected: <strong className="text-zinc-200">{formatCurrency(poolStats.collected)}</strong> · Admin Profit:{' '}
                <strong className="text-[#A3FF12]">{formatCurrency(poolStats.adminProfit)}</strong> · Top-3 Split:{' '}
                <strong className="text-orange-400">
                  ₹{poolStats.rank1Amt} / ₹{poolStats.rank2Amt} / ₹{poolStats.rank3Amt}
                </strong>
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void refreshEntries(selectedQuiz.id)}
                className="h-9 px-3 rounded-xl bg-zinc-900 border border-zinc-700 text-xs text-zinc-200 cursor-pointer"
              >
                Refresh
              </button>
              <button
                type="button"
                disabled={payingBusy === 'top3' || completedEntries.length === 0}
                onClick={() => void handlePayTop3()}
                className="h-9 px-4 rounded-xl bg-[#A3FF12] hover:bg-[#b5ff3b] disabled:opacity-40 text-zinc-950 font-bold text-xs cursor-pointer"
              >
                {payingBusy === 'top3' ? 'Paying...' : 'Pay Top 3 Winners'}
              </button>
            </div>
          </div>

          {entriesLoading ? (
            <p className="text-xs text-zinc-500 py-4">Loading entries...</p>
          ) : entries.length === 0 ? (
            <p className="text-xs text-zinc-500 py-4">No players joined this quiz yet.</p>
          ) : (
            <div className="space-y-2">
              {entries.map((entry, idx) => {
                const suggestedAmt =
                  idx === 0 ? poolStats.rank1Amt : idx === 1 ? poolStats.rank2Amt : idx === 2 ? poolStats.rank3Amt : 0;
                return (
                  <div
                    key={entry.id}
                    className="rounded-xl bg-[#09090B] border border-zinc-800 p-3.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-7 text-center font-mono text-xs font-bold text-orange-400">
                        #{idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-zinc-100 truncate">{entry.ign}</span>
                          <span className="text-[10px] font-mono text-zinc-500">UID: {entry.freeFireUid}</span>
                          {entry.tabSwitches > 0 && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-red-500/15 text-red-400 text-[10px] font-bold">
                              <ShieldAlert className="w-3 h-3" />
                              {entry.tabSwitches} switches
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-zinc-400 tabular-nums">
                          {entry.status === 'playing'
                            ? 'Currently playing...'
                            : `${entry.correctCount}/${entry.totalQuestions} correct · ${formatQuizTimeSec(entry.totalTimeMs)} · Score: ${entry.score} pts`}{' '}
                          · Fee ₹{entry.entryFeePaid}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {entry.prizePaid ? (
                        <span className="h-8 px-2.5 rounded-lg bg-[#A3FF12]/15 text-[#A3FF12] text-[11px] font-bold inline-flex items-center gap-1">
                          <Check className="w-3 h-3" />
                          Paid ₹{entry.prizeAmount}
                        </span>
                      ) : (
                        entry.status === 'completed' &&
                        suggestedAmt > 0 && (
                          <button
                            type="button"
                            disabled={payingBusy === entry.id}
                            onClick={() => void handleAwardSingle(entry, suggestedAmt, `Rank #${idx + 1}`)}
                            className="h-8 px-2.5 rounded-lg bg-[#A3FF12] text-zinc-950 text-[11px] font-bold cursor-pointer"
                          >
                            Pay ₹{suggestedAmt}
                          </button>
                        )
                      )}

                      {entry.entryFeePaid > 0 && !entry.refunded && (
                        <button
                          type="button"
                          disabled={payingBusy === `ref_${entry.id}`}
                          onClick={() => void handleRefund(entry)}
                          className="h-8 px-2.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Refund
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setWalletModal(entry);
                          setAdjDir('credit');
                          setAdjBucket('winningBalance');
                          setAdjAmount(suggestedAmt > 0 ? String(suggestedAmt) : '10');
                          setAdjReason('');
                        }}
                        className="h-8 px-2.5 rounded-lg bg-orange-500/15 border border-orange-500/40 text-orange-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <WalletIcon className="w-3 h-3" />
                        Debit/Credit
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Manual Player Wallet Debit / Credit Modal */}
      {walletModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => !adjBusy && setWalletModal(null)}
        >
          <form
            onSubmit={handleWalletAdjust}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-[#111115] border border-orange-500/45 rounded-2xl p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-lg font-display font-bold text-zinc-100">Debit / Credit Player</h3>
                <p className="text-xs text-orange-400 font-semibold">{walletModal.ign}</p>
              </div>
              <button
                type="button"
                onClick={() => setWalletModal(null)}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-zinc-400 hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setAdjDir('credit')}
                className={`h-9 rounded-lg text-xs font-bold border cursor-pointer ${
                  adjDir === 'credit'
                    ? 'bg-[#A3FF12] text-zinc-950 border-[#A3FF12]'
                    : 'bg-zinc-900 text-zinc-300 border-zinc-800'
                }`}
              >
                + Credit
              </button>
              <button
                type="button"
                onClick={() => setAdjDir('debit')}
                className={`h-9 rounded-lg text-xs font-bold border cursor-pointer ${
                  adjDir === 'debit'
                    ? 'bg-red-500 text-white border-red-500'
                    : 'bg-zinc-900 text-zinc-300 border-zinc-800'
                }`}
              >
                − Debit
              </button>
            </div>

            <label className="block space-y-1">
              <span className="text-[11px] text-zinc-400">Wallet Bucket</span>
              <select
                value={adjBucket}
                onChange={(e) => setAdjBucket(e.target.value as 'winningBalance' | 'availableBalance')}
                className="w-full h-9 px-3 rounded-lg bg-[#09090B] border border-zinc-800 text-xs text-zinc-100"
              >
                <option value="winningBalance">Winning Balance</option>
                <option value="availableBalance">Deposit (Available) Balance</option>
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] text-zinc-400">Amount (₹)</span>
              <input
                type="number"
                min={1}
                step="0.01"
                required
                value={adjAmount}
                onChange={(e) => setAdjAmount(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#09090B] border border-zinc-800 text-sm font-mono text-zinc-100"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] text-zinc-400">Reason</span>
              <input
                type="text"
                maxLength={120}
                value={adjReason}
                onChange={(e) => setAdjReason(e.target.value)}
                placeholder="Quiz bonus / tie-break / adjustment"
                className="w-full h-9 px-3 rounded-lg bg-[#09090B] border border-zinc-800 text-xs text-zinc-100"
              />
            </label>

            <button
              type="submit"
              disabled={adjBusy}
              className={`w-full h-10 rounded-xl font-bold text-xs cursor-pointer ${
                adjDir === 'credit' ? 'bg-[#A3FF12] text-zinc-950' : 'bg-red-600 text-white'
              }`}
            >
              {adjBusy ? 'Updating...' : `${adjDir === 'credit' ? 'Credit' : 'Debit'} ₹${adjAmount || 0}`}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
