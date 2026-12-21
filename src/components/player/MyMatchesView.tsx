import React, { useState } from 'react';
import { Lock, Trophy, Copy, Check } from 'lucide-react';
import type { LeaderboardEntry, MatchRoom, Tournament, TournamentRegistration } from '../../types';
import { formatCountdown, formatCurrency, formatDateTime } from '../../lib/constants';
import { fetchRoomCredentials } from '../../lib/firestoreService';

interface MyMatchesViewProps {
  signedIn: boolean;
  registrations: TournamentRegistration[];
  tournaments: Tournament[];
  myResults: LeaderboardEntry[];
  nowMs: number;
  onRequireAuth: () => void;
  onSelectTournament: (t: Tournament) => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export const MyMatchesView: React.FC<MyMatchesViewProps> = ({
  signedIn,
  registrations,
  tournaments,
  myResults,
  nowMs,
  onRequireAuth,
  onSelectTournament,
  onNotify,
}) => {
  const [filter, setFilter] = useState<'Active' | 'Completed' | 'Winnings'>('Active');
  const [rooms, setRooms] = useState<Record<string, MatchRoom | null>>({});
  const [loadingRoom, setLoadingRoom] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  if (!signedIn) {
    return (
      <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-10 text-center space-y-3">
        <h1 className="text-3xl font-display font-bold text-zinc-100">My Matches</h1>
        <p className="text-sm text-zinc-400">Sign in to view your registered lobbies, room credentials, and match winnings.</p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="h-11 px-6 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-bold text-sm cursor-pointer"
        >
          Sign In
        </button>
      </div>
    );
  }

  const byId = new Map(tournaments.map((t) => [t.id, t]));
  const activeRegs = registrations.filter((r) => {
    const t = byId.get(r.tournamentId);
    return r.status === 'Confirmed' && (!t || t.status === 'Upcoming' || t.status === 'Live');
  });
  const completedRegs = registrations.filter((r) => {
    const t = byId.get(r.tournamentId);
    return r.status === 'Cancelled' || t?.status === 'Completed' || t?.status === 'Cancelled';
  });

  const handleLoadRoom = async (tournamentId: string) => {
    setLoadingRoom(tournamentId);
    try {
      const data = await fetchRoomCredentials(tournamentId);
      setRooms((prev) => ({ ...prev, [tournamentId]: data }));
      if (!data || !data.isVisible) {
        onNotify('Room credentials are not visible yet.', 'info');
      }
    } finally {
      setLoadingRoom(null);
    }
  };

  const handleCopy = async (val: string, key: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopied(key);
      setTimeout(() => setCopied(null), 1600);
    } catch {
      onNotify('Copy failed.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl sm:text-4xl font-display font-bold tracking-wide text-zinc-100">
          My Matches
        </h1>
        <p className="text-xs text-zinc-400">
          Access protected Room ID & Password details only for confirmed registrations.
        </p>
      </div>

      <div className="inline-flex items-center gap-1 p-1 bg-[#111115] border border-zinc-800 rounded-xl">
        {(['Active', 'Completed', 'Winnings'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className={`px-4 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
              filter === tab ? 'bg-orange-500 text-zinc-950 font-semibold' : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {filter === 'Winnings' ? (
        myResults.length === 0 ? (
          <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-8 text-center text-xs text-zinc-500">
            No published winning history yet.
          </div>
        ) : (
          <div className="bg-[#111115] border border-zinc-800 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-800 text-zinc-500">
                  <tr>
                    <th className="py-3 px-4 font-medium">Tournament</th>
                    <th className="py-3 px-4 font-medium text-right">Kills</th>
                    <th className="py-3 px-4 font-medium text-right">Rank</th>
                    <th className="py-3 px-4 font-medium text-right">Total Pts</th>
                    <th className="py-3 px-4 font-medium text-right">Prize</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70 tabular-nums">
                  {myResults.map((res) => (
                    <tr key={res.id} className="hover:bg-zinc-900/50">
                      <td className="py-3 px-4 text-zinc-100 font-medium">{res.tournamentTitle}</td>
                      <td className="py-3 px-4 text-right font-mono text-zinc-300">{res.kills}</td>
                      <td className="py-3 px-4 text-right font-mono text-zinc-300">#{res.placementRank}</td>
                      <td className="py-3 px-4 text-right font-mono text-[#A3FF12]">{res.totalPoints}</td>
                      <td className="py-3 px-4 text-right font-mono text-orange-400">
                        {formatCurrency(res.prizeAwarded)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : (
        <div className="space-y-3">
          {(filter === 'Active' ? activeRegs : completedRegs).length === 0 ? (
            <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-8 text-center text-xs text-zinc-500">
              {filter === 'Active'
                ? 'You have no active registrations yet. Join a tournament to see room access here.'
                : 'No completed or cancelled matches yet.'}
            </div>
          ) : (
            (filter === 'Active' ? activeRegs : completedRegs).map((reg) => {
              const t = byId.get(reg.tournamentId);
              const room = rooms[reg.tournamentId];
              return (
                <div
                  key={`${reg.tournamentId}_${reg.userId}`}
                  className="bg-[#111115] border border-zinc-800 rounded-2xl p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="px-2 py-0.5 rounded-md bg-orange-500/20 border border-orange-500/40 font-mono font-bold text-orange-300 tabular-nums">
                          SLOT #{reg.slotNumber}
                        </span>
                        <span className="text-zinc-400">
                          {reg.mode} · {reg.status}
                        </span>
                        {reg.teamName && (
                          <span className="text-[#A3FF12] font-semibold">
                            Team: {reg.teamName}
                          </span>
                        )}
                      </div>
                      <h3 className="text-xl font-display font-bold text-zinc-100 mt-0.5">
                        {reg.tournamentTitle}
                      </h3>
                      <p className="text-xs text-zinc-400 tabular-nums">
                        IGN: {reg.ign} · UID: {reg.freeFireUid}
                        {t ? ` · Starts ${formatDateTime(t.matchStartAt)} (${formatCountdown(t.matchStartAt, nowMs)})` : ''}
                      </p>
                      {reg.teammates && reg.teammates.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          {reg.teammates.map((m, idx) => (
                            <span
                              key={`${m.freeFireUid}_${idx}`}
                              className="px-2 py-0.5 rounded-md bg-[#09090B] border border-zinc-800 text-[10px] text-zinc-300 font-mono"
                            >
                              {m.ign || `P${idx + 2}`}{m.freeFireUid ? ` (${m.freeFireUid})` : ''}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    {t && (
                      <button
                        type="button"
                        onClick={() => onSelectTournament(t)}
                        className="h-9 px-3.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-100 cursor-pointer"
                      >
                        Match Details
                      </button>
                    )}
                  </div>

                  {reg.status === 'Confirmed' && (
                    <div className="pt-3 border-t border-zinc-800/80 flex flex-wrap items-center justify-between gap-3">
                      {room && room.isVisible && room.roomId ? (
                        <div className="flex flex-wrap items-center gap-3 text-xs">
                          <span className="inline-flex items-center gap-2 font-mono text-[#A3FF12]">
                            ID: {room.roomId}
                            <button
                              type="button"
                              onClick={() => handleCopy(room.roomId, `id_${reg.tournamentId}`)}
                              className="p-1 rounded hover:bg-zinc-800 text-zinc-300 cursor-pointer"
                              aria-label="Copy Room ID"
                            >
                              {copied === `id_${reg.tournamentId}` ? <Check className="w-3.5 h-3.5 text-[#A3FF12]" /> : <Copy className="w-3.5 h-3.5" />}
                            </button>
                          </span>
                          <span className="inline-flex items-center gap-2 font-mono text-orange-400">
                            Pass: {room.roomPassword}
                            <button
                              type="button"
                              onClick={() => handleCopy(room.roomPassword, `pw_${reg.tournamentId}`)}
                              className="p-1 rounded hover:bg-zinc-800 text-zinc-300 cursor-pointer"
                              aria-label="Copy Password"
                            >
                              {copied === `pw_${reg.tournamentId}` ? <Check className="w-3.5 h-3.5 text-[#A3FF12]" /> : <Copy className="w-3.5 h-3.5" />}
                            </button>
                          </span>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={loadingRoom === reg.tournamentId}
                          onClick={() => handleLoadRoom(reg.tournamentId)}
                          className="h-9 px-3.5 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-orange-500/40 text-xs font-medium text-zinc-200 inline-flex items-center gap-2 cursor-pointer"
                        >
                          <Lock className="w-3.5 h-3.5 text-orange-400" />
                          {loadingRoom === reg.tournamentId ? 'Checking...' : 'Check Room Credentials'}
                        </button>
                      )}
                      <span className="text-[11px] text-zinc-500 inline-flex items-center gap-1">
                        <Trophy className="w-3.5 h-3.5" />
                        Entry paid: {formatCurrency(reg.entryFeePaid)}
                      </span>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
