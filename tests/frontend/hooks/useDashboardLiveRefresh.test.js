import { vi } from 'vitest';
import { act, renderHookWithProviders } from '../test-utils';
import useDashboardLiveRefresh from '@/hooks/useDashboardLiveRefresh';

describe('useDashboardLiveRefresh', () => {
  let rendered;
  let listeners;
  let leave;

  beforeEach(() => {
    vi.useFakeTimers();
    listeners = [];
    leave = vi.fn();
    delete window.Echo;
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    });
  });

  afterEach(() => {
    rendered?.unmount();
    rendered = undefined;
    vi.clearAllTimers();
    vi.useRealTimers();
    delete window.Echo;
  });

  function installEcho() {
    const subscribe = () => ({
      listen: (event, callback) => {
        listeners.push({ event, callback });
        return { stop: vi.fn() };
      },
    });

    window.Echo = {
      channel: vi.fn(subscribe),
      private: vi.fn(subscribe),
      leave,
    };
  }

  test('subscribes to the admin channel and refreshes immediately on the first event', () => {
    installEcho();
    const refresh = vi.fn();

    rendered = renderHookWithProviders(() => useDashboardLiveRefresh(refresh, {
      throttleMs: 2000,
      fallbackMs: 30000,
    }));

    expect(window.Echo.channel).toHaveBeenCalledWith('admin-dashboard');
    expect(listeners).toHaveLength(1);
    expect(listeners[0].event).toBe('.dashboard.updated');

    act(() => {
      listeners[0].callback();
    });

    expect(refresh).toHaveBeenCalledTimes(1);
  });

  test('subscribes to a private tenant channel when requested', () => {
    installEcho();
    const refresh = vi.fn();

    rendered = renderHookWithProviders(() => useDashboardLiveRefresh(refresh, {
      channel: 'tenant-dashboard.acme',
      privateChannel: true,
      fallbackMs: null,
    }));

    expect(window.Echo.private).toHaveBeenCalledWith('tenant-dashboard.acme');
    expect(window.Echo.channel).not.toHaveBeenCalled();
    expect(listeners).toHaveLength(1);
  });

  test('does not poll when fallbackMs is null', async () => {
    const refresh = vi.fn();

    rendered = renderHookWithProviders(() => useDashboardLiveRefresh(refresh, {
      fallbackMs: null,
    }));

    await act(async () => {
      vi.advanceTimersByTime(120000);
      await Promise.resolve();
    });

    expect(refresh).not.toHaveBeenCalled();
  });

  test('throttles a burst into one trailing refresh per window', async () => {
    installEcho();
    const refresh = vi.fn();

    rendered = renderHookWithProviders(() => useDashboardLiveRefresh(refresh, {
      throttleMs: 2000,
      fallbackMs: 30000,
    }));

    act(() => {
      listeners[0].callback();
    });
    expect(refresh).toHaveBeenCalledTimes(1);

    act(() => {
      listeners[0].callback();
      listeners[0].callback();
    });

    await act(async () => {
      vi.advanceTimersByTime(1999);
      await Promise.resolve();
    });
    expect(refresh).toHaveBeenCalledTimes(1);

    await act(async () => {
      vi.advanceTimersByTime(1);
      await Promise.resolve();
    });
    expect(refresh).toHaveBeenCalledTimes(2);

    await act(async () => {
      vi.advanceTimersByTime(2000);
      await Promise.resolve();
    });
    act(() => {
      listeners[0].callback();
    });
    expect(refresh).toHaveBeenCalledTimes(3);
  });

  test('polls every fallback interval even without a Reverb connection', async () => {
    const refresh = vi.fn();

    rendered = renderHookWithProviders(() => useDashboardLiveRefresh(refresh, {
      fallbackMs: 30000,
    }));

    await act(async () => {
      vi.advanceTimersByTime(30000);
      await Promise.resolve();
    });

    expect(refresh).toHaveBeenCalledTimes(1);
  });

  test('waits for the tab to become visible again before refreshing', async () => {
    installEcho();
    const refresh = vi.fn();

    rendered = renderHookWithProviders(() => useDashboardLiveRefresh(refresh, {
      throttleMs: 2000,
      fallbackMs: 30000,
    }));

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'hidden',
    });

    act(() => {
      listeners[0].callback();
    });

    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(refresh).not.toHaveBeenCalled();

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    });

    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await Promise.resolve();
    });

    expect(refresh).toHaveBeenCalledTimes(1);
  });

  test('queues one trailing refresh when events arrive during an in-flight request', async () => {
    installEcho();
    let resolveFirst;
    const refresh = vi.fn()
      .mockImplementationOnce(() => new Promise((resolve) => {
        resolveFirst = resolve;
      }))
      .mockResolvedValue(undefined);

    rendered = renderHookWithProviders(() => useDashboardLiveRefresh(refresh, {
      throttleMs: 2000,
      fallbackMs: 30000,
    }));

    act(() => {
      listeners[0].callback();
    });

    await act(async () => {
      await Promise.resolve();
    });
    expect(refresh).toHaveBeenCalledTimes(1);

    act(() => {
      listeners[0].callback();
      listeners[0].callback();
    });
    expect(refresh).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveFirst();
      await Promise.resolve();
    });

    await act(async () => {
      vi.advanceTimersByTime(2000);
      await Promise.resolve();
    });

    expect(refresh).toHaveBeenCalledTimes(2);
  });
});
