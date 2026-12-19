import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

// Gracefully prevent transient network/SW/ResizeObserver noise from crashing the UI
if (typeof window !== 'undefined') {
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
}

try {
  registerSW({
    immediate: true,
    onRegisterError: () => {
      // Ignore SW registration failures in restricted webviews
    },
  });
} catch {
  // Non-fatal
}

createRoot(document.getElementById('root')!).render(<App />);
