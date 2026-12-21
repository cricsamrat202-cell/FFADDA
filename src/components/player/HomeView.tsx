import React from 'react';
import { ArrowRight, Megaphone, Trophy, Wallet as WalletIcon } from 'lucide-react';
import type { LeaderboardEntry, PlatformConfig, PlayerTab, SubView, Tournament } from '../../types';
import { ASSETS, formatCurrency } from '../../lib/constants';
import { SafeImage } from '../SafeImage';
import { TournamentCard } from './TournamentCard';
import { useLanguage } from '../../lib/i18n';

interface HomeViewProps {
  config: PlatformConfig;
  tournaments: Tournament[];
  leaderboard: LeaderboardEntry[];
  registeredIds: Set<string>;
  nowMs: number;
  onSelectTournament: (t: Tournament) => void;
  onNavigateTab: (tab: PlayerTab) => void;
  onOpenSubView: (view: SubView) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  config,
  tournaments,
  leaderboard,
  registeredIds,
  nowMs,
  onSelectTournament,
  onNavigateTab,
  onOpenSubView,
}) => {
  const { t } = useLanguage();
  const liveList = tournaments.filter((t) => t.status === 'Live');
  const upcomingList = tournaments.filter((t) => t.status === 'Upcoming');
  const completedList = tournaments.filter((t) => t.status === 'Completed');
  const totalPrize = tournaments.reduce((sum, t) => sum + (t.prizePool || 0), 0);
  const totalSlotsFilled = tournaments.reduce((sum, t) => sum + (t.filledSlots || 0), 0);

  const announcementTitle = (config.announcementTitle || '').trim() || t('hero_title_fallback');
  const announcementPhoto = (config.announcementImageUrl || '').trim() || ASSETS.heroBanner;
  const tickerText = (config.tickerText || '').trim();
  const showTicker = Boolean(config.tickerEnabled && tickerText);

  return (
    <div className="space-y-4">
      {/* Live Scrolling Notice Bar (Admin toggleable) */}
      {showTicker && (
        <div
          role="region"
          aria-label="Live notice"
          className="marquee-wrapper relative overflow-hidden rounded-xl border border-orange-500/40 bg-gradient-to-r from-[#18100A] via-[#111115] to-[#18100A] h-9 flex items-center"
        >
          <div className="relative z-10 shrink-0 h-full px-2.5 sm:px-3 bg-orange-500 text-zinc-950 font-display font-bold text-xs tracking-wider uppercase flex items-center gap-1.5 shadow-[6px_0_16px_rgba(9,9,11,0.85)]">
            <Megaphone className="w-3.5 h-3.5 shrink-0" />
            <span>Live</span>
          </div>
          <div className="relative flex-1 overflow-hidden">
            <div className="animate-marquee whitespace-nowrap items-center text-xs sm:text-[13px] font-semibold text-zinc-100">
              <span className="inline-flex items-center pr-12">
                {tickerText}
                <span className="mx-6 text-orange-400">•</span>
                {tickerText}
                <span className="mx-6 text-orange-400">•</span>
              </span>
              <span className="inline-flex items-center pr-12" aria-hidden="true">
                {tickerText}
                <span className="mx-6 text-orange-400">•</span>
                {tickerText}
                <span className="mx-6 text-orange-400">•</span>
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Full-Width Ambient Banner with Uncropped Crisp Photo */}
      <section className="relative rounded-2xl overflow-hidden border border-orange-500/35 bg-[#09090B] flex items-center justify-center">
        <img
          src={announcementPhoto}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover blur-2xl scale-125 opacity-60 pointer-events-none select-none"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-black/45 via-transparent to-black/45 pointer-events-none" />
        <SafeImage
          src={announcementPhoto}
          alt={announcementTitle}
          fallbackLabel="FF ADDA"
          className="relative z-10 w-full h-auto max-h-36 sm:max-h-40 md:max-h-44 object-contain block mx-auto drop-shadow-[0_0_20px_rgba(0,0,0,0.65)]"
        />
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
