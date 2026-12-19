import React, { useMemo, useState } from 'react';
import { ArrowLeft, Trophy } from 'lucide-react';
import type { LeaderboardEntry } from '../../types';
import { formatCurrency } from '../../lib/constants';

interface LeaderboardViewProps {
  entries: LeaderboardEntry[];
  onBack: () => void;
}

export const LeaderboardView: React.FC<LeaderboardViewProps> = ({ entries, onBack }) => {
  const [selectedTournament, setSelectedTournament] = useState('All');

  const tournaments = useMemo(() => {
    const set = new Set<string>();
    for (const e of entries) set.add(e.tournamentTitle);
    return ['All', ...Array.from(set)];
  }, [entries]);

  const filtered = useMemo(() => {
    const list =
      selectedTournament === 'All'
        ? entries
        : entries.filter((e) => e.tournamentTitle === selectedTournament);
    return [...list].sort((a, b) => b.totalPoints - a.totalPoints);
  }, [entries, selectedTournament]);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="w-10 h-10 rounded-xl bg-[#111115] border border-zinc-800 flex items-center justify-center text-zinc-300 hover:text-zinc-100 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div>
          <h1 className="text-3xl font-display font-bold text-zinc-100">Leaderboard & Results</h1>
          <p className="text-xs text-zinc-400">
            Official admin-published standings · 1 pt/kill + Placement (#1: 12 down to #10: 1).
          </p>
        </div>
      </div>

      {tournaments.length > 2 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {tournaments.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setSelectedTournament(t)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                selectedTournament === t
                  ? 'bg-orange-500 text-zinc-950 font-semibold'
                  : 'bg-[#111115] border border-zinc-800 text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      )}

      <div className="bg-[#111115] border border-zinc-800 rounded-2xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Trophy className="w-8 h-8 text-zinc-600 mx-auto" />
            <p className="text-sm text-zinc-300">No published match results yet</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-800 text-zinc-500">
                <tr>
                  <th className="py-3 px-4 font-medium">Pos</th>
                  <th className="py-3 px-4 font-medium">Player</th>
                  <th className="py-3 px-4 font-medium">Tournament</th>
                  <th className="py-3 px-4 font-medium text-right">Kills</th>
                  <th className="py-3 px-4 font-medium text-right">Placement</th>
                  <th className="py-3 px-4 font-medium text-right">Total</th>
                  <th className="py-3 px-4 font-medium text-right">Prize</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70 tabular-nums">
                {filtered.map((row, i) => (
                  <tr key={row.id} className="hover:bg-zinc-900/40">
                    <td className="py-3 px-4 font-mono text-zinc-400">#{i + 1}</td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-zinc-100">{row.ign}</p>
                      <p className="text-[10px] text-zinc-500 font-mono">UID {row.freeFireUid}</p>
                    </td>
                    <td className="py-3 px-4 text-zinc-400">{row.tournamentTitle}</td>
                    <td className="py-3 px-4 text-right font-mono text-zinc-300">
                      {row.kills} ({row.killPoints} pt)
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-zinc-300">
                      #{row.placementRank} ({row.placementPoints} pt)
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-[#A3FF12]">
                      {row.totalPoints}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-orange-400">
                      {formatCurrency(row.prizeAwarded)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
