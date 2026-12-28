import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Brain,
  Check,
  Clock,
  Crown,
  Flame,
  Play,
  RefreshCw,
  ShieldAlert,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wallet as WalletIcon,
  X,
  Zap,
} from 'lucide-react';
import type { PlatformConfig, PublicProfile, QuizEntry, QuizTournament, Wallet } from '../../types';
import { ASSETS, formatCurrency } from '../../lib/constants';
import {
  joinQuizTournament,
  loadQuizEntries,
  loadQuizTournaments,
  submitQuizAttempt,
} from '../../lib/firestoreService';
import {
  calculateQuizQuestionScore,
  formatQuizTimeSec,
  pickShuffledQuizQuestions,
  type ShuffledQuizQuestion,
} from '../../lib/quizQuestions';

interface QuizViewProps {
  config: PlatformConfig;
  signedIn: boolean;
  profile: PublicProfile | null;
  wallet: Wallet | null;
  onRequireAuth: () => void;
  onBack: () => void;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

type QuizPhase = 'lobby' | 'playing' | 'result';

function playTone(kind: 'correct' | 'wrong' | 'tick' | 'finish', enabled: boolean) {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    const now = ctx.currentTime;

    if (kind === 'correct') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.12);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.start(now);
      osc.stop(now + 0.23);
    } else if (kind === 'wrong') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(120, now + 0.2);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.start(now);
      osc.stop(now + 0.23);
    } else if (kind === 'tick') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(760, now);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.start(now);
      osc.stop(now + 0.07);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.setValueAtTime(554, now + 0.1);
      osc.frequency.setValueAtTime(659, now + 0.2);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc.start(now);
      osc.stop(now + 0.46);
    }
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 500);
  } catch {
    // ignore audio block
  }
}

export const QuizView: React.FC<QuizViewProps> = ({
  config,
  signedIn,
  profile,
  wallet,
  onRequireAuth,
  onBack,
  onRefresh,
  onNotify,
}) => {
  const [quizzes, setQuizzes] = useState<QuizTournament[]>([]);
  const [entriesByQuiz, setEntriesByQuiz] = useState<Record<string, QuizEntry[]>>({});
  const [loading, setLoading] = useState(true);
  const [expandedQuizId, setExpandedQuizId] = useState<string | null>(null);
  const [confirmQuiz, setConfirmQuiz] = useState<QuizTournament | null>(null);
  const [joining, setJoining] = useState(false);

  // Active play state
  const [phase, setPhase] = useState<QuizPhase>('lobby');
  const [activeQuiz, setActiveQuiz] = useState<QuizTournament | null>(null);
  const [activeEntryId, setActiveEntryId] = useState('');
  const [questions, setQuestions] = useState<ShuffledQuizQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [remainingMs, setRemainingMs] = useState(8000);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [locked, setLocked] = useState(false);
  const [lastPoints, setLastPoints] = useState<number | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [totalTimeMs, setTotalTimeMs] = useState(0);
  const [totalScore, setTotalScore] = useState(0);
  const [tabSwitches, setTabSwitches] = useState(0);
  const [savingResult, setSavingResult] = useState(false);
  const [soundOn, setSoundOn] = useState(true);

  const qStartRef = useRef<number>(0);
  const tickSecRef = useRef<number>(99);
  const finishedRef = useRef(false);
  const stateRef = useRef({ correctCount: 0, totalTimeMs: 0, totalScore: 0, tabSwitches: 0 });

  useEffect(() => {
    stateRef.current = { correctCount, totalTimeMs, totalScore, tabSwitches };
  }, [correctCount, totalTimeMs, totalScore, tabSwitches]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const list = await loadQuizTournaments();
      setQuizzes(list);
      if (list.length > 0 && !expandedQuizId) {
        setExpandedQuizId(list[0].id);
      }
      const entriesPairs = await Promise.all(
        list.map(async (q) => [q.id, await loadQuizEntries(q.id)] as const)
      );
      const map: Record<string, QuizEntry[]> = {};
      for (const [qid, items] of entriesPairs) {
        map[qid] = items;
      }
      setEntriesByQuiz(map);
    } finally {
      setLoading(false);
    }
  }, [expandedQuizId]);

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Anti-cheat tab switch detector during active quiz
  useEffect(() => {
    if (phase !== 'playing') return;
    const onVisChange = () => {
      if (document.hidden) {
        setTabSwitches((prev) => prev + 1);
      }
    };
    document.addEventListener('visibilitychange', onVisChange);
    return () => document.removeEventListener('visibilitychange', onVisChange);
  }, [phase]);

  const finishMatch = useCallback(
    async (
      finalCorrect: number,
      finalTimeMs: number,
      finalScore: number,
      finalSwitches: number
    ) => {
      if (finishedRef.current || !activeQuiz || !activeEntryId) return;
      finishedRef.current = true;
      setPhase('result');
      playTone('finish', soundOn);
      setSavingResult(true);
      try {
        await submitQuizAttempt(activeEntryId, {
          correctCount: finalCorrect,
          totalQuestions: questions.length || activeQuiz.questionCount,
          totalTimeMs: finalTimeMs,
          score: finalScore,
          tabSwitches: finalSwitches,
        });
        await onRefresh();
        const refreshedEntries = await loadQuizEntries(activeQuiz.id);
        setEntriesByQuiz((prev) => ({ ...prev, [activeQuiz.id]: refreshedEntries }));
        onNotify(`Quiz finished! Score: ${finalScore} pts`, 'success');
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Failed to submit quiz score.', 'error');
      } finally {
        setSavingResult(false);
      }
    },
    [activeQuiz, activeEntryId, questions.length, soundOn, onRefresh, onNotify]
  );

  const advanceQuestion = useCallback(
    (nextCorrect: number, nextTime: number, nextScore: number) => {
      if (!activeQuiz) return;
      const nextIdx = currentIdx + 1;
      if (nextIdx >= questions.length) {
        void finishMatch(nextCorrect, nextTime, nextScore, stateRef.current.tabSwitches);
      } else {
        setCurrentIdx(nextIdx);
        setSelectedOption(null);
        setLocked(false);
        setLastPoints(null);
        const maxMs = Math.max(5000, activeQuiz.secondsPerQuestion * 1000);
        setRemainingMs(maxMs);
        qStartRef.current = performance.now();
        tickSecRef.current = activeQuiz.secondsPerQuestion;
      }
    },
    [activeQuiz, currentIdx, questions.length, finishMatch]
  );

  const handleAnswer = useCallback(
    (optionIdx: number | null) => {
      if (locked || phase !== 'playing' || !activeQuiz) return;
      setLocked(true);
      setSelectedOption(optionIdx);

      const maxMs = Math.max(5000, activeQuiz.secondsPerQuestion * 1000);
      const elapsed =
        optionIdx === null ? maxMs : Math.min(maxMs, Math.max(80, Math.round(performance.now() - qStartRef.current)));
      const q = questions[currentIdx];
      const isCorrect = optionIdx !== null && q && optionIdx === q.correctOptionIndex;
      const pts = calculateQuizQuestionScore(Boolean(isCorrect), elapsed, activeQuiz.secondsPerQuestion);

      setLastPoints(pts);
      playTone(isCorrect ? 'correct' : 'wrong', soundOn);

      const nextCorrect = stateRef.current.correctCount + (isCorrect ? 1 : 0);
      const nextTime = stateRef.current.totalTimeMs + elapsed;
      const nextScore = stateRef.current.totalScore + pts;

      setCorrectCount(nextCorrect);
      setTotalTimeMs(nextTime);
      setTotalScore(nextScore);

      window.setTimeout(() => {
        advanceQuestion(nextCorrect, nextTime, nextScore);
      }, 650);
    },
    [locked, phase, activeQuiz, questions, currentIdx, soundOn, advanceQuestion]
  );

  // Per-question high-precision countdown timer
  useEffect(() => {
    if (phase !== 'playing' || locked || !activeQuiz) return;
    const maxMs = Math.max(5000, activeQuiz.secondsPerQuestion * 1000);
    const id = window.setInterval(() => {
      const elapsed = performance.now() - qStartRef.current;
      const left = Math.max(0, maxMs - elapsed);
      setRemainingMs(left);
      const secLeft = Math.ceil(left / 1000);
      if (secLeft <= 3 && secLeft > 0 && secLeft < tickSecRef.current) {
        tickSecRef.current = secLeft;
        playTone('tick', soundOn);
      }
      if (left <= 0) {
        window.clearInterval(id);
        handleAnswer(null);
      }
    }, 50);
    return () => window.clearInterval(id);
  }, [phase, locked, activeQuiz, currentIdx, soundOn, handleAnswer]);

  const handleJoinAndStart = async (quiz: QuizTournament) => {
    if (!signedIn || !profile || !wallet) {
      onRequireAuth();
      return;
    }
    setJoining(true);
    try {
      const entryId = await joinQuizTournament(quiz, profile, wallet);
      const qCount = Math.max(5, Math.min(25, quiz.questionCount || 10));
      const picked = pickShuffledQuizQuestions(qCount);
      setActiveQuiz(quiz);
      setActiveEntryId(entryId);
      setQuestions(picked);
      setCurrentIdx(0);
      setSelectedOption(null);
      setLocked(false);
      setLastPoints(null);
      setCorrectCount(0);
      setTotalTimeMs(0);
      setTotalScore(0);
      setTabSwitches(0);
      stateRef.current = { correctCount: 0, totalTimeMs: 0, totalScore: 0, tabSwitches: 0 };
      finishedRef.current = false;
      setConfirmQuiz(null);
      const maxMs = Math.max(5000, (quiz.secondsPerQuestion || 8) * 1000);
      setRemainingMs(maxMs);
      qStartRef.current = performance.now();
      tickSecRef.current = quiz.secondsPerQuestion || 8;
      setPhase('playing');
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to start quiz.', 'error');
    } finally {
      setJoining(false);
    }
  };

  const activeLeaderboard = useMemo(() => {
    if (!activeQuiz) return [];
    return entriesByQuiz[activeQuiz.id] || [];
  }, [activeQuiz, entriesByQuiz]);

  const myResultRank = useMemo(() => {
    if (!profile) return null;
    const idx = activeLeaderboard.findIndex((e) => e.userId === profile.uid);
    return idx >= 0 ? idx + 1 : null;
  }, [activeLeaderboard, profile]);

  if (config.quizEnabled === false) {
    return (
      <div className="space-y-5">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-400 hover:text-zinc-100 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>
        <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-10 text-center space-y-3">
          <Brain className="w-10 h-10 text-orange-400 mx-auto" />
          <h1 className="text-2xl font-display font-bold text-zinc-100">Quiz Arena Paused</h1>
          <p className="text-xs text-zinc-400 max-w-sm mx-auto">
            Admin has temporarily paused Free Fire Hard Quiz Tournaments. Please check back soon!
          </p>
        </div>
      </div>
    );
  }

  // --- ACTIVE QUIZ STAGE ---
  if (phase === 'playing' && activeQuiz && questions[currentIdx]) {
    const q = questions[currentIdx];
    const maxMs = Math.max(5000, activeQuiz.secondsPerQuestion * 1000);
    const pct = Math.max(0, Math.min(100, (remainingMs / maxMs) * 100));
    const secDisplay = (remainingMs / 1000).toFixed(1);
    const danger = remainingMs <= 3000;
    const warn = remainingMs > 3000 && remainingMs <= 5000;

    return (
      <div className="max-w-2xl mx-auto space-y-4">
        {/* Top Match HUD */}
        <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-3.5 sm:p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="px-2.5 py-1 rounded-lg bg-orange-500/15 border border-orange-500/35 text-xs font-mono font-bold text-orange-300 tabular-nums">
              Q {currentIdx + 1}/{questions.length}
            </span>
            <span className="px-2 py-1 rounded-lg bg-[#A3FF12]/10 border border-[#A3FF12]/30 text-[11px] font-bold text-[#A3FF12] tabular-nums">
              {totalScore} pts
            </span>
            <span className="hidden sm:inline text-xs text-zinc-400 tabular-nums">
              {correctCount} right
            </span>
          </div>

          <div className="flex items-center gap-2">
            {tabSwitches > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-red-500/15 border border-red-500/40 text-[10px] font-bold text-red-300">
                <ShieldAlert className="w-3 h-3" />
                {tabSwitches} switch
              </span>
            )}
            <button
              type="button"
              onClick={() => setSoundOn((s) => !s)}
              aria-label="Toggle quiz sound"
              className="w-8 h-8 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-300 hover:border-zinc-600 cursor-pointer"
            >
              {soundOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5 text-zinc-500" />}
            </button>
          </div>
        </div>

        {/* Countdown Bar */}
        <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-4 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="inline-flex items-center gap-1.5 text-zinc-300">
              <Clock className={`w-4 h-4 ${danger ? 'text-red-400 animate-pulse' : warn ? 'text-orange-400' : 'text-[#A3FF12]'}`} />
              Time Left
            </span>
            <span className={`font-mono text-base tabular-nums ${danger ? 'text-red-400 animate-pulse' : warn ? 'text-orange-400' : 'text-[#A3FF12]'}`}>
              {secDisplay}s
            </span>
          </div>
          <div className="w-full h-3 rounded-full bg-zinc-900 overflow-hidden border border-zinc-800">
            <div
              className={`h-full rounded-full transition-[width] duration-75 ease-linear ${
                danger ? 'bg-red-500' : warn ? 'bg-orange-500' : 'bg-[#A3FF12]'
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        {/* Question Card */}
        <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-zinc-900 border border-zinc-700 text-[10px] font-bold uppercase tracking-wider text-orange-300">
              <Flame className="w-3 h-3" />
              {q.category} · HARD
            </span>
            {lastPoints !== null && (
              <span
                className={`text-xs font-mono font-bold ${
                  lastPoints > 0 ? 'text-[#A3FF12]' : 'text-red-400'
                }`}
              >
                {lastPoints > 0 ? `+${lastPoints} pts` : selectedOption === null ? 'Time Up! +0' : 'Wrong! +0'}
              </span>
            )}
          </div>

          <h2 className="text-lg sm:text-xl font-display font-bold text-zinc-100 leading-snug">
            {q.question}
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {q.options.map((opt, idx) => {
              const label = ['A', 'B', 'C', 'D'][idx];
              const isSelected = selectedOption === idx;
              const isCorrectOpt = idx === q.correctOptionIndex;

              let btnStyle =
                'bg-[#09090B] border-zinc-800 hover:border-orange-500/70 hover:bg-orange-500/10 text-zinc-100';
              if (locked) {
                if (isCorrectOpt) {
                  btnStyle = 'bg-[#A3FF12]/15 border-[#A3FF12] text-[#A3FF12]';
                } else if (isSelected && !isCorrectOpt) {
                  btnStyle = 'bg-red-500/15 border-red-500 text-red-300';
                } else {
                  btnStyle = 'bg-[#09090B] border-zinc-800/60 text-zinc-500 opacity-60';
                }
              }

              return (
                <button
                  key={`${q.id}_${idx}`}
                  type="button"
                  disabled={locked}
                  onClick={() => handleAnswer(idx)}
                  className={`min-h-[56px] p-3.5 rounded-xl border-2 text-left flex items-center gap-3 transition-all cursor-pointer disabled:cursor-default ${btnStyle}`}
                >
                  <span className="w-7 h-7 rounded-lg bg-zinc-900 border border-current/30 text-xs font-mono font-bold flex items-center justify-center shrink-0">
                    {label}
                  </span>
                  <span className="text-sm font-semibold leading-snug flex-1">{opt}</span>
                  {locked && isCorrectOpt && <Check className="w-4 h-4 shrink-0" />}
                  {locked && isSelected && !isCorrectOpt && <X className="w-4 h-4 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // --- RESULT SCREEN ---
  if (phase === 'result' && activeQuiz) {
    const totalQ = questions.length || activeQuiz.questionCount;
    const accuracy = totalQ > 0 ? Math.round((correctCount / totalQ) * 100) : 0;
    return (
      <div className="max-w-2xl mx-auto space-y-5">
        <div className="bg-[#111115] border border-[#A3FF12]/40 rounded-2xl p-6 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#A3FF12]/15 border border-[#A3FF12]/40 flex items-center justify-center">
            <Trophy className="w-8 h-8 text-[#A3FF12]" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-orange-400">
              {activeQuiz.title}
            </p>
            <h1 className="text-3xl font-display font-bold text-zinc-100 mt-1">
              {savingResult ? 'Saving Score...' : 'Match Completed!'}
            </h1>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            <div className="rounded-xl bg-[#09090B] border border-zinc-800 p-3">
              <p className="text-[10px] text-zinc-500 uppercase">Total Score</p>
              <p className="text-2xl font-display font-bold text-[#A3FF12] tabular-nums">{totalScore}</p>
            </div>
            <div className="rounded-xl bg-[#09090B] border border-zinc-800 p-3">
              <p className="text-[10px] text-zinc-500 uppercase">Correct</p>
              <p className="text-2xl font-display font-bold text-zinc-100 tabular-nums">
                {correctCount}/{totalQ}
              </p>
            </div>
            <div className="rounded-xl bg-[#09090B] border border-zinc-800 p-3">
              <p className="text-[10px] text-zinc-500 uppercase">Time</p>
              <p className="text-2xl font-display font-bold text-orange-400 tabular-nums">
                {formatQuizTimeSec(totalTimeMs)}
              </p>
            </div>
            <div className="rounded-xl bg-[#09090B] border border-zinc-800 p-3">
              <p className="text-[10px] text-zinc-500 uppercase">Current Rank</p>
              <p className="text-2xl font-display font-bold text-zinc-100 tabular-nums">
                {myResultRank ? `#${myResultRank}` : '—'}
              </p>
            </div>
          </div>

          <p className="text-xs text-zinc-400">
            Accuracy: <strong className="text-zinc-200">{accuracy}%</strong> · Fair-Play:{' '}
            <strong className={tabSwitches > 0 ? 'text-red-400' : 'text-[#A3FF12]'}>
              {tabSwitches > 0 ? `${tabSwitches} tab switch(es)` : 'Clean'}
            </strong>
          </p>

          <p className="text-[11px] text-zinc-500">
            Top winners will receive their prize directly into their FF ADDA Winning Wallet once Admin finalizes the match.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => {
                setPhase('lobby');
                setExpandedQuizId(activeQuiz.id);
                void loadAll();
              }}
              className="h-10 px-5 rounded-xl bg-[#A3FF12] hover:bg-[#b5ff3b] text-zinc-950 font-bold text-xs cursor-pointer"
            >
              View Live Leaderboard
            </button>
            <button
              type="button"
              onClick={onBack}
              className="h-10 px-4 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-zinc-300 hover:bg-zinc-800 cursor-pointer"
            >
              Back to Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  // --- LOBBY ---
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-400 hover:text-zinc-100 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </button>
          <h1 className="text-3xl font-display font-bold text-zinc-100 flex items-center gap-2.5">
            <Brain className="w-7 h-7 text-[#A3FF12]" />
            FF Hard Quiz Arena
          </h1>
          <p className="text-xs text-zinc-400">
            10 randomized hard questions · 8 sec each · Higher accuracy + faster speed wins!
          </p>
        </div>

        <div className="flex items-center gap-2">
          {signedIn && wallet && (
            <div className="h-10 px-3.5 rounded-xl bg-[#111115] border border-zinc-800 inline-flex items-center gap-2 text-xs">
              <WalletIcon className="w-3.5 h-3.5 text-orange-400" />
              <span className="text-zinc-400">Deposit:</span>
              <span className="font-mono font-bold text-[#A3FF12] tabular-nums">
                {formatCurrency(wallet.availableBalance)}
              </span>
            </div>
          )}
          <button
            type="button"
            onClick={() => void loadAll()}
            aria-label="Refresh quizzes"
            className="h-10 w-10 rounded-xl bg-[#111115] border border-zinc-800 hover:border-orange-500/50 flex items-center justify-center text-zinc-300 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* How Scoring Works Strip */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-xl bg-[#111115] border border-zinc-800 p-3 text-center">
          <Zap className="w-4 h-4 text-[#A3FF12] mx-auto mb-1" />
          <p className="text-[11px] font-bold text-zinc-100">Speed Bonus</p>
          <p className="text-[10px] text-zinc-500">Up to +200 pts/Q</p>
        </div>
        <div className="rounded-xl bg-[#111115] border border-zinc-800 p-3 text-center">
          <RefreshCw className="w-4 h-4 text-orange-400 mx-auto mb-1" />
          <p className="text-[11px] font-bold text-zinc-100">Unique Order</p>
          <p className="text-[10px] text-zinc-500">55+ Hard FF Bank</p>
        </div>
        <div className="rounded-xl bg-[#111115] border border-zinc-800 p-3 text-center">
          <ShieldAlert className="w-4 h-4 text-sky-400 mx-auto mb-1" />
          <p className="text-[11px] font-bold text-zinc-100">Fair Play</p>
          <p className="text-[10px] text-zinc-500">Tab-switch tracked</p>
        </div>
      </div>

      {loading ? (
        <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-10 text-center text-xs text-zinc-400">
          Loading quiz tournaments...
        </div>
      ) : quizzes.length === 0 ? (
        <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-10 text-center space-y-2">
          <Brain className="w-9 h-9 text-zinc-600 mx-auto" />
          <p className="text-sm font-semibold text-zinc-200">No Quiz Tournaments Right Now</p>
          <p className="text-xs text-zinc-500">
            Admin will launch the next Free / Paid FF Hard Quiz Tournament soon!
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {quizzes.map((quiz) => {
            const entries = entriesByQuiz[quiz.id] || [];
            const myEntry = profile ? entries.find((e) => e.userId === profile.uid) : undefined;
            const myRank = myEntry ? entries.findIndex((e) => e.userId === profile?.uid) + 1 : null;
            const isFull = quiz.filledSlots >= quiz.maxSlots;
            const isLive = quiz.status === 'Live';
            const isFree = quiz.entryType === 'Free' || quiz.entryFee === 0;
            const isExpanded = expandedQuizId === quiz.id;

            return (
              <div
                key={quiz.id}
                className={`bg-[#111115] border rounded-2xl overflow-hidden transition-colors ${
                  isLive ? 'border-orange-500/40' : 'border-zinc-800'
                }`}
              >
                <div className="p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                            quiz.status === 'Live'
                              ? 'bg-red-500 text-white'
                              : quiz.status === 'Upcoming'
                              ? 'bg-orange-500 text-zinc-950'
                              : 'bg-zinc-800 text-zinc-300'
                          }`}
                        >
                          {quiz.status === 'Live' && '● '}
                          {quiz.status}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                            isFree
                              ? 'bg-[#A3FF12] text-zinc-950'
                              : 'bg-orange-500/20 border border-orange-500/40 text-orange-300'
                          }`}
                        >
                          {isFree ? 'FREE ENTRY' : `ENTRY ₹${quiz.entryFee}`}
                        </span>
                        <span className="text-[11px] text-zinc-400">
                          {quiz.questionCount} Q · {quiz.secondsPerQuestion}s/Q
                        </span>
                      </div>
                      <h2 className="text-xl font-display font-bold text-zinc-100 truncate">
                        {quiz.title}
                      </h2>
                      {quiz.notes && <p className="text-xs text-zinc-400">{quiz.notes}</p>}
                    </div>

                    <div className="text-right shrink-0">
                      <p className="text-[10px] uppercase text-zinc-500">Prize Pool</p>
                      <p className="text-2xl font-display font-bold text-[#A3FF12] tabular-nums">
                        {formatCurrency(quiz.prizePool)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-zinc-800/80">
                    <div className="flex items-center gap-4 text-xs text-zinc-300">
                      <span className="inline-flex items-center gap-1.5 tabular-nums">
                        <Users className="w-3.5 h-3.5 text-orange-400" />
                        {quiz.filledSlots}/{quiz.maxSlots} Joined
                      </span>
                      {myEntry && myEntry.status === 'completed' && (
                        <span className="inline-flex items-center gap-1 text-[#A3FF12] font-semibold">
                          <Check className="w-3.5 h-3.5" />
                          Played: {myEntry.score} pts {myRank ? `(#${myRank})` : ''}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setExpandedQuizId(isExpanded ? null : quiz.id)}
                        className="h-9 px-3.5 rounded-xl bg-zinc-900 border border-zinc-700 hover:border-zinc-500 text-xs font-semibold text-zinc-200 cursor-pointer"
                      >
                        {isExpanded ? 'Hide Ranks' : `Leaderboard (${entries.length})`}
                      </button>

                      {myEntry?.status === 'completed' ? (
                        <span className="h-9 px-3.5 rounded-xl bg-[#A3FF12]/10 border border-[#A3FF12]/30 text-xs font-bold text-[#A3FF12] inline-flex items-center gap-1">
                          <Crown className="w-3.5 h-3.5" />
                          Completed
                        </span>
                      ) : isLive && !isFull ? (
                        <button
                          type="button"
                          onClick={() => {
                            if (!signedIn) {
                              onRequireAuth();
                            } else {
                              setConfirmQuiz(quiz);
                            }
                          }}
                          className="h-9 px-4 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          {myEntry?.status === 'playing'
                            ? 'Resume'
                            : isFree
                            ? 'Play Free'
                            : `Join ₹${quiz.entryFee}`}
                        </button>
                      ) : (
                        <span className="h-9 px-3.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-zinc-500 inline-flex items-center">
                          {isFull ? 'Full' : quiz.status}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Live Leaderboard */}
                {isExpanded && (
                  <div className="border-t border-zinc-800 bg-[#09090B]/80 p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                        <Trophy className="w-3.5 h-3.5 text-[#A3FF12]" />
                        Live Standings (Accuracy + Speed)
                      </p>
                      <span className="text-[10px] text-zinc-500">Tie-breaker: Faster time</span>
                    </div>

                    {entries.length === 0 ? (
                      <p className="text-xs text-zinc-500 py-3">Be the first player to set a score!</p>
                    ) : (
                      <div className="divide-y divide-zinc-800/80">
                        {entries.slice(0, 20).map((entry, idx) => (
                          <div
                            key={entry.id}
                            className={`py-2.5 flex items-center justify-between gap-3 ${
                              profile?.uid === entry.userId ? 'bg-orange-500/5 -mx-2 px-2 rounded-lg' : ''
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className={`w-6 text-center font-mono text-xs font-bold shrink-0 ${
                                  idx === 0
                                    ? 'text-yellow-400'
                                    : idx === 1
                                    ? 'text-zinc-300'
                                    : idx === 2
                                    ? 'text-orange-400'
                                    : 'text-zinc-500'
                                }`}
                              >
                                #{idx + 1}
                              </span>
                              <img
                                src={entry.avatarUrl || ASSETS.defaultAvatar}
                                alt=""
                                onError={(e) => {
                                  const img = e.currentTarget;
                                  if (!img.dataset.fb) {
                                    img.dataset.fb = '1';
                                    img.src = ASSETS.defaultAvatar;
                                  }
                                }}
                                className="w-7 h-7 rounded-full object-cover border border-zinc-700 shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-zinc-100 truncate">
                                  {entry.ign}
                                </p>
                                <p className="text-[10px] text-zinc-500 tabular-nums">
                                  {entry.status === 'playing'
                                    ? 'Playing now...'
                                    : `${entry.correctCount}/${entry.totalQuestions} right · ${formatQuizTimeSec(entry.totalTimeMs)}`}
                                </p>
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="font-mono text-xs font-bold text-[#A3FF12] tabular-nums">
                                {entry.status === 'completed' ? `${entry.score} pts` : '—'}
                              </p>
                              {entry.prizePaid && entry.prizeAmount > 0 && (
                                <p className="text-[10px] font-bold text-orange-400">
                                  Won ₹{entry.prizeAmount}
                                </p>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Pre-Match Confirmation Modal */}
      {confirmQuiz && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            if (!joining) setConfirmQuiz(null);
          }}
        >
          <div
            className="w-full max-w-md bg-[#111115] border border-orange-500/45 rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-display font-bold text-zinc-100">Ready for Hard Quiz?</h2>
                <p className="text-xs text-orange-400 font-semibold mt-0.5">{confirmQuiz.title}</p>
              </div>
              <button
                type="button"
                disabled={joining}
                onClick={() => setConfirmQuiz(null)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-400 hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-[#09090B] border border-zinc-800 p-3.5 space-y-2 text-xs text-zinc-300">
              <div className="flex justify-between">
                <span className="text-zinc-500">Questions</span>
                <span className="font-semibold">{confirmQuiz.questionCount} Random Hard FF Questions</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Timer</span>
                <span className="font-semibold text-orange-400">{confirmQuiz.secondsPerQuestion} seconds per question</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Scoring</span>
                <span className="font-semibold text-[#A3FF12]">Accuracy + Speed Bonus</span>
              </div>
              <div className="flex justify-between border-t border-zinc-800 pt-2">
                <span className="text-zinc-500">Entry Fee</span>
                <span className="font-bold text-zinc-100">
                  {confirmQuiz.entryType === 'Free' || confirmQuiz.entryFee === 0
                    ? 'FREE'
                    : `₹${confirmQuiz.entryFee} (from Deposit wallet)`}
                </span>
              </div>
            </div>

            <p className="text-[11px] text-zinc-400 leading-relaxed">
              Every player gets a different shuffled question &amp; option order. Do <strong>not</strong> switch tabs during the quiz—tab switches are logged for Admin fair-play verification.
            </p>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={joining}
                onClick={() => setConfirmQuiz(null)}
                className="h-10 px-4 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-zinc-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={joining}
                onClick={() => void handleJoinAndStart(confirmQuiz)}
                className="h-10 px-5 rounded-xl bg-[#A3FF12] hover:bg-[#b5ff3b] disabled:opacity-50 text-zinc-950 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                {joining
                  ? 'Starting...'
                  : confirmQuiz.entryType === 'Free' || confirmQuiz.entryFee === 0
                  ? 'Start Free Quiz'
                  : `Pay ₹${confirmQuiz.entryFee} & Start`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
