import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { markAppHealthy, triggerChunkRecoveryReload } from './lib/recovery';
import { ThemeProvider } from './lib/theme';
import './index.css';

// Gracefully prevent transient network/SW/ResizeObserver noise from crashing the UI
if (typeof window !== 'undefined') {
  markAppHealthy();

  const isTransientNoise = (msg: string) =>
    /WebSocket|ResizeObserver|Script error|Failed to fetch|NetworkError|Load failed|unavailable|client is offline|AbortError/i.test(
      msg
    );

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason instanceof Error ? event.reason.message : String(event.reason ?? '');
    if (isTransientNoise(reason)) {
      event.preventDefault();
    }
  });

  window.addEventListener('error', (event) => {
    const message = event.message || '';
    if (isTransientNoise(message)) {
      event.preventDefault();
    }
  });

  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    triggerChunkRecoveryReload();
  });
}

if (import.meta.env.PROD) {
  try {
    registerSW({
      immediate: true,
      onRegisteredSW(_swUrl, registration) {
        if (!registration) return;
        let lastSwCheck = Date.now();
        const checkForUpdate = () => {
          if (document.visibilityState !== 'visible') return;
          const now = Date.now();
          if (now - lastSwCheck < 5 * 60_000) return;
          lastSwCheck = now;
          void registration.update().catch(() => {});
        };
        document.addEventListener('visibilitychange', checkForUpdate);
        window.addEventListener('online', checkForUpdate);
      },
      onRegisterError: () => {
        // Ignore SW registration failures in restricted webviews
      },
    });
  } catch {
    // Non-fatal
  }
} else if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  navigator.serviceWorker
    .getRegistrations()
    .then((regs) => Promise.allSettled(regs.map((r) => r.unregister())))
    .catch(() => {});
}

createRoot(document.getElementById('root')!).render(
  <ThemeProvider>
    <App />
  </ThemeProvider>
);
