import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X, Share } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  appName?: string;
  label?: string;
  fullWidth?: boolean;
  variant?: 'default' | 'gold' | 'hero' | 'banner' | 'nav';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  appName = 'FF ADDA',
  label,
  fullWidth = false,
  variant = 'default',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  const buttonText =
    label || (isInstallable ? 'Install App' : isIOS ? 'Add App' : 'Get App');

  const isGold = variant === 'gold';
  const isHero = variant === 'hero';
  const isBanner = variant === 'banner';
  const isNav = variant === 'nav';
  const isFiery = isHero || isBanner || isNav;

  const buttonClass = isHero
    ? `h-14 sm:h-[60px] px-7 sm:px-9 rounded-2xl bg-gradient-to-r from-[#FF3D00] via-[#FF7A00] to-[#FFC400] hover:brightness-110 text-[#09070F] font-display font-extrabold uppercase tracking-wide text-lg sm:text-xl inline-flex items-center justify-center gap-2.5 whitespace-nowrap cursor-pointer transition-all shadow-[0_0_32px_rgba(255,106,0,0.55)] hover:shadow-[0_0_44px_rgba(255,168,0,0.75)] ${fullWidth ? 'w-full' : ''}`
    : isBanner
      ? `h-12 sm:h-14 px-5 sm:px-10 rounded-2xl bg-gradient-to-r from-[#FF3D00] via-[#FF7A00] to-[#FFC400] hover:brightness-110 text-[#09070F] font-display font-extrabold uppercase tracking-wide text-base sm:text-xl inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-all shadow-[0_0_34px_rgba(255,106,0,0.5)] ${fullWidth ? 'w-full' : ''}`
      : isNav
        ? 'h-9 sm:h-10 px-3.5 sm:px-4 rounded-xl bg-gradient-to-r from-[#FF3D00] via-[#FF7A00] to-[#FFC400] hover:brightness-110 text-[#09070F] font-extrabold text-xs sm:text-sm inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-all shadow-[0_0_18px_rgba(255,106,0,0.45)]'
        : compact
          ? isGold
            ? 'h-9 px-3.5 rounded-full bg-white/[0.06] border border-white/15 hover:border-[#D4AF37]/60 text-xs font-medium text-zinc-100 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors'
            : 'h-9 px-3 rounded-xl bg-zinc-900 border border-zinc-700 hover:border-orange-500/60 text-xs font-semibold text-zinc-100 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors'
          : isGold
            ? `h-12 px-6 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/20 text-zinc-50 font-semibold text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors backdrop-blur-sm ${fullWidth ? 'w-full' : ''}`
            : `h-10 px-4 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-bold text-xs inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors ${fullWidth ? 'w-full' : ''}`;

  const iconSize = isHero || isBanner ? 'w-5 h-5 sm:w-6 sm:h-6' : 'w-4 h-4';

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={buttonClass}
        title={`Download ${appName} App`}
      >
        {isInstallable || isFiery ? (
          <Download
            className={`${iconSize} shrink-0 ${
              isFiery
                ? 'text-[#09070F]'
                : isGold
                  ? 'text-[#E5C454]'
                  : compact
                    ? 'text-orange-400'
                    : 'text-zinc-950'
            }`}
          />
        ) : (
          <Smartphone
            className={`${iconSize} shrink-0 ${
              isGold ? 'text-[#E5C454]' : compact ? 'text-orange-400' : 'text-zinc-950'
            }`}
          />
        )}
        <span className={compact && !isNav ? 'hidden sm:inline' : ''}>{buttonText}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`max-w-sm w-full bg-[#100E1F] border rounded-2xl p-5 space-y-4 ${
              isFiery ? 'border-[#FF7A00]/60 shadow-[0_0_40px_rgba(255,106,0,0.25)]' : 'border-zinc-700'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt={appName}
                  className="w-12 h-12 rounded-xl border border-white/20"
                />
                <div>
                  <h3 className="text-xl font-display font-extrabold text-white">Download {appName}</h3>
                  <p className="text-[11px] text-zinc-400">Install on Home Screen</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="space-y-2.5 text-xs text-zinc-200 bg-[#07060F] border border-white/10 rounded-xl p-3.5 leading-relaxed">
                <p className={`font-semibold ${isFiery ? 'text-[#00E5FF]' : isGold ? 'text-[#E5C454]' : 'text-[#A3FF12]'}`}>
                  iPhone / iPad (Safari):
                </p>
                <p className="flex items-center gap-2">
                  <span>1. Tap</span>
                  <Share className={`w-3.5 h-3.5 inline ${isFiery ? 'text-[#FFC400]' : isGold ? 'text-[#D4AF37]' : 'text-orange-400'}`} />
                  <strong>Share</strong>
                </p>
                <p>2. Tap <strong>Add to Home Screen</strong></p>
                <p>3. Tap <strong>Add</strong></p>
              </div>
            ) : (
              <div className="space-y-2.5 text-xs text-zinc-200 bg-[#07060F] border border-white/10 rounded-xl p-3.5 leading-relaxed">
                <p className={`font-semibold ${isFiery ? 'text-[#00E5FF]' : isGold ? 'text-[#E5C454]' : 'text-[#A3FF12]'}`}>
                  Android (Chrome):
                </p>
                <p>1. Open in <strong>Google Chrome</strong></p>
                <p>2. Tap <strong>⋮ (3 dots)</strong> top right</p>
                <p>3. Tap <strong>Install app</strong> / <strong>Add to Home screen</strong></p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className={`w-full h-11 rounded-xl font-extrabold text-xs uppercase tracking-wide cursor-pointer ${
                isFiery
                  ? 'bg-gradient-to-r from-[#FF3D00] via-[#FF7A00] to-[#FFC400] text-[#09070F]'
                  : isGold
                    ? 'bg-[#D4AF37] hover:bg-[#E5C454] text-[#050608]'
                    : 'bg-orange-500 hover:bg-orange-400 text-zinc-950'
              }`}
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 md:bottom-5 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-500 text-zinc-950 px-3.5 py-2 text-xs font-semibold shadow-lg">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Offline mode — showing cached app</span>
    </div>
  );
};
