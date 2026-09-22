import { useEffect } from 'react';

/**
 * Keeps the screen on while a scannable code is showing. A customer holding a
 * phone up in a queue should not have it dim and lock just before their turn.
 *
 * The browser drops the lock whenever the tab is hidden, so it is re-requested
 * on return. Where the Wake Lock API is missing (older Safari) this does
 * nothing — the page still works, the screen just follows its normal timeout.
 */
export function useWakeLock(active = true) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;

    let sentinel: WakeLockSentinel | null = null;
    let cancelled = false;

    const acquire = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const lock = await navigator.wakeLock.request('screen');
        if (cancelled) void lock.release();
        else sentinel = lock;
      } catch {
        /* denied (battery saver, iframe policy) — not worth telling anyone */
      }
    };

    const onVisible = () => {
      if (document.visibilityState === 'visible') void acquire();
    };

    void acquire();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
      void sentinel?.release();
    };
  }, [active]);
}
