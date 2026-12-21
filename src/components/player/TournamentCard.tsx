import React from 'react';
import { Calendar, Clock, Users } from 'lucide-react';
import type { Tournament } from '../../types';
import { formatCountdown, formatCurrency, formatMatchTime } from '../../lib/constants';
import { SafeImage } from '../SafeImage';

interface TournamentCardProps {
  tournament: Tournament;
  nowMs: number;
  isRegistered: boolean;
  onSelect: (t: Tournament) => void;
}

export const TournamentCard: React.FC<TournamentCardProps> = React.memo(({
  tournament,
  nowMs,
  isRegistered,
  onSelect,
}) => {
  const fillPct = Math.min(
    100,
    Math.round((tournament.filledSlots / Math.max(1, tournament.maxSlots)) * 100)
  );
  const available = Math.max(0, tournament.maxSlots - tournament.filledSlots);
  const matchType =
    tournament.matchType || ((tournament.mode as string) === 'Clash Squad' ? 'Clash Squad' : 'Full Map');
  const teamMode =
    tournament.mode === 'Solo' || tournament.mode === 'Duo' || tournament.mode === 'Squad'
      ? tournament.mode
      : 'Squad';

  return (
    <article
      onClick={() => onSelect(tournament)}
      className="group bg-[#111115] border border-zinc-800/90 hover:border-orange-500/60 hover:shadow-xl hover:shadow-orange-950/25 rounded-2xl overflow-hidden transition-all duration-200 cursor-pointer flex flex-col"
    >
      <div className="relative h-24 sm:h-28 w-full overflow-hidden bg-zinc-900">
        <SafeImage
          src={tournament.bannerUrl}
          alt={tournament.title}
          fallbackLabel={tournament.title}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#111115] via-black/30 to-transparent" />
        {/* Register / Entry Amount Overlay Badge on Photo */}
        <span
          className={`absolute top-2.5 right-2.5 z-10 px-2.5 py-1 rounded-lg text-[11px] font-mono font-extrabold tracking-wide uppercase shadow-lg border tabular-nums ${
            tournament.entryType === 'Free' || tournament.entryFee === 0
              ? 'bg-[#A3FF12] text-zinc-950 border-[#A3FF12]'
              : 'bg-orange-500 text-zinc-950 border-orange-300'
          }`}
        >
          {tournament.entryType === 'Free' || tournament.entryFee === 0
            ? 'FREE REGISTER'
            : `REGISTER ${formatCurrency(tournament.entryFee)}`}
        </span>
        <div className="absolute bottom-2.5 left-3 right-3 flex items-end justify-between gap-2">
          <div className="text-[11px] font-medium text-zinc-200 tracking-wide">
            <span className="text-amber-300 font-semibold">{matchType}</span>
            <span className="mx-1.5 text-zinc-500">·</span>
            <span>{teamMode}</span>
            <span className="mx-1.5 text-zinc-500">·</span>
            <span>{tournament.mapName}</span>
            <span className="mx-1.5 text-zinc-500">·</span>
            <span
              className={
                tournament.status === 'Live'
                  ? 'text-[#A3FF12]'
                  : tournament.status === 'Upcoming'
                    ? 'text-orange-400'
                    : 'text-zinc-400'
              }
            >
              {tournament.status}
            </span>
          </div>
          {isRegistered && (
            <span className="text-[11px] font-semibold text-[#A3FF12] whitespace-nowrap">
              Joined
            </span>
          )}
        </div>
      </div>

      <div className="p-4 flex flex-col flex-1 gap-3">
        <div>
          <h3 className="text-xl font-display font-bold tracking-wide text-zinc-100 leading-tight line-clamp-1">
            {tournament.title}
          </h3>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-400 mt-1 tabular-nums">
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-orange-400" />
              {tournament.status === 'Upcoming'
                ? formatCountdown(tournament.matchStartAt, nowMs)
                : tournament.status}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {tournament.entryType === 'Free'
                ? 'Free Entry'
                : `${formatCurrency(tournament.entryFee)} Entry`}
            </span>
          </div>
          <div className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-[#A3FF12] bg-[#A3FF12]/10 border border-[#A3FF12]/25 rounded-lg px-2 py-0.5 tabular-nums">
            <Calendar className="w-3 h-3 shrink-0" />
            <span>Start: {formatMatchTime(tournament.matchStartAt)}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 py-2.5 border-y border-zinc-800/70">
          <div>
            <p className="text-[11px] text-zinc-500">Prize Pool</p>
            <p className="text-base font-mono font-semibold text-orange-400 tabular-nums">
              {formatCurrency(tournament.prizePool)}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-zinc-500">Per Kill</p>
            <p className="text-base font-mono font-semibold text-zinc-200 tabular-nums">
              {formatCurrency(tournament.perKillReward)}
            </p>
          </div>
        </div>

        {((tournament.firstPrize ?? 0) > 0 || (tournament.secondPrize ?? 0) > 0) && (
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono tabular-nums">
            {(tournament.firstPrize ?? 0) > 0 && (
              <span className="px-2 py-0.5 rounded-md bg-orange-500/15 border border-orange-500/30 text-orange-300 font-semibold">
                1st: {formatCurrency(tournament.firstPrize ?? 0)}
              </span>
            )}
            {(tournament.secondPrize ?? 0) > 0 && (
              <span className="px-2 py-0.5 rounded-md bg-zinc-800 border border-zinc-700 text-zinc-200 font-semibold">
                2nd: {formatCurrency(tournament.secondPrize ?? 0)}
              </span>
            )}
            {(tournament.thirdPrize ?? 0) > 0 && (
              <span className="px-2 py-0.5 rounded-md bg-amber-900/25 border border-amber-700/40 text-amber-300 font-semibold">
                3rd: {formatCurrency(tournament.thirdPrize ?? 0)}
              </span>
            )}
          </div>
        )}

        <div className="space-y-1.5 mt-auto">
          <div className="flex items-center justify-between text-xs text-zinc-400 tabular-nums">
            <span className="inline-flex items-center gap-1">
              <Users className="w-3.5 h-3.5" />
              {tournament.filledSlots}/{tournament.maxSlots} filled
            </span>
            <span className={available <= 5 && tournament.status === 'Upcoming' ? 'text-orange-400' : ''}>
              {available} left
            </span>
          </div>
          <div className="h-1.5 w-full bg-zinc-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-orange-500 to-[#A3FF12] transition-all duration-300"
              style={{ width: `${fillPct}%` }}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelect(tournament);
          }}
          className={`w-full h-10 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
            isRegistered
              ? 'bg-zinc-800 hover:bg-zinc-700 text-[#A3FF12]'
              : tournament.status === 'Upcoming' && available > 0
                ? 'bg-orange-500 hover:bg-orange-400 text-zinc-950'
                : 'bg-zinc-800/80 hover:bg-zinc-800 text-zinc-200'
          }`}
        >
          {isRegistered
            ? 'View Match & Room'
            : tournament.status === 'Upcoming' && available > 0
              ? 'Register Now'
              : 'View Details'}
        </button>
      </div>
    </article>
  );
});
