import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ExternalLink,
  Gift,
  Trophy,
  Wallet,
  Zap,
} from 'lucide-react';
import type { PlatformConfig, PlayerTab, SubView, Tournament } from '../types';
import { buildTelegramUrl, formatCurrency } from '../lib/constants';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { PWAInstallButton } from './PWAInstallButton';

const FF_ASSETS = {
  hero: '/src/assets/images/ff_anime_hero_1798621970552.jpg',
  squad: '/src/assets/images/ff_ingame_squad_1798594010364.jpg',
  solo: '/src/assets/images/ff_ingame_solo_1798594009416.jpg',
  quiz: '/src/assets/images/ff_ingame_quiz_1798594011873.jpg',
  wallet: '/src/assets/images/ff_ingame_wallet_1798594010885.jpg',
};

const SHORT_FAQ = [
  {
    q: 'How to join?',
    a: 'Sign in, add Free Fire UID, choose Solo/Duo/Squad or Quiz, and tap Join.',
  },
  {
    q: 'Where is Room ID & Password?',
    a: 'Inside My Matches before match start.',
  },
  {
    q: 'How to deposit & withdraw?',
    a: 'Use UPI / QR for deposit and withdraw winning balance to your UPI.',
  },
  {
    q: 'How does Hard Quiz work?',
    a: '10 random questions, 8 seconds each. Speed + accuracy wins.',
  },
];

interface LandingViewProps {
  config: PlatformConfig;
  tournaments: Tournament[];
  signupBonusAmount: number;
  signedIn: boolean;
  onEnterArena: (tab?: PlayerTab, sub?: SubView) => void;
  onOpenAuth: (mode: 'signin' | 'signup') => void;
}

export const LandingView: React.FC<LandingViewProps> = ({
  config,
  tournaments,
  signupBonusAmount,
  signedIn,
  onEnterArena,
  onOpenAuth,
}) => {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const { isInstalled } = usePWAInstall();
  const quizEnabled = config.quizEnabled !== false;
  const telegramUrl = buildTelegramUrl(config.whatsappNumber, config.whatsappDefaultMessage);

  const liveStats = useMemo(() => {
    const active = tournaments.filter((t) => t.status === 'Upcoming' || t.status === 'Live');
    return {
      activeCount: active.length,
      totalPrize: active.reduce((sum, t) => sum + (Number(t.prizePool) || 0), 0),
    };
  }, [tournaments]);

  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className={`min-h-screen bg-[#060711] text-white flex flex-col ${isInstalled ? '' : 'pb-24 sm:pb-24'}`}>
      {/* Top Bar */}
      <header className="fixed top-0 left-0 right-0 z-40 h-16 bg-[#060711]/82 backdrop-blur-xl border-b border-white/10">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="text-2xl sm:text-3xl font-display font-extrabold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            FF{' '}
            <span className="bg-gradient-to-r from-[#FF3D00] via-[#FF7A00] to-[#FFD000] bg-clip-text text-transparent">
              ADDA
            </span>
          </a>

          <nav className="hidden md:flex items-center gap-8 text-sm font-semibold text-zinc-200">
            <button
              type="button"
              onClick={() => scrollTo('modes')}
              className="hover:text-[#00E5FF] transition-colors cursor-pointer"
            >
              Modes
            </button>
            {quizEnabled && (
              <button
                type="button"
                onClick={() => scrollTo('quiz')}
                className="hover:text-[#FFC400] transition-colors cursor-pointer"
              >
                Quiz
              </button>
            )}
            <button
              type="button"
              onClick={() => scrollTo('download')}
              className="hover:text-[#FF7A00] transition-colors cursor-pointer"
            >
              Download
            </button>
            <button
              type="button"
              onClick={() => scrollTo('faq')}
              className="hover:text-white transition-colors cursor-pointer"
            >
              FAQ
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton variant="nav" label="Download" />
            <button
              type="button"
              onClick={() => onEnterArena('home', null)}
              className="h-9 sm:h-10 px-3.5 sm:px-5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
            >
              <span>{signedIn ? 'Arena' : 'Play Now'}</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#00E5FF]" />
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Compact Framed Hero Banner + Headline */}
        <section className="relative overflow-hidden border-b border-white/10 bg-gradient-to-b from-[#0C1026] via-[#060711] to-[#060711]">
          <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 pt-20 sm:pt-24 pb-10 sm:pb-14">
            <div className="flex flex-col lg:flex-row lg:items-center gap-6 lg:gap-10">
              {/* Compact Squad Photo Card */}
              <div className="w-full lg:w-[46%] lg:order-2 shrink-0">
                <div className="relative rounded-2xl overflow-hidden border border-white/15 shadow-[0_12px_40px_rgba(0,0,0,0.55)] bg-[#0B0D1B]">
                  <img
                    src={FF_ASSETS.hero}
                    alt="FF ADDA Free Fire Tournament Squad"
                    className="w-full aspect-[16/9] object-cover object-top block"
                  />
                </div>
              </div>

              {/* Headline & Big Download CTA */}
              <div className="flex-1 lg:order-1 space-y-4 sm:space-y-5">
                <h1
                  className="font-display font-extrabold uppercase tracking-tight leading-[0.94]"
                  style={{ fontSize: 'clamp(2.5rem, 6vw, 4.75rem)' }}
                >
                  <span className="text-white">Free Fire </span>
                  <span className="bg-gradient-to-r from-[#FF4500] via-[#FF8C00] to-[#FFE000] bg-clip-text text-transparent">
                    Tournaments
                  </span>
                  {quizEnabled && (
                    <span className="block text-[#00E5FF]">&amp; Hard Quiz</span>
                  )}
                </h1>

                <p className="text-xs sm:text-base font-bold text-white tracking-wide flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <span className="text-[#00E676]">Instant Deposit</span>
                  <span className="text-zinc-500">·</span>
                  <span className="text-[#00E5FF]">Instant Withdrawal</span>
                  <span className="text-zinc-500">·</span>
                  <span className="text-[#FFD600]">Free Tournament</span>
                  <span className="text-zinc-500">·</span>
                  <span className="text-[#FF4DA6]">Free Promocodes</span>
                </p>

                {/* Big Eye-Catching Download App CTA */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
                  <PWAInstallButton variant="hero" label="Download App" />
                  <button
                    type="button"
                    onClick={() => onEnterArena('tournaments', null)}
                    className="h-14 sm:h-[60px] px-7 rounded-2xl bg-[#0B0A18]/90 hover:bg-[#14122B] border-2 border-[#00E5FF]/60 hover:border-[#00E5FF] text-white font-display font-extrabold uppercase tracking-wide text-lg inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-all shadow-[0_0_24px_rgba(0,229,255,0.2)]"
                  >
                    <span>Enter Arena</span>
                    <ArrowRight className="w-5 h-5 text-[#00E5FF]" />
                  </button>
                </div>

                {!signedIn && (
                  <button
                    type="button"
                    onClick={() => onOpenAuth(signupBonusAmount > 0 ? 'signup' : 'signin')}
                    className="inline-flex items-center gap-1.5 text-sm font-bold text-[#FFD600] hover:text-white transition-colors pt-0.5 cursor-pointer"
                  >
                    <span>
                      {signupBonusAmount > 0
                        ? `Signup Bonus: ₹${signupBonusAmount}`
                        : 'Sign In'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Eye-Catching 4 Core Highlights */}
        <section className="border-b border-white/10 bg-[#0B0D1B]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-7 grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5">
            <button
              type="button"
              onClick={() => onEnterArena('wallet', null)}
              className="group text-left rounded-2xl border border-[#00E676]/40 hover:border-[#00E676] bg-gradient-to-br from-[#00E676]/15 via-[#0E1322] to-[#0E1322] p-4 sm:p-5 transition-all hover:shadow-[0_0_26px_rgba(0,230,118,0.25)] cursor-pointer"
            >
              <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#00E676] to-[#00BFA5] flex items-center justify-center mb-3 shadow-[0_0_16px_rgba(0,230,118,0.4)]">
                <Zap className="w-5 h-5 text-[#060711]" />
              </div>
              <p className="text-base sm:text-xl font-display font-extrabold uppercase tracking-wide text-white leading-tight">
                Instant Deposit
              </p>
              <p className="text-[11px] sm:text-xs text-[#00E676] font-bold mt-0.5">
                UPI / QR
              </p>
            </button>

            <button
              type="button"
              onClick={() => onEnterArena('wallet', null)}
              className="group text-left rounded-2xl border border-[#00E5FF]/40 hover:border-[#00E5FF] bg-gradient-to-br from-[#00E5FF]/15 via-[#0E1322] to-[#0E1322] p-4 sm:p-5 transition-all hover:shadow-[0_0_26px_rgba(0,229,255,0.25)] cursor-pointer"
            >
              <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#00E5FF] to-[#0091EA] flex items-center justify-center mb-3 shadow-[0_0_16px_rgba(0,229,255,0.4)]">
                <Wallet className="w-5 h-5 text-[#060711]" />
              </div>
              <p className="text-base sm:text-xl font-display font-extrabold uppercase tracking-wide text-white leading-tight">
                Instant Withdrawal
              </p>
              <p className="text-[11px] sm:text-xs text-[#00E5FF] font-bold mt-0.5">
                Direct UPI
              </p>
            </button>

            <button
              type="button"
              onClick={() => onEnterArena('tournaments', null)}
              className="group text-left rounded-2xl border border-[#FFD600]/45 hover:border-[#FFD600] bg-gradient-to-br from-[#FF6D00]/20 via-[#0E1322] to-[#0E1322] p-4 sm:p-5 transition-all hover:shadow-[0_0_26px_rgba(255,180,0,0.28)] cursor-pointer"
            >
              <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#FF5500] to-[#FFD600] flex items-center justify-center mb-3 shadow-[0_0_16px_rgba(255,150,0,0.4)]">
                <Trophy className="w-5 h-5 text-[#060711]" />
              </div>
              <p className="text-base sm:text-xl font-display font-extrabold uppercase tracking-wide text-white leading-tight">
                Free Tournament
              </p>
              <p className="text-[11px] sm:text-xs text-[#FFD600] font-bold mt-0.5">
                Solo · Duo · Squad
              </p>
            </button>

            <button
              type="button"
              onClick={() => onEnterArena('wallet', null)}
              className="group text-left rounded-2xl border border-[#FF4DA6]/45 hover:border-[#FF4DA6] bg-gradient-to-br from-[#FF2E93]/18 via-[#0E1322] to-[#0E1322] p-4 sm:p-5 transition-all hover:shadow-[0_0_26px_rgba(255,46,147,0.28)] cursor-pointer"
            >
              <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#FF2E93] to-[#A855F7] flex items-center justify-center mb-3 shadow-[0_0_16px_rgba(255,46,147,0.4)]">
                <Gift className="w-5 h-5 text-white" />
              </div>
              <p className="text-base sm:text-xl font-display font-extrabold uppercase tracking-wide text-white leading-tight">
                Free Promocodes
              </p>
              <p className="text-[11px] sm:text-xs text-[#FF6BB5] font-bold mt-0.5">
                Bonus Rewards
              </p>
            </button>
          </div>
        </section>

        {/* Live Counter Bar */}
        {(liveStats.activeCount > 0 || liveStats.totalPrize > 0) && (
          <section className="border-b border-white/10 bg-[#0B0917]">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-center gap-8 sm:gap-14">
              <div className="text-center">
                <p className="text-2xl sm:text-3xl font-display font-extrabold text-white tabular-nums">
                  {liveStats.activeCount}
                </p>
                <p className="text-[10px] uppercase tracking-[0.2em] text-zinc-400 font-semibold">
                  Active Lobbies
                </p>
              </div>
              <div className="text-center">
                <p className="text-2xl sm:text-3xl font-display font-extrabold text-[#FFD600] tabular-nums">
                  {formatCurrency(liveStats.totalPrize)}
                </p>
                <p className="text-[10px] uppercase tracking-[0.2em] text-zinc-400 font-semibold">
                  Prize Pool
                </p>
              </div>
            </div>
          </section>
        )}

        {/* Vibrant Free Fire Mode Grid */}
        <section id="modes" className="max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
          <h2 className="text-3xl sm:text-5xl font-display font-extrabold uppercase tracking-tight mb-7 sm:mb-9">
            <span className="text-white">Game </span>
            <span className="bg-gradient-to-r from-[#FF3D00] to-[#FFD600] bg-clip-text text-transparent">
              Modes
            </span>
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
            {/* Squad & Duo */}
            <button
              type="button"
              onClick={() => onEnterArena('tournaments', null)}
              className="md:col-span-2 relative overflow-hidden rounded-2xl border-2 border-white/10 hover:border-[#FF7A00] bg-[#100E1F] min-h-[260px] sm:min-h-[340px] flex items-end text-left group cursor-pointer transition-colors"
            >
              <img
                src={FF_ASSETS.squad}
                alt="Squad and Duo Free Fire Rooms"
                className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.05]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#07060F]/95 via-[#07060F]/30 to-transparent" />
              <div className="relative z-10 p-6 sm:p-7 flex items-end justify-between gap-4 w-full">
                <div>
                  <h3 className="text-3xl sm:text-4xl font-display font-extrabold uppercase text-white">
                    Squad &amp; Duo
                  </h3>
                  <p className="text-xs sm:text-sm font-semibold text-[#FFC400] mt-0.5">
                    Custom Rooms · Room ID
                  </p>
                </div>
                <span className="h-11 w-11 rounded-xl bg-gradient-to-br from-[#FF3D00] to-[#FFC400] text-[#07060F] flex items-center justify-center shrink-0">
                  <ArrowRight className="w-5 h-5" />
                </span>
              </div>
            </button>

            {/* Solo */}
            <button
              type="button"
              onClick={() => onEnterArena('tournaments', null)}
              className="relative overflow-hidden rounded-2xl border-2 border-white/10 hover:border-[#00E5FF] bg-[#100E1F] min-h-[240px] sm:min-h-[340px] flex items-end text-left group cursor-pointer transition-colors"
            >
              <img
                src={FF_ASSETS.solo}
                alt="Solo Free Fire Clash"
                className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.05]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#07060F]/95 via-[#07060F]/30 to-transparent" />
              <div className="relative z-10 p-6 w-full">
                <h3 className="text-3xl font-display font-extrabold uppercase text-white">
                  Solo Clash
                </h3>
                <p className="text-xs sm:text-sm font-semibold text-[#00E5FF] mt-0.5">
                  Kill + Rank Points
                </p>
              </div>
            </button>

            {/* UPI Wallet */}
            <button
              type="button"
              onClick={() => onEnterArena('wallet', null)}
              className="relative overflow-hidden rounded-2xl border-2 border-white/10 hover:border-[#FFD600] bg-[#100E1F] min-h-[240px] sm:min-h-[310px] flex items-end text-left group cursor-pointer transition-colors"
            >
              <img
                src={FF_ASSETS.wallet}
                alt="Instant Deposit and Withdrawal"
                className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.05]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#07060F]/95 via-[#07060F]/35 to-transparent" />
              <div className="relative z-10 p-6 w-full">
                <h3 className="text-3xl font-display font-extrabold uppercase text-white">
                  UPI Wallet
                </h3>
                <p className="text-xs sm:text-sm font-semibold text-[#FFD600] mt-0.5">
                  Instant Deposit &amp; Withdrawal
                </p>
              </div>
            </button>

            {/* Hard Quiz */}
            <button
              id="quiz"
              type="button"
              onClick={() => onEnterArena('home', quizEnabled ? 'quiz' : null)}
              className="md:col-span-2 relative overflow-hidden rounded-2xl border-2 border-white/10 hover:border-[#00E5FF] bg-[#100E1F] min-h-[260px] sm:min-h-[310px] flex items-end text-left group cursor-pointer transition-colors"
            >
              <img
                src={FF_ASSETS.quiz}
                alt="Free Fire Hard Quiz Tournament"
                className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.05]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#07060F]/95 via-[#07060F]/30 to-transparent" />
              <div className="relative z-10 p-6 sm:p-7 flex items-end justify-between gap-4 w-full">
                <div>
                  <h3 className="text-3xl sm:text-4xl font-display font-extrabold uppercase text-white">
                    Hard Quiz <span className="text-[#00E5FF]">Arena</span>
                  </h3>
                  <p className="text-xs sm:text-sm font-semibold text-[#FFC400] mt-0.5">
                    10 Q · 8 Sec · Free &amp; Paid
                  </p>
                </div>
                <span className="h-11 w-11 rounded-xl bg-gradient-to-br from-[#00E5FF] to-[#0077FF] text-[#07060F] flex items-center justify-center shrink-0">
                  <ArrowRight className="w-5 h-5" />
                </span>
              </div>
            </button>
          </div>
        </section>

        {/* HUGE Unmissable Download App Banner */}
        <section id="download" className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
          <div className="relative overflow-hidden rounded-3xl border-2 border-[#FF7A00]/60 bg-gradient-to-r from-[#240B1A] via-[#131029] to-[#082030] p-7 sm:p-12 shadow-[0_0_50px_rgba(255,106,0,0.18)]">
            <div className="flex flex-col lg:flex-row items-center justify-between gap-8 text-center lg:text-left">
              <div className="flex flex-col sm:flex-row items-center gap-6">
                <img
                  src="/pwa-512x512.png"
                  alt="FF ADDA App"
                  className="w-24 h-24 sm:w-28 sm:h-28 rounded-3xl border-2 border-[#FFC400]/70 object-cover shrink-0 shadow-[0_0_32px_rgba(255,168,0,0.35)]"
                />
                <div className="space-y-1.5">
                  <h2 className="text-3xl sm:text-5xl font-display font-extrabold uppercase tracking-tight text-white">
                    Download{' '}
                    <span className="bg-gradient-to-r from-[#FF5500] to-[#FFD600] bg-clip-text text-transparent">
                      FF ADDA App
                    </span>
                  </h2>
                  <p className="text-sm sm:text-base font-semibold text-[#00E5FF]">
                    Android · iPhone · Desktop
                  </p>
                </div>
              </div>

              <div className="w-full lg:w-auto flex flex-col sm:flex-row items-center justify-center gap-3 shrink-0">
                <PWAInstallButton variant="banner" label="Download App Now" fullWidth />
              </div>
            </div>
          </div>
        </section>

        {/* 3 Short Steps */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              { n: '01', title: 'Sign In', sub: 'Add Free Fire UID', color: 'text-[#FF7A00]' },
              { n: '02', title: 'Join', sub: 'Room or Quiz', color: 'text-[#00E5FF]' },
              { n: '03', title: 'Win', sub: 'Instant Payout', color: 'text-[#FFD600]' },
            ].map((s) => (
              <div
                key={s.n}
                className="rounded-2xl border border-white/10 bg-[#100E1F] p-6 flex items-center gap-4"
              >
                <span className={`font-display text-4xl font-extrabold ${s.color}`}>{s.n}</span>
                <div>
                  <h3 className="text-2xl font-display font-bold uppercase text-white leading-tight">
                    {s.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-zinc-400">{s.sub}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Compact FAQ */}
        <section id="faq" className="border-t border-white/10 bg-[#0B0917] py-12 sm:py-16">
          <div className="max-w-3xl mx-auto px-4 sm:px-6">
            <h2 className="text-3xl sm:text-4xl font-display font-extrabold uppercase text-white mb-6">
              FAQ
            </h2>
            <div className="divide-y divide-white/10 border-y border-white/10">
              {SHORT_FAQ.map((item, idx) => {
                const open = openFaq === idx;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      onClick={() => setOpenFaq(open ? null : idx)}
                      className="w-full py-4 flex items-center justify-between gap-4 text-left cursor-pointer"
                    >
                      <span className="text-sm sm:text-base font-bold text-white">{item.q}</span>
                      <ChevronDown
                        className={`w-4 h-4 shrink-0 transition-transform ${
                          open ? 'rotate-180 text-[#FF7A00]' : 'text-zinc-400'
                        }`}
                      />
                    </button>
                    {open && (
                      <p className="pb-4 text-xs sm:text-sm text-zinc-300 leading-relaxed">
                        {item.a}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Minimal Footer */}
      <footer className="border-t border-white/10 bg-[#07060F] py-7">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-zinc-400">
          <p className="font-semibold">© {new Date().getFullYear()} FF ADDA</p>
          <div className="flex flex-wrap items-center gap-6">
            <button
              type="button"
              onClick={() => onEnterArena('tournaments', null)}
              className="hover:text-white cursor-pointer"
            >
              Tournaments
            </button>
            <button
              type="button"
              onClick={() => onEnterArena('home', 'support')}
              className="hover:text-white cursor-pointer"
            >
              Help
            </button>
            <button
              type="button"
              onClick={() => onEnterArena('home', 'legal')}
              className="hover:text-white cursor-pointer"
            >
              Terms
            </button>
            <a
              href={telegramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 hover:text-[#00E5FF]"
            >
              <span>Telegram</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </footer>

      {/* Sticky Big Bottom Download App Bar */}
      {!isInstalled && (
        <div className="fixed bottom-0 left-0 right-0 z-40 bg-[#090714]/95 backdrop-blur-xl border-t-2 border-[#FF7A00]/80 shadow-[0_-12px_36px_rgba(255,106,0,0.22)] pb-safe">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src="/pwa-192x192.png"
                alt="FF ADDA App"
                className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl border border-[#FFC400]/60 shrink-0 object-cover"
              />
              <div className="min-w-0 leading-tight">
                <p className="text-sm sm:text-base font-display font-extrabold uppercase tracking-wide text-white truncate">
                  FF <span className="text-[#FFC400]">ADDA</span> App
                </p>
                <p className="text-[11px] font-semibold text-[#00E5FF] truncate">
                  Android · iPhone · Fast
                </p>
              </div>
            </div>

            <div className="shrink-0">
              <PWAInstallButton variant="banner" label="Download App" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
