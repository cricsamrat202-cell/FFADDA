import React from 'react';
import { ArrowRight, Trophy, Bot, Wallet as WalletIcon } from 'lucide-react';
import type { LeaderboardEntry, PlayerTab, SubView, Tournament } from '../../types';
import { ASSETS, formatCurrency } from '../../lib/constants';
import { SafeImage } from '../SafeImage';
import { TournamentCard } from './TournamentCard';
import { useLanguage } from '../../lib/i18n';

interface HomeViewProps {
  tournaments: Tournament[];
  leaderboard: LeaderboardEntry[];
  registeredIds: Set<string>;
  nowMs: number;
  onSelectTournament: (t: Tournament) => void;
  onNavigateTab: (tab: PlayerTab) => void;
  onOpenSubView: (view: SubView) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  tournaments,
  leaderboard,
  registeredIds,
  nowMs,
  onSelectTournament,
  onNavigateTab,
  onOpenSubView,
}) => {
  const { t } = useLanguage();
  const featured = tournaments.find((t) => t.featured) || tournaments[0];
  const liveList = tournaments.filter((t) => t.status === 'Live');
  const upcomingList = tournaments.filter((t) => t.status === 'Upcoming');
  const completedList = tournaments.filter((t) => t.status === 'Completed');
  const totalPrize = tournaments.reduce((sum, t) => sum + (t.prizePool || 0), 0);
  const totalSlotsFilled = tournaments.reduce((sum, t) => sum + (t.filledSlots || 0), 0);

  return (
    <div className="space-y-4">
      {/* Compact Featured Hero Banner */}
      <section className="relative rounded-2xl overflow-hidden border border-orange-500/30 bg-[#111115] shadow-lg shadow-orange-950/15">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-5 relative h-36 sm:h-44 lg:h-auto lg:min-h-[200px] overflow-hidden">
            <SafeImage
              src={ASSETS.heroBanner}
              alt={featured?.title || 'FF ADDA Championship Arena'}
              fallbackLabel="FF ADDA"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t lg:bg-gradient-to-r from-[#111115] via-[#111115]/35 to-transparent" />
            <div className="absolute bottom-2.5 left-4 right-4 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] font-mono text-zinc-200">
              <span className="text-[#A3FF12] font-semibold">● LIVE</span>
              <span aria-hidden="true" className="text-zinc-600">·</span>
              <span>{liveList.length} live</span>
              <span aria-hidden="true" className="text-zinc-600">·</span>
              <span className="text-orange-400">UPI Wallet</span>
            </div>
          </div>

          <div className="lg:col-span-7 p-4 sm:p-5 lg:p-6 flex flex-col justify-center gap-2.5 bg-[#111115] relative">
            <p className="text-[11px] font-semibold text-orange-400 tracking-wider uppercase">
              {featured ? `${featured.mode} · ${featured.mapName} · Featured` : t('hero_badge_fallback')}
            </p>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-display font-extrabold tracking-tight text-zinc-100 leading-tight">
              {featured ? featured.title : t('hero_title_fallback')}
            </h1>
            <p className="text-xs sm:text-sm text-zinc-400 leading-snug max-w-lg">
              {featured
                ? `${formatCurrency(featured.prizePool)} prize pool · ${formatCurrency(featured.perKillReward)} per kill. Protected room IDs & fast UPI payouts.`
                : t('hero_desc_fallback')}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => (featured ? onSelectTournament(featured) : onNavigateTab('tournaments'))}
                className="h-9 px-4 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-bold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                {featured ? t('btn_join_match') : t('btn_browse_matches')}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('wallet')}
                className="h-9 px-3.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 hover:border-[#A3FF12]/50 text-zinc-100 font-semibold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <WalletIcon className="w-3.5 h-3.5 text-[#A3FF12]" />
                {t('btn_add_cash')}
              </button>
              <button
                type="button"
                onClick={() => onOpenSubView('ai')}
                className="h-9 px-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 font-medium text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Bot className="w-3.5 h-3.5 text-orange-400" />
                {t('btn_ai_help')}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 4-column Platform KPI strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-[#111115] border border-zinc-800 hover:border-orange-500/30 transition-colors rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-zinc-500">{t('kpi_total_tournaments')}</p>
          <p className="text-3xl font-display font-bold text-zinc-100 tabular-nums mt-1">
            {tournaments.length}
          </p>
        </div>
        <div className="bg-[#111115] border border-zinc-800 hover:border-orange-500/30 transition-colors rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-zinc-500">{t('kpi_active_regs')}</p>
          <p className="text-3xl font-display font-bold text-zinc-100 tabular-nums mt-1">
            {totalSlotsFilled}
          </p>
        </div>
        <div className="bg-[#111115] border border-orange-500/25 rounded-2xl p-4 sm:p-5 relative overflow-hidden">
          <div className="absolute -right-6 -bottom-6 w-20 h-20 rounded-full bg-orange-500/10 blur-2xl pointer-events-none" />
          <p className="text-xs text-zinc-500">{t('kpi_total_prize')}</p>
          <p className="text-3xl font-display font-bold text-orange-400 tabular-nums mt-1">
            {formatCurrency(totalPrize)}
          </p>
        </div>
        <div className="bg-[#111115] border border-[#A3FF12]/25 rounded-2xl p-4 sm:p-5 relative overflow-hidden">
          <div className="absolute -right-6 -bottom-6 w-20 h-20 rounded-full bg-[#A3FF12]/10 blur-2xl pointer-events-none" />
          <p className="text-xs text-zinc-500">{t('kpi_live_now')}</p>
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
              {t('upcoming_live_title')}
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
            {t('view_all')}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {tournaments.length === 0 ? (
          <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-8 text-center space-y-2">
            <p className="text-sm font-medium text-zinc-200">{t('no_tournaments')}</p>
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

      {/* Compact Quick Links Strip (no extra image banner) */}
      <section className="rounded-2xl border border-zinc-800 bg-[#111115] px-4 py-3.5 sm:px-5 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-display font-bold text-zinc-100">
            {t('season_rewards')}
          </p>
          <p className="text-[11px] text-zinc-400">
            {t('season_rewards_sub')}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onOpenSubView('leaderboard')}
            className="h-9 px-3.5 rounded-xl bg-[#A3FF12] hover:bg-[#b5ff3b] text-zinc-950 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Trophy className="w-3.5 h-3.5" />
            {t('nav_leaderboard')}
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('wallet')}
            className="h-9 px-3.5 rounded-xl bg-zinc-900 border border-zinc-700 hover:border-orange-500/50 text-zinc-100 font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <WalletIcon className="w-3.5 h-3.5 text-orange-400" />
            {t('upi_wallet')}
          </button>
        </div>
      </section>

      {/* Top Leaderboard */}
      <section className="bg-[#111115] border border-zinc-800/80 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-display font-bold tracking-wide text-zinc-100 flex items-center gap-2">
            <Trophy className="w-5 h-5 text-[#A3FF12]" />
            {t('top_standings')}
          </h2>
          <button
            type="button"
            onClick={() => onOpenSubView('leaderboard')}
            className="text-xs font-semibold text-orange-400 hover:text-orange-300 cursor-pointer"
          >
            {t('full_table')}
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
      </section>
    </div>
  );
};
