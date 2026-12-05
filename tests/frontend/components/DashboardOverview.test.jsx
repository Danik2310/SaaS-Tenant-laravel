import { vi } from 'vitest';
import React from 'react';
import { renderWithProviders, screen, userEvent, waitFor } from '../test-utils';
import DashboardOverview from '@/modules/shared/DashboardOverview';

const mockApi = vi.hoisted(() => ({
  get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn(),
}));
const { useAuthContextMock } = vi.hoisted(() => ({ useAuthContextMock: vi.fn() }));
const { lineProps, animateCalls, legendOffsets } = vi.hoisted(() => ({
  lineProps: { current: null },
  animateCalls: [],
  legendOffsets: new Map(),
}));

vi.mock('@/services/api', () => ({ default: mockApi }));
vi.mock('@/context/AuthContext', () => ({ useAuthContext: () => useAuthContextMock() }));
vi.mock('react-chartjs-2', () => ({
  Line: (props) => {
    lineProps.current = props;
    return null;
  },
  Doughnut: () => null,
}));

const statsResponse = {
  data: {
    stats: {
      total_tenants: 12,
      active_tenants: 8,
      suspended_tenants: 3,
      deleted_tenants: 1,
      total_staff: 4,
      active_staff: 3,
      total_plans: 2,
    },
    recent_tenants: [],
    tenants_by_month: [],
    status_distribution: [],
  },
};

const monthlyStatsResponse = {
  data: {
    ...statsResponse.data,
    tenants_by_month: [
      { month: '2026-01', count: 1 },
      { month: '2026-02', count: 2 },
      { month: '2026-03', count: 3 },
      { month: '2026-04', count: 4 },
    ],
  },
};

const legendDistribution = [
  { name: 'Active', value: 8 },
  { name: 'Trial', value: 2 },
  { name: 'Suspended', value: 1 },
  { name: 'Deleted', value: 1 },
];

const seedLegendOffsets = (offsets) => {
  legendOffsets.clear();
  Object.entries(offsets).forEach(([name, left]) => {
    legendOffsets.set(`tenant-status-legend-${name.toLowerCase()}`, left);
  });
};

describe('DashboardOverview', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    lineProps.current = null;
    animateCalls.length = 0;
    legendOffsets.clear();
    Object.defineProperty(Element.prototype, 'animate', {
      configurable: true,
      writable: true,
      value: function animate(keyframes, options) {
        animateCalls.push({ element: this, keyframes, options });
        return { cancel: vi.fn() };
      },
    });
    Object.defineProperty(HTMLElement.prototype, 'offsetLeft', {
      configurable: true,
      get() {
        const key = this.getAttribute('data-testid');
        return key && legendOffsets.has(key) ? legendOffsets.get(key) : 0;
      },
    });
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  test('fetches dashboard stats when user has view tenants permission', async () => {
    useAuthContextMock.mockReturnValue({ permissions: ['view tenants'] });
    mockApi.get.mockResolvedValue(statsResponse);

    renderWithProviders(<DashboardOverview />);

    expect(await screen.findByText('12')).toBeInTheDocument();
    expect(screen.getByText('Total Tenants')).toBeInTheDocument();
    expect(mockApi.get).toHaveBeenCalledWith('/admin/api/dashboard-stats');
  });

  test('refetches stats when the live refresh token changes', async () => {
    useAuthContextMock.mockReturnValue({ permissions: ['view tenants'] });
    mockApi.get.mockResolvedValue(statsResponse);

    const { rerender } = renderWithProviders(<DashboardOverview refreshToken={0} />);

    await waitFor(() => expect(mockApi.get).toHaveBeenCalledTimes(1));

    rerender(<DashboardOverview refreshToken={1} />);

    await waitFor(() => expect(mockApi.get).toHaveBeenCalledTimes(2));
  });

  test('silently refetches stats and updates values without a visible indicator', async () => {
    useAuthContextMock.mockReturnValue({ permissions: ['view tenants'] });
    mockApi.get.mockResolvedValue(statsResponse);

    const { rerender } = renderWithProviders(<DashboardOverview refreshToken={0} />);

    expect(await screen.findByText('12')).toBeInTheDocument();

    let resolveRefresh;
    mockApi.get.mockImplementationOnce(() => new Promise((resolve) => {
      resolveRefresh = resolve;
    }));

    rerender(<DashboardOverview refreshToken={1} />);

    await waitFor(() => expect(mockApi.get).toHaveBeenCalledTimes(2));
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.queryByTestId('refresh-status')).not.toBeInTheDocument();
    expect(screen.queryByRole('progressbar', { name: /refreshing dashboard/i })).not.toBeInTheDocument();

    resolveRefresh({
      data: {
        ...statsResponse.data,
        stats: {
          ...statsResponse.data.stats,
          total_tenants: 13,
        },
      },
    });

    expect(await screen.findByText('13')).toBeInTheDocument();
  });

  test('shows fallback alert and skips stats fetch without view tenants permission', async () => {
    useAuthContextMock.mockReturnValue({ permissions: ['manage profile'] });

    renderWithProviders(<DashboardOverview />);

    expect(screen.getByText('Dashboard Overview')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'You need the view tenants permission to view dashboard statistics.'
    );
    expect(mockApi.get).not.toHaveBeenCalled();
  });

  test('renders Trial status in the status distribution and recent tenants', async () => {
    useAuthContextMock.mockReturnValue({ permissions: ['view tenants'] });
    mockApi.get.mockResolvedValue({
      data: {
        ...statsResponse.data,
        status_distribution: [
          { name: 'Active', value: 8 },
          { name: 'Trial', value: 2 },
          { name: 'Suspended', value: 1 },
          { name: 'Deleted', value: 1 },
        ],
        recent_tenants: [
          {
            name: 'Acme Corp',
            domain: 'acme.test',
            status: 'Trial',
            trial_ends_at: '2026-09-01T00:00:00Z',
            created_at: '2026-08-01',
          },
        ],
      },
    });

    renderWithProviders(<DashboardOverview />);

    expect(await screen.findByText(/Trial \(2\)/)).toBeInTheDocument();
    expect(screen.getByText('Acme Corp')).toBeInTheDocument();
    expect(screen.getByText('Trial')).toBeInTheDocument();
  });

  test('animates recent tenant status only when the status actually changes', async () => {
    useAuthContextMock.mockReturnValue({ permissions: ['view tenants'] });
    const responseFor = (status, totalTenants) => ({
      data: {
        ...statsResponse.data,
        stats: { ...statsResponse.data.stats, total_tenants: totalTenants },
        recent_tenants: [
          {
            name: 'Acme Corp',
            domain: 'acme.test',
            status,
            trial_ends_at: status === 'Trial' ? '2026-09-01T00:00:00Z' : null,
            created_at: '2026-08-01',
          },
        ],
      },
    });

    mockApi.get
      .mockResolvedValueOnce(responseFor('Trial', 12))
      .mockResolvedValueOnce(responseFor('Trial', 13))
      .mockResolvedValueOnce(responseFor('Active', 14));

    const { rerender } = renderWithProviders(<DashboardOverview refreshToken={0} />);

    const initialLabel = await screen.findByText('Trial');

    rerender(<DashboardOverview refreshToken={1} />);
    expect(await screen.findByText('13')).toBeInTheDocument();
    expect(screen.getByText('Trial')).toBe(initialLabel);

    rerender(<DashboardOverview refreshToken={2} />);
    const changedLabel = await screen.findByText('Active');
    expect(changedLabel).not.toBe(initialLabel);
    expect(screen.getByText('Acme Corp')).toBeInTheDocument();
  });

  test('filters tenant growth by time range without refetching stats', async () => {
    useAuthContextMock.mockReturnValue({ permissions: ['view tenants'] });
    mockApi.get.mockResolvedValue(monthlyStatsResponse);
    const user = userEvent.setup();

    renderWithProviders(<DashboardOverview />);

    expect(await screen.findByText('12')).toBeInTheDocument();
    expect(lineProps.current.data.labels).toEqual(['Jan 26', 'Feb 26', 'Mar 26', 'Apr 26']);
    expect(mockApi.get).toHaveBeenCalledTimes(1);

    const filter = screen.getByRole('combobox', { name: 'Filter tenant growth by time period' });
    await user.click(filter);
    await user.click(await screen.findByRole('option', { name: 'Last 1 month' }));

    expect(lineProps.current.data.labels).toEqual(['Apr 26']);
    expect(lineProps.current.data.datasets[0].data).toEqual([4]);
    expect(mockApi.get).toHaveBeenCalledTimes(1);
  });

  test('slides remaining legend entries left when a status is deleted', async () => {
    useAuthContextMock.mockReturnValue({ permissions: ['view tenants'] });
    mockApi.get
      .mockResolvedValueOnce({ data: { ...statsResponse.data, status_distribution: legendDistribution } })
      .mockResolvedValueOnce({
        data: {
          ...statsResponse.data,
          status_distribution: legendDistribution.filter((item) => item.name !== 'Trial'),
        },
      });
    seedLegendOffsets({ active: 0, trial: 80, suspended: 160, deleted: 240 });
    const user = userEvent.setup();

    renderWithProviders(<DashboardOverview />);

    expect(await screen.findByText(/Trial \(2\)/)).toBeInTheDocument();
    expect(animateCalls).toHaveLength(0);

    seedLegendOffsets({ active: 0, suspended: 80, deleted: 160 });
    await user.click(screen.getByRole('switch', { name: 'Show deleted' }));
    await waitFor(() => expect(screen.queryByText(/Trial \(2\)/)).not.toBeInTheDocument());

    const suspendedAnimation = animateCalls.find(
      ({ element }) => element.getAttribute('data-testid') === 'tenant-status-legend-suspended'
    );
    expect(suspendedAnimation).toBeDefined();
    expect(suspendedAnimation.keyframes).toEqual([
      { transform: 'translateX(80px)' },
      { transform: 'translateX(0px)' },
    ]);
    expect(suspendedAnimation.options.duration).toBe(180);
  });

  test('uses opacity-only legend reflow when reduced motion is requested', async () => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query) => ({
        matches: query.includes('reduce'),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
    useAuthContextMock.mockReturnValue({ permissions: ['view tenants'] });
    mockApi.get
      .mockResolvedValueOnce({ data: { ...statsResponse.data, status_distribution: legendDistribution } })
      .mockResolvedValueOnce({
        data: {
          ...statsResponse.data,
          status_distribution: legendDistribution.filter((item) => item.name !== 'Trial'),
        },
      });
    seedLegendOffsets({ active: 0, trial: 80, suspended: 160, deleted: 240 });
    const user = userEvent.setup();

    renderWithProviders(<DashboardOverview />);

    expect(await screen.findByText(/Trial \(2\)/)).toBeInTheDocument();
    expect(animateCalls).toHaveLength(0);

    seedLegendOffsets({ active: 0, suspended: 80, deleted: 160 });
    await user.click(screen.getByRole('switch', { name: 'Show deleted' }));
    await waitFor(() => expect(screen.queryByText(/Trial \(2\)/)).not.toBeInTheDocument());

    const suspendedAnimation = animateCalls.find(
      ({ element }) => element.getAttribute('data-testid') === 'tenant-status-legend-suspended'
    );
    expect(suspendedAnimation.keyframes).toEqual([{ opacity: 0.85 }, { opacity: 1 }]);
    expect(suspendedAnimation.options.duration).toBe(140);
    expect(suspendedAnimation.options.easing).toBe('linear');
  });
});
