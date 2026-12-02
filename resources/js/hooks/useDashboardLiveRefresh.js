import { useCallback, useEffect, useRef } from 'react';

const DEFAULT_DEBOUNCE_MS = 2000;
const DEFAULT_MAX_WAIT_MS = 5000;
const DEFAULT_FALLBACK_MS = 30000;

const isHidden = () => typeof document !== 'undefined' && document.visibilityState === 'hidden';

/**
 * Coalesces dashboard refresh signals and keeps a slow fallback poll running.
 *
 * Reverb events are treated as invalidation hints, not as data. A burst of
 * events becomes one refetch after `debounceMs`, capped at `maxWaitMs` so a
 * continuous signup stream cannot starve the view. The fallback interval keeps
 * the dashboard current when Echo is unavailable, and visibility changes pause
 * work while the tab is in the background.
 */
export default function useDashboardLiveRefresh(onRefresh, {
    enabled = true,
    channel = 'admin-dashboard',
    debounceMs = DEFAULT_DEBOUNCE_MS,
    maxWaitMs = DEFAULT_MAX_WAIT_MS,
    fallbackMs = DEFAULT_FALLBACK_MS,
} = {}) {
    const refreshRef = useRef(onRefresh);
    refreshRef.current = onRefresh;

    const timerRef = useRef(null);
    const firstPendingAtRef = useRef(null);
    const inFlightRef = useRef(false);
    const dirtyRef = useRef(false);
    const hiddenPendingRef = useRef(false);
    const mountedRef = useRef(true);
    const scheduleRef = useRef(() => {});
    const runRef = useRef(() => {});

    const clearTimer = useCallback(() => {
        if (timerRef.current !== null) {
            window.clearTimeout(timerRef.current);
            timerRef.current = null;
        }
    }, []);

    const runRefresh = useCallback(async () => {
        if (!mountedRef.current) return;

        if (isHidden()) {
            hiddenPendingRef.current = true;
            return;
        }

        if (inFlightRef.current) {
            dirtyRef.current = true;
            return;
        }

        clearTimer();
        firstPendingAtRef.current = null;
        inFlightRef.current = true;
        dirtyRef.current = false;

        try {
            await refreshRef.current?.();
        } catch {
            // The owning view reports request failures; the live loop must keep running.
        } finally {
            inFlightRef.current = false;

            if (mountedRef.current && dirtyRef.current) {
                dirtyRef.current = false;
                scheduleRef.current?.();
            }
        }
    }, [clearTimer]);
    runRef.current = runRefresh;

    const scheduleRefresh = useCallback(() => {
        if (!mountedRef.current) return;

        if (isHidden()) {
            hiddenPendingRef.current = true;
            return;
        }

        const now = Date.now();
        if (firstPendingAtRef.current === null) {
            firstPendingAtRef.current = now;
        }

        clearTimer();

        const elapsed = now - firstPendingAtRef.current;
        const delay = Math.max(0, Math.min(debounceMs, maxWaitMs - elapsed));

        timerRef.current = window.setTimeout(() => {
            timerRef.current = null;
            void runRef.current?.();
        }, delay);
    }, [clearTimer, debounceMs, maxWaitMs]);
    scheduleRef.current = scheduleRefresh;

    useEffect(() => {
        if (!enabled || !window.Echo?.channel) return undefined;

        const subscription = window.Echo
            .channel(channel)
            .listen('.dashboard.updated', () => scheduleRef.current?.());

        return () => {
            subscription?.stop?.();
            window.Echo?.leave?.(channel);
        };
    }, [channel, enabled]);

    useEffect(() => {
        if (!enabled) return undefined;

        const handleVisibility = () => {
            if (isHidden()) return;

            if (hiddenPendingRef.current || dirtyRef.current) {
                hiddenPendingRef.current = false;
                dirtyRef.current = false;
                void runRef.current?.();
            }
        };

        document.addEventListener('visibilitychange', handleVisibility);

        const interval = window.setInterval(() => {
            if (!isHidden()) {
                void runRef.current?.();
            }
        }, fallbackMs);

        return () => {
            document.removeEventListener('visibilitychange', handleVisibility);
            window.clearInterval(interval);
            clearTimer();
            firstPendingAtRef.current = null;
            dirtyRef.current = false;
            hiddenPendingRef.current = false;
        };
    }, [clearTimer, enabled, fallbackMs]);

    useEffect(() => () => {
        mountedRef.current = false;
        clearTimer();
    }, [clearTimer]);
}
