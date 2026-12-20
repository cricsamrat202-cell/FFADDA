import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X, Share } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  appName?: string;
  label?: string;
  fullWidth?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  appName = 'FF ADDA',
  label,
  fullWidth = false,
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

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          compact
            ? 'h-9 px-3 rounded-xl bg-zinc-900 border border-zinc-700 hover:border-orange-500/60 text-xs font-semibold text-zinc-100 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors'
            : `h-10 px-4 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-bold text-xs inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors ${fullWidth ? 'w-full' : ''}`
        }
        title={`Install ${appName} App`}
      >
        {isInstallable ? (
          <Download className={`w-3.5 h-3.5 shrink-0 ${compact ? 'text-orange-400' : 'text-zinc-950'}`} />
        ) : (
          <Smartphone className={`w-3.5 h-3.5 shrink-0 ${compact ? 'text-orange-400' : 'text-zinc-950'}`} />
        )}
        <span className={compact ? 'hidden sm:inline' : ''}>{buttonText}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-sm w-full bg-[#111115] border border-zinc-700 rounded-2xl p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt={appName}
                  className="w-11 h-11 rounded-xl border border-zinc-700"
                />
                <div>
                  <h3 className="text-lg font-display font-bold text-zinc-100">Install {appName}</h3>
                  <p className="text-[11px] text-zinc-400">Launch full-screen like a mobile app</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="space-y-2.5 text-xs text-zinc-300 bg-[#09090B] border border-zinc-800 rounded-xl p-3.5 leading-relaxed">
                <p className="font-semibold text-[#A3FF12]">On iPhone / iPad (Safari):</p>
                <p className="flex items-center gap-2">
                  <span>1. Tap the</span>
                  <Share className="w-3.5 h-3.5 text-orange-400 inline" />
                  <strong>Share</strong>
                  <span>button in Safari.</span>
                </p>
                <p>2. Scroll down and tap <strong>Add to Home Screen</strong>.</p>
                <p>3. Tap <strong>Add</strong> to install the {appName} icon.</p>
              </div>
            ) : (
              <div className="space-y-2.5 text-xs text-zinc-300 bg-[#09090B] border border-zinc-800 rounded-xl p-3.5 leading-relaxed">
                <p className="font-semibold text-[#A3FF12]">On Android / Chrome:</p>
                <p>1. Open this exact link directly in <strong>Google Chrome</strong>.</p>
                <p>2. Tap the <strong>⋮ (3 dots)</strong> menu at the top right.</p>
                <p>3. Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full h-10 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-bold text-xs cursor-pointer"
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
