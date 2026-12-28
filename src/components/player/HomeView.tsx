import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Brain, ChevronLeft, ChevronRight, Megaphone, Trophy, Wallet as WalletIcon } from 'lucide-react';
import type { BannerSlideItem, LeaderboardEntry, PlatformConfig, PlayerTab, SubView, Tournament } from '../../types';
import { ASSETS, formatCurrency } from '../../lib/constants';
import { SafeImage } from '../SafeImage';
import { TournamentCard } from './TournamentCard';
import { useLanguage } from '../../lib/i18n';

interface HomeViewProps {
  config: PlatformConfig;
  tournaments: Tournament[];
  leaderboard: LeaderboardEntry[];
  banners?: BannerSlideItem[];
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
  banners = [],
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
  const announcementText = (config.announcementText || '').trim();
  const announcementPhoto = (config.announcementImageUrl || '').trim() || ASSETS.heroBanner;

  const customTicker = (config.tickerText || '').trim();
  const autoTickerText = useMemo(() => {
    if (customTicker) return customTicker;
    const parts: string[] = [];
    if (announcementText) {
      parts.push(announcementText);
    }
    if (liveList.length > 0) {
      parts.push(`🔥 ${liveList.length} Match LIVE Now — Join Fast!`);
    }
    if (upcomingList.length > 0) {
      const next = upcomingList[0];
      parts.push(
        `🎮 Next: ${next.title} · Prize ${formatCurrency(next.prizePool)} · ${
          next.entryType === 'Free' || next.entryFee === 0 ? 'Free Entry' : `Entry ${formatCurrency(next.entryFee)}`
        }`
      );
    }
    parts.push('⚡ Fast Deposit & Fast Payout · 100% Trusted & Instant · 24/7 Service');
    return parts.join('   •   ');
  }, [customTicker, announcementText, liveList, upcomingList]);

  // Visible by default; only hidden if Admin explicitly switches tickerEnabled to false
  const showTicker = config.tickerEnabled !== false && Boolean(autoTickerText);

  type BannerSlide =
    | { kind: 'announcement'; key: string; image: string; title: string }
    | { kind: 'tournament'; key: string; tournament: Tournament }
    | { kind: 'promo'; key: string };

  const slides: BannerSlide[] = useMemo(() => {
    const list: BannerSlide[] = [
      { kind: 'announcement', key: 'ann', image: announcementPhoto, title: announcementTitle },
    ];
    banners.forEach((b) => {
      if (b.imageUrl) {
        list.push({
          kind: 'announcement',
          key: `banner_${b.id}`,
          image: b.imageUrl,
          title: b.title || 'FF ADDA',
        });
      }
    });
    const featuredMatches = [...liveList, ...upcomingList].slice(0, 4);
    if (featuredMatches.length > 0) {
      featuredMatches.forEach((match) => {
        list.push({ kind: 'tournament', key: `t_${match.id}`, tournament: match });
      });
    } else if (banners.length === 0) {
      list.push({ kind: 'promo', key: 'promo_default' });
    }
    return list;
  }, [announcementPhoto, announcementTitle, banners, liveList, upcomingList]);

  const [slideIdx, setSlideIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    if (slideIdx >= slides.length) setSlideIdx(0);
  }, [slideIdx, slides.length]);

  useEffect(() => {
    if (paused || slides.length <= 1) return;
    const id = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % slides.length);
    }, 3500);
    return () => window.clearInterval(id);
  }, [paused, slides.length]);

  const goPrev = () => setSlideIdx((prev) => (prev - 1 + slides.length) % slides.length);
  const goNext = () => setSlideIdx((prev) => (prev + 1) % slides.length);

  return (
    <div className="space-y-4">
      {/* Unified Live Scrolling Banner (Auto-Sliding Slides + Integrated Live Marquee Strip) */}
      <section
        aria-label="Live scrolling banner"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onTouchStart={(e) => {
          setPaused(true);
          touchStartX.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          const startX = touchStartX.current;
          const endX = e.changedTouches[0]?.clientX ?? null;
          if (startX !== null && endX !== null) {
            const delta = endX - startX;
            if (delta < -40) goNext();
            else if (delta > 40) goPrev();
          }
          touchStartX.current = null;
          setPaused(false);
        }}
        className="relative rounded-2xl overflow-hidden border border-orange-500/45 bg-[#09090B] shadow-[0_0_24px_rgba(255,107,0,0.12)]"
      >
        {/* Sliding Banner Track */}
        <div className="relative overflow-hidden">
          <div
            className="flex transition-transform duration-700 ease-out"
            style={{ transform: `translate3d(-${slideIdx * 100}%, 0, 0)` }}
          >
            {slides.map((slide) => {
              if (slide.kind === 'announcement') {
                return (
                  <div
                    key={slide.key}
                    className="w-full shrink-0 relative h-36 sm:h-40 md:h-44 flex items-center justify-center bg-[#09090B]"
                  >
                    <img
                      src={slide.image}
                      alt=""
                      aria-hidden="true"
                      className="absolute inset-0 w-full h-full object-cover blur-2xl scale-125 opacity-60 pointer-events-none select-none"
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-black/45 via-transparent to-black/45 pointer-events-none" />
                    <SafeImage
                      src={slide.image}
                      alt={slide.title}
                      fallbackLabel="FF ADDA"
                      className="relative z-10 w-full h-full object-contain block mx-auto drop-shadow-[0_0_20px_rgba(0,0,0,0.65)]"
                    />
                  </div>
                );
              }

              if (slide.kind === 'tournament') {
                const match = slide.tournament;
                const isLive = match.status === 'Live';
                return (
                  <button
                    key={slide.key}
                    type="button"
                    onClick={() => onSelectTournament(match)}
                    className="w-full shrink-0 relative h-36 sm:h-40 md:h-44 overflow-hidden text-left bg-[#09090B] cursor-pointer group"
                  >
                    <SafeImage
                      src={match.bannerUrl || ASSETS.heroBanner}
                      alt={match.title}
                      fallbackLabel="FF ADDA"
                      className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/55 to-black/25" />
                    <div className="relative z-10 h-full p-4 sm:p-5 flex flex-col justify-between">
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                            isLive
                              ? 'bg-red-500 text-white'
                              : 'bg-orange-500 text-zinc-950'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isLive ? 'bg-white animate-ping' : 'bg-zinc-950'
                            }`}
                          />
                          {match.status}
                        </span>
                        <span className="text-[11px] font-semibold text-[#A3FF12] drop-shadow">
                          {match.mode} · {match.mapName}
                        </span>
                      </div>
                      <div className="space-y-1">
                        <h2 className="text-xl sm:text-2xl font-display font-extrabold text-white tracking-wide line-clamp-1 drop-shadow">
                          {match.title}
                        </h2>
                        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                          <span className="text-[#A3FF12]">
                            Prize: {formatCurrency(match.prizePool)}
                          </span>
                          <span className="text-zinc-400">·</span>
                          <span className="text-orange-300">
                            {match.entryType === 'Free' || match.entryFee === 0
                              ? 'Free Entry'
                              : `Entry: ${formatCurrency(match.entryFee)}`}
                          </span>
                          <span className="ml-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-orange-500 text-zinc-950 font-bold text-[11px]">
                            Join Now
                            <ArrowRight className="w-3 h-3" />
                          </span>
                        </div>
                      </div>
                    </div>
                  </button>
                );
              }

              return (
                <button
                  key={slide.key}
                  type="button"
                  onClick={() => onNavigateTab('tournaments')}
                  className="w-full shrink-0 relative h-36 sm:h-40 md:h-44 overflow-hidden text-left bg-gradient-to-r from-[#1D0F07] via-[#111115] to-[#0D1A08] p-5 flex items-center justify-between gap-4 cursor-pointer"
                >
                  <div className="space-y-1.5">
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#A3FF12]">
                      <Trophy className="w-3.5 h-3.5" />
                      Daily Custom Rooms
                    </span>
                    <h2 className="text-2xl sm:text-3xl font-display font-extrabold text-zinc-100 leading-tight">
                      Fast Deposit &amp; Instant Payout
                    </h2>
                    <p className="text-xs text-zinc-400">
                      Solo, Duo &amp; Squad matches — 100% trusted UPI wallet.
                    </p>
                  </div>
                  <span className="shrink-0 h-9 px-3.5 rounded-xl bg-orange-500 text-zinc-950 font-bold text-xs inline-flex items-center gap-1">
                    Explore
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </button>
              );
            })}
          </div>

          {/* Left/Right Desktop Arrows */}
          {slides.length > 1 && (
            <>
              <button
                type="button"
                onClick={goPrev}
                aria-label="Previous banner"
                className="hidden sm:flex absolute left-2 top-1/2 -translate-y-1/2 z-20 w-7 h-7 rounded-full bg-black/55 hover:bg-black/80 border border-white/15 items-center justify-center text-white cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={goNext}
                aria-label="Next banner"
                className="hidden sm:flex absolute right-2 top-1/2 -translate-y-1/2 z-20 w-7 h-7 rounded-full bg-black/55 hover:bg-black/80 border border-white/15 items-center justify-center text-white cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              {/* Slide Dots */}
              <div className="absolute bottom-2 right-2.5 z-20 flex items-center gap-1.5 bg-black/55 px-2 py-1 rounded-full backdrop-blur-sm">
                {slides.map((s, i) => (
                  <button
                    key={s.key}
                    type="button"
                    aria-label={`Slide ${i + 1}`}
                    onClick={() => setSlideIdx(i)}
                    className={`h-1.5 rounded-full transition-all cursor-pointer ${
                      i === slideIdx ? 'w-4 bg-orange-400' : 'w-1.5 bg-zinc-400/70 hover:bg-white'
                    }`}
                  />
                ))}
              </div>
            </>
          )}
        </div>

        {/* Integrated Live Scrolling Notice Ribbon (Docked cleanly at bottom of top banner) */}
        {showTicker && (
          <div
            role="region"
            aria-label="Live scrolling notice"
            className="marquee-wrapper relative overflow-hidden border-t border-orange-500/35 bg-gradient-to-r from-[#1A0E06] via-[#111115] to-[#1A0E06] h-8 flex items-center"
          >
            <div className="relative z-10 shrink-0 h-full px-2.5 bg-orange-500 text-zinc-950 font-display font-bold text-[11px] tracking-wider uppercase flex items-center gap-1.5 shadow-[6px_0_16px_rgba(9,9,11,0.9)]">
              <span className="w-1.5 h-1.5 rounded-full bg-zinc-950 animate-pulse" />
              <Megaphone className="w-3 h-3 shrink-0" />
              <span>Live</span>
            </div>
            <div className="relative flex-1 overflow-hidden">
              <div className="animate-marquee whitespace-nowrap items-center text-[12px] font-semibold text-zinc-100">
                <span className="inline-flex items-center pr-12">
                  {autoTickerText}
                  <span className="mx-6 text-orange-400">•</span>
                  {autoTickerText}
                  <span className="mx-6 text-orange-400">•</span>
                </span>
                <span className="inline-flex items-center pr-12" aria-hidden="true">
                  {autoTickerText}
                  <span className="mx-6 text-orange-400">•</span>
                  {autoTickerText}
                  <span className="mx-6 text-orange-400">•</span>
                </span>
              </div>
            </div>
          </div>
        )}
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

      {/* Free Fire Hard Quiz Tournament Banner */}
      {config.quizEnabled !== false && (
        <section>
          <button
            type="button"
            onClick={() => onOpenSubView('quiz')}
            className="w-full rounded-2xl border border-[#A3FF12]/40 bg-gradient-to-r from-[#131F0B] via-[#111115] to-[#23140A] hover:border-[#A3FF12]/70 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 text-left transition-all cursor-pointer group"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-[#A3FF12]/15 border border-[#A3FF12]/40 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                <Brain className="w-6 h-6 text-[#A3FF12]" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-[#A3FF12] text-zinc-950 text-[9px] font-bold uppercase tracking-wider">
                    Skill Quiz
                  </span>
                  <span className="text-[11px] font-semibold text-orange-300">
                    10 Hard Q · 8s Timer
                  </span>
                </div>
                <h2 className="text-lg sm:text-xl font-display font-bold text-zinc-100 mt-0.5">
                  FF Hard Quiz Tournament
                </h2>
                <p className="text-xs text-zinc-400">
                  Random questions for every player · Faster right answers win! Free &amp; Paid rooms.
                </p>
              </div>
            </div>
            <span className="h-10 px-4 rounded-xl bg-[#A3FF12] group-hover:bg-[#b5ff3b] text-zinc-950 font-bold text-xs inline-flex items-center gap-1.5 shrink-0 transition-colors">
              Play Quiz
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </button>
        </section>
      )}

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
