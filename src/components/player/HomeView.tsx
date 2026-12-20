import React from 'react';
import { ArrowRight, Trophy, Megaphone, Wallet as WalletIcon } from 'lucide-react';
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
  const announcementText = (config.announcementText || '').trim() || t('hero_desc_fallback');
  const announcementPhoto = (config.announcementImageUrl || '').trim() || ASSETS.heroBanner;

  return (
    <div className="space-y-4">
      {/* Live Admin Announcement Banner with Photo Below */}
      <section className="rounded-2xl border border-orange-500/35 bg-gradient-to-r from-orange-500/12 via-[#111115] to-[#A3FF12]/10 p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div className="w-9 h-9 rounded-xl bg-orange-500/20 border border-orange-500/35 flex items-center justify-center shrink-0 mt-0.5">
              <Megaphone className="w-4 h-4 text-orange-400" />
            </div>
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="text-[11px] font-bold text-orange-400 uppercase tracking-wider">
                  {t('hero_badge_fallback')}
                </span>
                <span aria-hidden="true" className="text-zinc-600">·</span>
                <span className="text-[10px] font-mono text-[#A3FF12] font-semibold">
                  ● {liveList.length} live
                </span>
              </div>
              <p className="text-base sm:text-lg font-display font-bold text-zinc-100 leading-snug">
                {announcementTitle}
              </p>
              <p className="text-xs sm:text-sm text-zinc-300 leading-snug whitespace-pre-line">
                {announcementText}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigateTab('wallet')}
            className="h-9 px-3.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 hover:border-[#A3FF12]/50 text-zinc-100 font-semibold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <WalletIcon className="w-3.5 h-3.5 text-[#A3FF12]" />
            {t('btn_add_cash')}
          </button>
        </div>

        <div className="rounded-xl overflow-hidden border border-zinc-800/90 bg-[#09090B]">
          <SafeImage
            src={announcementPhoto}
            alt={announcementTitle}
            fallbackLabel="FF ADDA"
            className="w-full h-40 sm:h-52 md:h-60 object-cover"
          />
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
