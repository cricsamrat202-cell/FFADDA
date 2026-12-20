import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { Tournament, TournamentMatchType, TournamentMode, TournamentStatus } from '../../types';
import { TournamentCard } from './TournamentCard';

interface TournamentsViewProps {
  tournaments: Tournament[];
  registeredIds: Set<string>;
  nowMs: number;
  onSelectTournament: (t: Tournament) => void;
}

export const TournamentsView: React.FC<TournamentsViewProps> = ({
  tournaments,
  registeredIds,
  nowMs,
  onSelectTournament,
}) => {
  const [search, setSearch] = useState('');
  const [matchType, setMatchType] = useState<'All' | TournamentMatchType>('All');
  const [mode, setMode] = useState<'All' | TournamentMode>('All');
  const [status, setStatus] = useState<'All' | TournamentStatus>('All');
  const [entryFilter, setEntryFilter] = useState<'All' | 'Free' | 'Paid'>('All');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tournaments.filter((t) => {
      const resolvedMatchType: TournamentMatchType =
        t.matchType || ((t.mode as string) === 'Clash Squad' ? 'Clash Squad' : 'Full Map');
      const resolvedMode: TournamentMode =
        t.mode === 'Solo' || t.mode === 'Duo' || t.mode === 'Squad' ? t.mode : 'Squad';
      if (matchType !== 'All' && resolvedMatchType !== matchType) return false;
      if (mode !== 'All' && resolvedMode !== mode) return false;
      if (status !== 'All' && t.status !== status) return false;
      if (entryFilter !== 'All' && t.entryType !== entryFilter) return false;
      if (q && !t.title.toLowerCase().includes(q) && !t.mapName.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [tournaments, search, matchType, mode, status, entryFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold tracking-wide text-zinc-100">
            Tournaments
          </h1>
          <p className="text-xs text-zinc-400">
            Filter by Match Type (Full Map / Clash Squad) and Team Mode (Solo / Duo / Squad).
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title or map..."
            className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#111115] border border-zinc-800 focus:border-orange-500 focus:outline-none text-sm text-zinc-100"
          />
        </div>
      </div>

      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wide">Match Type</span>
            <div className="flex flex-wrap items-center gap-1 p-1 bg-[#111115] border border-zinc-800 rounded-xl">
              {(['All', 'Full Map', 'Clash Squad'] as const).map((mt) => (
                <button
                  key={mt}
                  type="button"
                  onClick={() => setMatchType(mt)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    matchType === mt ? 'bg-amber-400 text-zinc-950 font-semibold' : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {mt}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wide">Team Mode</span>
            <div className="flex flex-wrap items-center gap-1 p-1 bg-[#111115] border border-zinc-800 rounded-xl">
              {(['All', 'Solo', 'Duo', 'Squad'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    mode === m ? 'bg-orange-500 text-zinc-950 font-semibold' : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">

        <div className="flex items-center gap-1 p-1 bg-[#111115] border border-zinc-800 rounded-xl">
          {(['All', 'Upcoming', 'Live', 'Completed'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatus(s)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                status === s ? 'bg-zinc-100 text-zinc-950 font-semibold' : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {s}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#111115] border border-zinc-800 rounded-xl">
          {(['All', 'Free', 'Paid'] as const).map((e) => (
            <button
              key={e}
              type="button"
              onClick={() => setEntryFilter(e)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                entryFilter === e ? 'bg-[#A3FF12] text-zinc-950 font-semibold' : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {e}
            </button>
          ))}
        </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-10 text-center space-y-2">
          <p className="text-sm text-zinc-200 font-medium">No tournaments match your filters</p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setMatchType('All');
              setMode('All');
              setStatus('All');
              setEntryFilter('All');
            }}
            className="text-xs font-semibold text-orange-400 hover:text-orange-300 cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((t) => (
            <TournamentCard
              key={t.id}
              tournament={t}
              nowMs={nowMs}
              isRegistered={registeredIds.has(t.id)}
              onSelect={onSelectTournament}
            />
          ))}
        </div>
      )}
    </div>
  );
};
