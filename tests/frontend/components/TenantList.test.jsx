import { vi } from 'vitest';
import React from 'react';
import axios from 'axios';
import { renderWithProviders, screen, fireEvent, waitFor, within } from '../test-utils';
import TenantList from '@/modules/tenants/TenantList';
import { animatedRowSx } from '@/Components/tableMotion';

const mockApi = vi.hoisted(() => ({
  get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn(),
}));
vi.mock('@/services/api', () => ({ default: mockApi }));

const { useAuthContextMock } = vi.hoisted(() => ({ useAuthContextMock: vi.fn() }));
vi.mock('@/context/AuthContext', () => ({ useAuthContext: () => useAuthContextMock() }));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
import { toast } from 'sonner';

const tenantRows = [
  {
    id: 7,
    reference_id: 'T-007',
    name: 'Acme Corp',
    email: 'ops@acme.test',
    domain: 'acme.test',
    status: 'Active',
    plan_name: 'Pro',
    subscription_ends_at: '2027-01-01T00:00:00Z',
    subscription_plan_name: 'Pro',
    subscription_duration_months: 12,
    has_active_subscription: true,
    usage: {
      users_count: 25,
      storage_kb: 2048,
      products_count: 12,
      orders_count: 0,
      warehouses_count: 3,
      categories_count: 4,
      db_size_kb: 0,
      collected_at: '2026-01-15T10:00:00Z',
      limits: { users: 10, storage: 100, products: 100, warehouses: 5, categories: 10 },
      utilization: { users: 250, storage: 2, products: 12, warehouses: 60, categories: 40 },
      max_utilization_pct: 250,
      over_limit: true,
    },
    created_at: '2025-01-15T10:00:00Z',
    is_deleted: false,
    trial_ends_at: null,
    trial_has_expired: false,
  },
  {
    id: 8,
    reference_id: 'T-008',
    name: 'Beta Ltd',
    email: 'ops@beta.test',
    domain: 'beta.test',
    status: 'Active',
    plan_name: 'Basic',
    subscription_ends_at: null,
    subscription_plan_name: null,
    subscription_duration_months: null,
    has_active_subscription: false,
    created_at: '2025-02-20T10:00:00Z',
    is_deleted: false,
    trial_ends_at: null,
    trial_has_expired: false,
  },
];

const deletedRow = {
  id: 9,
  reference_id: 'T-009',
  name: 'Deleted Tenant',
  email: 'gone@example.test',
  domain: 'gone.test',
  status: 'Suspended',
  plan_name: null,
  subscription_ends_at: null,
  subscription_plan_name: null,
  subscription_duration_months: null,
  has_active_subscription: false,
  created_at: '2024-12-01T10:00:00Z',
  is_deleted: true,
  trial_ends_at: null,
  trial_has_expired: false,
};

const listResponse = {
  data: {
    tenants: tenantRows,
    total: tenantRows.length,
    summary: {
      total_tenants: 2,
      active_tenants: 2,
      trial_tenants: 0,
      suspended_tenants: 0,
      deleted_tenants: 0,
      trial_ending_soon: 0,
      no_card_tenants: 1,
      over_limit_tenants: 1,
      new_last_30_days: 1,
    },
  },
};

describe('TenantList', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockApi.get.mockReset();
    mockApi.get.mockResolvedValue(listResponse);
    // Only 'view tenants' keeps the plans-list request from firing, so the
    // tenants endpoint is the single caller of api.get.
    useAuthContextMock.mockReturnValue({ permissions: ['view tenants'] });
  });

  test('selects rows by tenant id rather than by row index', async () => {
    const onSelectionChange = vi.fn();

    renderWithProviders(<TenantList onSelectionChange={onSelectionChange} />);

    const row = (await screen.findByText('Acme Corp')).closest('tr');
    fireEvent.click(within(row).getByRole('checkbox'));

    await waitFor(() => {
      expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['7']));
    });
  });

  test('renders the summary strip, usage cell, and applies the attention filter', async () => {
    renderWithProviders(<TenantList />);

    expect(await screen.findByText('Total tenants')).toBeInTheDocument();
    expect(await screen.findByText('Acme Corp', {}, { timeout: 12000 })).toBeInTheDocument();
    expect(screen.getByText('25 users · 2 MB')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /over plan limit: 1/i }));

    await waitFor(() => {
      expect(mockApi.get).toHaveBeenLastCalledWith(
        expect.stringContaining('attention=over_limit'),
        expect.anything(),
      );
    });
  }, 20000);

  test('manage action opens a detail drawer with fresh usage and grouped actions', async () => {
    useAuthContextMock.mockReturnValue({ permissions: ['view tenants', 'edit tenants', 'impersonate tenants'] });
    const onImpersonate = vi.fn();
    const onChangePlan = vi.fn();
    mockApi.get.mockImplementation((url) => {
      if (url === '/admin/api/tenants/7') {
        return Promise.resolve({ data: { tenant: { ...tenantRows[0], name: 'Acme Corp (fresh)' } } });
      }
      return Promise.resolve(listResponse);
    });

    renderWithProviders(
      <TenantList
        onImpersonate={onImpersonate}
        rowMenuActions={[
          { section: 'Plan & billing', label: 'Change Plan', icon: null, onClick: onChangePlan },
        ]}
      />,
    );

    const row = (await screen.findByText('Acme Corp')).closest('tr');
    fireEvent.click(within(row).getByRole('button', { name: 'More actions' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /manage tenant/i }));

    expect(await screen.findByTestId('tenant-detail-drawer')).toBeInTheDocument();
    expect(await screen.findByText('Acme Corp (fresh)')).toBeInTheDocument();
    expect(within(screen.getByTestId('tenant-detail-usage-users')).getByText(/25 \/ 10/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /enter god mode/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /change plan/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /change plan/i }));
    expect(onChangePlan).toHaveBeenCalledWith(expect.objectContaining({ id: 7 }));
  }, 20000);

  test('aborts the in-flight request when the list unmounts', async () => {
    let capturedConfig;
    mockApi.get.mockImplementation((url, config) => {
      capturedConfig = config;
      return new Promise(() => {});
    });

    const { unmount } = renderWithProviders(<TenantList />);

    await waitFor(() => expect(capturedConfig?.signal).toBeDefined());
    expect(capturedConfig.signal.aborted).toBe(false);

    unmount();

    expect(capturedConfig.signal.aborted).toBe(true);
  });

  test('a superseded request is aborted silently while the new one renders', async () => {
    mockApi.get
      .mockImplementationOnce((url, config) => new Promise((resolve, reject) => {
        config.signal.addEventListener('abort', () => reject(new axios.CanceledError('canceled')));
      }))
      .mockResolvedValueOnce({ data: { tenants: [deletedRow], total: 1 } });

    renderWithProviders(<TenantList />);

    await waitFor(() => expect(mockApi.get).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole('switch', { name: /show deleted/i }));

    expect(await screen.findByText('Deleted Tenant')).toBeInTheDocument();
    expect(mockApi.get.mock.calls[0][1].signal.aborted).toBe(true);
    expect(toast.error).not.toHaveBeenCalled();
    expect(screen.queryByText('Failed to fetch tenants')).not.toBeInTheDocument();
  });

  test('a genuine failure still surfaces the error and the retry action', async () => {
    mockApi.get.mockRejectedValueOnce(new Error('network down'));

    renderWithProviders(<TenantList />);

    expect(await screen.findByText('Failed to fetch tenants')).toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledWith('Failed to fetch tenants');
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });

  test('a deleted tenant exits to the left after the confirmed mutation', async () => {
    useAuthContextMock.mockReturnValue({ permissions: ['view tenants', 'delete tenants'] });
    const applyDelete = (tenant, apply) => apply(tenant);

    renderWithProviders(<TenantList onDelete={applyDelete} />);

    const row = (await screen.findByText('Acme Corp')).closest('tr');
    fireEvent.click(within(row).getByTestId('tenant-row-action-delete'));

    await waitFor(() => expect(row).toHaveAttribute('data-row-phase', 'deleting'));
    expect(document.head.textContent).toContain('tableRowDeleteLeft');
    expect(document.head.textContent).toContain('translateX(-12px)');
    expect(animatedRowSx('deleting')['@media (prefers-reduced-motion: reduce)'].animation)
      .toContain('tableRowFadeOut');
  });

  test('a restored tenant enters from the right and stays within the page size', async () => {
    useAuthContextMock.mockReturnValue({ permissions: ['view tenants', 'restore tenants'] });
    const pageRows = Array.from({ length: 5 }, (_, index) => ({
      ...deletedRow,
      id: 90 + index,
      name: `Deleted ${index}`,
    }));
    mockApi.get.mockResolvedValue({ data: { tenants: pageRows, total: pageRows.length } });
    const applyRestore = (tenant, apply) => apply(tenant);

    renderWithProviders(<TenantList onRestore={applyRestore} initialShowDeleted />);

    const row = (await screen.findByText('Deleted 4')).closest('tr');
    // Let the initial enter animation settle so the restore intent is not swallowed.
    await waitFor(() => expect(row).not.toHaveAttribute('data-row-phase'));
    fireEvent.click(within(row).getByTestId('tenant-row-action-restore'));

    await waitFor(() => expect(row).toHaveAttribute('data-row-phase', 'restoring'));
    expect(document.head.textContent).toContain('tableRowRestoreRight');
    expect(document.head.textContent).toContain('translateX(12px)');
    expect(screen.getByText('Deleted 4')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Deleted 0')).not.toBeInTheDocument(), { timeout: 2000 });
    expect(animatedRowSx('restoring')['@media (prefers-reduced-motion: reduce)'].animation)
      .toContain('tableRowFadeIn');
  });

  test('restore swaps the row quick actions to normal actions and clears selection', async () => {
    useAuthContextMock.mockReturnValue({ permissions: ['view tenants', 'restore tenants', 'edit tenants'] });
    const pageRows = Array.from({ length: 5 }, (_, index) => ({
      ...deletedRow,
      id: 90 + index,
      name: `Deleted ${index}`,
    }));
    mockApi.get.mockResolvedValue({ data: { tenants: pageRows, total: pageRows.length } });
    const onSelectionChange = vi.fn();
    const applyRestore = (tenant, apply) => apply(tenant);

    renderWithProviders(
      <TenantList onRestore={applyRestore} onSelectionChange={onSelectionChange} initialShowDeleted />
    );

    const row = (await screen.findByText('Deleted 4')).closest('tr');
    await waitFor(() => expect(row).not.toHaveAttribute('data-row-phase'));

    fireEvent.click(within(row).getByRole('checkbox'));
    await waitFor(() => expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['94'])));

    fireEvent.click(within(row).getByTestId('tenant-row-action-restore'));

    await waitFor(() => {
      const restoredRow = screen.getByText('Deleted 4').closest('tr');
      expect(within(restoredRow).queryByTestId('tenant-row-action-restore')).not.toBeInTheDocument();
      expect(within(restoredRow).getByTestId('tenant-row-action-edit')).toBeInTheDocument();
      expect(within(restoredRow).getByTestId('tenant-row-action-suspend')).toBeInTheDocument();
      expect(within(restoredRow).getByText('Active')).toBeInTheDocument();
    });

    // Selection is cleared, so the bulk toolbar no longer offers Restore.
    await waitFor(() => expect(onSelectionChange).toHaveBeenLastCalledWith(new Set()));
    expect(screen.queryByText('1 selected')).not.toBeInTheDocument();
  }, 20000);

  test('bulk toolbar follows the selected rows instead of the show-deleted toggle', async () => {
    useAuthContextMock.mockReturnValue({ permissions: ['view tenants', 'edit tenants', 'delete tenants'] });

    renderWithProviders(<TenantList initialShowDeleted />);

    const row = (await screen.findByText('Acme Corp')).closest('tr');
    fireEvent.click(within(row).getByRole('checkbox'));

    expect(await screen.findByText('Suspend')).toBeInTheDocument();
    expect(screen.getByText('Activate')).toBeInTheDocument();
    expect(screen.queryByText('Restore')).not.toBeInTheDocument();
  }, 20000);

  test('keeps rows visible while a background refresh is in flight', async () => {
    const { rerender } = renderWithProviders(<TenantList refreshTrigger={0} />);
    expect(await screen.findByText('Acme Corp')).toBeInTheDocument();

    let resolveRefresh;
    mockApi.get.mockImplementationOnce(() => new Promise((resolve) => {
      resolveRefresh = resolve;
    }));

    rerender(<TenantList refreshTrigger={1} />);

    await waitFor(() => expect(mockApi.get).toHaveBeenCalledTimes(2));
    expect(screen.getByText('Acme Corp')).toBeInTheDocument();
    expect(screen.getByText('Beta Ltd')).toBeInTheDocument();
    expect(document.querySelectorAll('.MuiSkeleton-root')).toHaveLength(0);
    expect(screen.queryByTestId('refresh-status')).not.toBeInTheDocument();
    expect(screen.queryByRole('progressbar', { name: /refreshing tenants/i })).not.toBeInTheDocument();

    resolveRefresh(listResponse);
    await waitFor(() => expect(screen.getByText('Acme Corp')).toBeInTheDocument());
  });
});
