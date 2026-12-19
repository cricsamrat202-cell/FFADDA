import React from 'react';
import { ArrowRight, Trophy, Bot, Megaphone, Wallet as WalletIcon } from 'lucide-react';
import type { Announcement, LeaderboardEntry, PlayerTab, SubView, Tournament } from '../../types';
import { ASSETS, formatCurrency, formatDateTime } from '../../lib/constants';
import { SafeImage } from '../SafeImage';
import { TournamentCard } from './TournamentCard';

interface HomeViewProps {
  tournaments: Tournament[];
  announcements: Announcement[];
  leaderboard: LeaderboardEntry[];
  registeredIds: Set<string>;
  nowMs: number;
  onSelectTournament: (t: Tournament) => void;
  onNavigateTab: (tab: PlayerTab) => void;
  onOpenSubView: (view: SubView) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  tournaments,
  announcements,
  leaderboard,
  registeredIds,
  nowMs,
  onSelectTournament,
  onNavigateTab,
  onOpenSubView,
}) => {
  const featured = tournaments.find((t) => t.featured) || tournaments[0];
  const liveList = tournaments.filter((t) => t.status === 'Live');
  const upcomingList = tournaments.filter((t) => t.status === 'Upcoming');
  const completedList = tournaments.filter((t) => t.status === 'Completed');
  const totalPrize = tournaments.reduce((sum, t) => sum + (t.prizePool || 0), 0);
  const totalSlotsFilled = tournaments.reduce((sum, t) => sum + (t.filledSlots || 0), 0);

  return (
    <div className="space-y-8">
      {/* Ultra Featured Hero Arena Banner */}
      <section className="relative rounded-2xl overflow-hidden border border-orange-500/30 bg-[#111115] shadow-2xl shadow-orange-950/20">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 relative min-h-[260px] lg:min-h-[380px] overflow-hidden">
            <SafeImage
              src={ASSETS.heroBanner}
              alt={featured?.title || 'FF ADDA Championship Arena'}
              fallbackLabel="FF ADDA"
              className="w-full h-full object-cover scale-[1.01]"
            />
            <div className="absolute inset-0 bg-gradient-to-t lg:bg-gradient-to-r from-[#111115] via-[#111115]/40 to-transparent" />
            <div className="absolute bottom-4 left-5 right-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono text-zinc-200">
              <span className="text-[#A3FF12] font-semibold">● LIVE ARENA</span>
              <span aria-hidden="true" className="text-zinc-600">·</span>
              <span>{liveList.length} live matches</span>
              <span aria-hidden="true" className="text-zinc-600">·</span>
              <span className="text-orange-400">UPI Instant Wallet</span>
            </div>
          </div>

          <div className="lg:col-span-5 p-6 lg:p-9 flex flex-col justify-center gap-4 bg-[#111115] relative">
            <div className="absolute -top-20 -right-20 w-56 h-56 rounded-full bg-orange-500/10 blur-3xl pointer-events-none" />
            <p className="text-xs font-semibold text-orange-400 tracking-wider uppercase">
              {featured ? `${featured.mode} · ${featured.mapName} · Featured` : 'Esports Championship Hub'}
            </p>
            <h1 className="text-4xl lg:text-5xl font-display font-extrabold tracking-tight text-zinc-100 leading-[0.95]">
              {featured ? featured.title : 'Competitive Free Fire Tournaments'}
            </h1>
            <p className="text-sm text-zinc-400 leading-relaxed max-w-md">
              {featured
                ? `${formatCurrency(featured.prizePool)} prize pool · ${formatCurrency(featured.perKillReward)} per kill. Protected room IDs, live standings, and verified UPI deposits & payouts.`
                : 'Enter Solo, Duo, and Squad Free Fire lobbies with server-enforced room access, instant UPI wallet deposits, and transparent results.'}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => (featured ? onSelectTournament(featured) : onNavigateTab('tournaments'))}
                className="h-11 px-6 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-bold text-sm inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shadow-lg shadow-orange-500/20"
              >
                {featured ? 'Join Featured Match' : 'Browse Tournaments'}
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('wallet')}
                className="h-11 px-4 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 hover:border-[#A3FF12]/50 text-zinc-100 font-semibold text-sm inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <WalletIcon className="w-4 h-4 text-[#A3FF12]" />
                Add Cash
              </button>
              <button
                type="button"
                onClick={() => onOpenSubView('ai')}
                className="h-11 px-4 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 font-medium text-sm inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Bot className="w-4 h-4 text-orange-400" />
                AI Help
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 4-column Platform KPI strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-[#111115] border border-zinc-800 hover:border-orange-500/30 transition-colors rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-zinc-500">Total Tournaments</p>
          <p className="text-3xl font-display font-bold text-zinc-100 tabular-nums mt-1">
            {tournaments.length}
          </p>
        </div>
        <div className="bg-[#111115] border border-zinc-800 hover:border-orange-500/30 transition-colors rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-zinc-500">Active Registrations</p>
          <p className="text-3xl font-display font-bold text-zinc-100 tabular-nums mt-1">
            {totalSlotsFilled}
          </p>
        </div>
        <div className="bg-[#111115] border border-orange-500/25 rounded-2xl p-4 sm:p-5 relative overflow-hidden">
          <div className="absolute -right-6 -bottom-6 w-20 h-20 rounded-full bg-orange-500/10 blur-2xl pointer-events-none" />
          <p className="text-xs text-zinc-500">Total Prize Pool</p>
          <p className="text-3xl font-display font-bold text-orange-400 tabular-nums mt-1">
            {formatCurrency(totalPrize)}
          </p>
        </div>
        <div className="bg-[#111115] border border-[#A3FF12]/25 rounded-2xl p-4 sm:p-5 relative overflow-hidden">
          <div className="absolute -right-6 -bottom-6 w-20 h-20 rounded-full bg-[#A3FF12]/10 blur-2xl pointer-events-none" />
          <p className="text-xs text-zinc-500">Live Right Now</p>
          <p className="text-3xl font-display font-bold text-[#A3FF12] tabular-nums mt-1">
            {liveList.length}
          </p>
        </div>
      </section>

      {/* Upcoming & Live Grid */}
      <section className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl sm:text-3xl font-display font-bold tracking-wide text-zinc-100">
              Upcoming & Live Matches
            </h2>
            <p className="text-xs text-zinc-400">
              {upcomingList.length} upcoming · {liveList.length} live · {completedList.length} completed
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('tournaments')}
            className="text-xs font-semibold text-orange-400 hover:text-orange-300 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
          >
            View All
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {tournaments.length === 0 ? (
          <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-8 text-center space-y-2">
            <p className="text-sm font-medium text-zinc-200">No tournaments published yet</p>
            <p className="text-xs text-zinc-500">
              Sign in as Admin to create tournaments or load the catalog from the Owner Panel.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[...liveList, ...upcomingList, ...completedList].slice(0, 6).map((t) => (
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
      </section>

      {/* Championship Trophy Spotlight Banner */}
      <section className="relative rounded-2xl overflow-hidden border border-zinc-800 bg-[#111115]">
        <div className="grid grid-cols-1 md:grid-cols-12 items-stretch">
          <div className="md:col-span-5 relative min-h-[190px] overflow-hidden">
            <SafeImage
              src={ASSETS.trophyBanner}
              alt="Championship Prize Pool Trophy"
              fallbackLabel="CHAMPIONSHIP"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t md:bg-gradient-to-r from-transparent to-[#111115]" />
          </div>
          <div className="md:col-span-7 p-6 sm:p-7 flex flex-col justify-center gap-3">
            <p className="text-xs font-semibold text-[#A3FF12] uppercase tracking-wider">
              Season Rewards · Direct UPI Payouts
            </p>
            <h2 className="text-2xl sm:text-3xl font-display font-extrabold text-zinc-100 leading-tight">
              Climb the Leaderboard & Withdraw Real Winnings
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 max-w-lg leading-relaxed">
              Every elimination adds 1 kill point plus placement bonus points from 1st to 10th. Top ranked players earn prize payouts directly into their Winning Balance.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={() => onOpenSubView('leaderboard')}
                className="h-10 px-5 rounded-xl bg-[#A3FF12] hover:bg-[#b5ff3b] text-zinc-950 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trophy className="w-4 h-4" />
                View Leaderboard
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('wallet')}
                className="h-10 px-5 rounded-xl bg-zinc-900 border border-zinc-700 hover:border-orange-500/50 text-zinc-100 font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <WalletIcon className="w-4 h-4 text-orange-400" />
                Open UPI Wallet
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Announcements + Top Leaderboard */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-[#111115] border border-zinc-800/80 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-display font-bold tracking-wide text-zinc-100 flex items-center gap-2">
              <Megaphone className="w-5 h-5 text-orange-400" />
              Latest Announcements
            </h2>
          </div>
          {announcements.length === 0 ? (
            <p className="text-xs text-zinc-500 py-4">No announcements posted yet.</p>
          ) : (
            <div className="divide-y divide-zinc-800/80">
              {announcements.map((a) => (
                <div key={a.id} className="py-3.5 first:pt-0 last:pb-0 space-y-1">
                  <div className="flex items-center gap-2 text-[11px] text-zinc-500">
                    <span className="text-orange-400 font-medium">{a.tag}</span>
                    <span>·</span>
                    <span>{formatDateTime(a.createdAt)}</span>
                  </div>
                  <h3 className="text-sm font-semibold text-zinc-100">{a.title}</h3>
                  <p className="text-xs text-zinc-400 leading-relaxed">{a.body}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-[#111115] border border-zinc-800/80 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-display font-bold tracking-wide text-zinc-100 flex items-center gap-2">
              <Trophy className="w-5 h-5 text-[#A3FF12]" />
              Top Standings
            </h2>
            <button
              type="button"
              onClick={() => onOpenSubView('leaderboard')}
              className="text-xs font-semibold text-orange-400 hover:text-orange-300 cursor-pointer"
            >
              Full Table
            </button>
          </div>

          {leaderboard.length === 0 ? (
            <p className="text-xs text-zinc-500 py-4">Published results will appear here.</p>
          ) : (
            <div className="divide-y divide-zinc-800/80">
              {leaderboard.slice(0, 5).map((entry, idx) => (
                <div key={entry.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className={`w-6 text-center font-mono text-xs font-bold tabular-nums ${idx === 0 ? 'text-orange-400' : 'text-zinc-500'}`}>
                      #{idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-zinc-100 truncate">{entry.ign}</p>
                      <p className="text-[11px] text-zinc-500 tabular-nums">
                        {entry.kills} kills · Rank #{entry.placementRank}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono text-sm font-semibold text-[#A3FF12] tabular-nums">
                      {entry.totalPoints} pts
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
