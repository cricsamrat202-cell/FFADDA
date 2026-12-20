const RELOAD_TS_KEY = 'ff_adda_last_auto_reload_ts';
const CACHE_BUST_PARAM = '_r';
const AUTO_RELOAD_COOLDOWN_MS = 15_000;

export function isChunkLoadError(msg: string): boolean {
  return /ChunkLoadError|Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk/i.test(
    msg
  );
}

/**
 * Clean up any temporary cache-busting query param and old reload markers
 * after the app boots cleanly.
 */
export function markAppHealthy(): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.removeItem('ff_adda_chunk_reloaded');
    sessionStorage.removeItem('ff_adda_preload_reloaded');
  } catch {
    // ignore storage errors
  }

  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has(CACHE_BUST_PARAM)) {
      url.searchParams.delete(CACHE_BUST_PARAM);
      const clean = `${url.pathname}${url.search}${url.hash}`;
      window.history.replaceState(window.history.state, '', clean);
    }
  } catch {
    // ignore URL errors
  }
}

/**
 * Unregister stale Service Workers and clear app Cache Storage entries
 * before doing a fresh navigation so long-idle tabs never get trapped
 * on outdated HTML/JS chunks.
 */
export async function clearStaleAppCaches(): Promise<void> {
  if (typeof window === 'undefined') return;

  try {
    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.allSettled(registrations.map((reg) => reg.unregister()));
    }
  } catch {
    // Best effort in restricted webviews
  }

  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.allSettled(
        keys
          .filter((key) => !/fonts/i.test(key))
          .map((key) => caches.delete(key))
      );
    }
  } catch {
    // Best effort
  }
}

/**
 * Force a fresh page load bypassing stale Service Worker / HTML caches.
 * Safe for user-triggered Reload / Update buttons.
 */
export async function hardReloadApp(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.removeItem('ff_adda_chunk_reloaded');
    sessionStorage.removeItem('ff_adda_preload_reloaded');
    sessionStorage.setItem(RELOAD_TS_KEY, String(Date.now()));
  } catch {
    // ignore storage errors
  }

  await clearStaleAppCaches();

  try {
    const url = new URL(window.location.href);
    url.searchParams.set(CACHE_BUST_PARAM, String(Date.now()));
    window.location.replace(url.toString());
  } catch {
    window.location.reload();
  }
}

/**
 * Trigger an automatic hard reload on chunk/preload mismatch,
 * rate-limited by a short cooldown window (15s) instead of a permanent
 * per-session lock so tabs left open for 6-7+ hours can still recover.
 */
export function triggerChunkRecoveryReload(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const lastTs = Number(sessionStorage.getItem(RELOAD_TS_KEY) || '0');
    if (Number.isFinite(lastTs) && Date.now() - lastTs < AUTO_RELOAD_COOLDOWN_MS) {
      return false;
    }
    sessionStorage.setItem(RELOAD_TS_KEY, String(Date.now()));
  } catch {
    // Proceed even if storage is unavailable
  }

  void hardReloadApp();
  return true;
}
