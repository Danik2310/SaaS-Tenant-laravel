import { useCallback, useEffect, useRef } from 'react';

const DEFAULT_THROTTLE_MS = 2000;
const DEFAULT_FALLBACK_MS = 30000;

const isHidden = () => typeof document !== 'undefined' && document.visibilityState === 'hidden';

/**
 * Refreshes the dashboard when the server reports a change, at most once per
 * throttle window.
 *
 * Reverb events are treated as invalidation hints, not as data. The first event
 * in a window refreshes immediately; further events inside the window coalesce
 * into one trailing refresh. The fallback interval keeps the dashboard current
 * when Echo is unavailable (set `fallbackMs` to `null` to disable polling), and
 * visibility changes pause work while the tab is in the background.
 *
 * `privateChannel` subscribes through `Echo.private()` for tenant-scoped
 * channels; the default public channel keeps the admin dashboard unchanged.
 */
export default function useDashboardLiveRefresh(onRefresh, {
    enabled = true,
    channel = 'admin-dashboard',
    privateChannel = false,
    throttleMs = DEFAULT_THROTTLE_MS,
    fallbackMs = DEFAULT_FALLBACK_MS,
} = {}) {
    const refreshRef = useRef(onRefresh);
    refreshRef.current = onRefresh;

    const trailingTimerRef = useRef(null);
    const lastRunAtRef = useRef(0);
    const inFlightRef = useRef(false);
    const pendingRef = useRef(false);
    const hiddenPendingRef = useRef(false);
    const mountedRef = useRef(true);
    const scheduleRef = useRef(() => {});
    const runRef = useRef(() => {});

    const clearTimer = useCallback(() => {
        if (trailingTimerRef.current !== null) {
            window.clearTimeout(trailingTimerRef.current);
            trailingTimerRef.current = null;
        }
    }, []);

    const scheduleTrailing = useCallback((delay) => {
        if (!mountedRef.current) return;
        // The earliest scheduled trailing refresh wins; later signals are
        // already represented by it.
        if (trailingTimerRef.current !== null) return;

        trailingTimerRef.current = window.setTimeout(() => {
            trailingTimerRef.current = null;
            void runRef.current?.();
        }, delay);
    }, []);

    const runRefresh = useCallback(async () => {
        if (!mountedRef.current) return;

        if (isHidden()) {
            hiddenPendingRef.current = true;
            return;
        }

        if (inFlightRef.current) {
            pendingRef.current = true;
            return;
        }

        clearTimer();
        pendingRef.current = false;
        inFlightRef.current = true;
        lastRunAtRef.current = Date.now();

        try {
            await refreshRef.current?.();
        } catch {
            // The owning view reports request failures; the live loop must keep running.
        } finally {
            inFlightRef.current = false;

            if (mountedRef.current && pendingRef.current) {
                pendingRef.current = false;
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

        // Completion of the in-flight request schedules the trailing refresh.
        if (inFlightRef.current) {
            pendingRef.current = true;
            return;
        }

        const elapsed = Date.now() - lastRunAtRef.current;
        const remaining = throttleMs - elapsed;

        if (remaining <= 0) {
            void runRef.current?.();
            return;
        }

        scheduleTrailing(remaining);
    }, [scheduleTrailing, throttleMs]);
    scheduleRef.current = scheduleRefresh;

    useEffect(() => {
        if (!enabled) return undefined;

        const echo = window.Echo;
        const subscribe = privateChannel ? echo?.private : echo?.channel;

        if (typeof subscribe !== 'function') return undefined;

        const subscription = subscribe
            .call(echo, channel)
            .listen('.dashboard.updated', () => scheduleRef.current?.());

        return () => {
            subscription?.stop?.();
            window.Echo?.leave?.(channel);
        };
    }, [channel, enabled, privateChannel]);

    useEffect(() => {
        if (!enabled) return undefined;

        const handleVisibility = () => {
            if (isHidden()) return;

            if (hiddenPendingRef.current || pendingRef.current) {
                hiddenPendingRef.current = false;
                pendingRef.current = false;
                // A foreground refresh is allowed to reset the throttle window.
                lastRunAtRef.current = 0;
                void runRef.current?.();
            }
        };

        document.addEventListener('visibilitychange', handleVisibility);

        const interval = fallbackMs === null
            ? null
            : window.setInterval(() => {
                if (!isHidden()) {
                    void runRef.current?.();
                }
            }, fallbackMs);

        return () => {
            document.removeEventListener('visibilitychange', handleVisibility);
            if (interval !== null) {
                window.clearInterval(interval);
            }
            clearTimer();
            pendingRef.current = false;
            hiddenPendingRef.current = false;
        };
    }, [clearTimer, enabled, fallbackMs]);

    useEffect(() => {
        mountedRef.current = true;

        return () => {
            mountedRef.current = false;
            clearTimer();
        };
    }, [clearTimer]);
}
