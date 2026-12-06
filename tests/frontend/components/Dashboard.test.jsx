import { vi } from 'vitest';
import React from 'react';
import { renderWithProviders, screen, fireEvent, waitFor } from '../test-utils';
import Dashboard from '@/modules/shared/Dashboard';

const mockApi = vi.hoisted(() => ({
  get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn(),
}));
vi.mock('@/services/api', () => ({ default: mockApi }));

const { deleteTenantMock } = vi.hoisted(() => ({ deleteTenantMock: vi.fn() }));
vi.mock('@/repositories/TenantRepository', () => ({ deleteTenant: deleteTenantMock }));

const { useAuthContextMock } = vi.hoisted(() => ({ useAuthContextMock: vi.fn() }));
vi.mock('@/context/AuthContext', () => ({ useAuthContext: () => useAuthContextMock() }));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const { tenantListProps } = vi.hoisted(() => ({ tenantListProps: { current: null } }));
const { applyCallbacks } = vi.hoisted(() => ({ applyCallbacks: { current: {} } }));
vi.mock('@/modules/tenants/TenantList', () => ({
  default: (props) => {
    tenantListProps.current = props;
    const row = { id: 11, name: 'Acme Corp' };
    return (
      <div data-testid="tenant-list">
        <button data-testid="delete-trigger" onClick={() => props.onDelete(row, applyCallbacks.current.delete)}>
          Trigger delete
        </button>
        <button data-testid="restore-trigger" onClick={() => props.onRestore(row, applyCallbacks.current.restore)}>
          Trigger restore
        </button>
      </div>
    );
  },
}));

vi.mock('@/Components/Navbar', () => ({
  default: ({ setView }) => <button onClick={() => setView('tenants')}>Tenants</button>,
}));

vi.mock('@/modules/shared/DashboardOverview', () => ({
  default: () => <div data-testid="dashboard-overview" />,
}));

// Stub the lazy modals so their chunks never enter the test's Suspense flow.
vi.mock('@/modules/shared/modals/DatabaseModal', () => ({ default: () => null }));
vi.mock('@/modules/shared/modals/MigrationModal', () => ({ default: () => null }));
vi.mock('@/modules/shared/modals/DomainModal', () => ({ default: () => null }));
vi.mock('@/modules/billing/modals/ChangePlanModal', () => ({ default: () => null }));
vi.mock('@/modules/billing/modals/ActivateTrialModal', () => ({ default: () => null }));

vi.mock('@/Components/ConfirmDialog', () => ({
  default: ({
    open,
    title,
    message,
    confirmLabel,
    onConfirm,
    onCancel,
    confirmationValue,
    onConfirmationChange,
  }) => {
    if (!open) return null;
    return (
      <div>
        <h2>{title}</h2>
        <div>{message}</div>
        {onConfirmationChange && (
          <input
            data-testid="typed-confirmation-input"
            value={confirmationValue ?? ''}
            onChange={(event) => onConfirmationChange(event.target.value)}
          />
        )}
        <button onClick={onCancel}>Cancel</button>
        <button onClick={onConfirm}>{confirmLabel}</button>
      </div>
    );
  },
}));

const tenant = { id: 11, name: 'Acme Corp' };
const tenantGetCalls = () => mockApi.get.mock.calls.filter(([url]) => String(url).startsWith('/admin/api/tenants?'));

describe('Dashboard tenant mutations', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tenantListProps.current = null;
    applyCallbacks.current = {};
    useAuthContextMock.mockReturnValue({
      permissions: ['view tenants', 'delete tenants', 'restore tenants'],
    });
    mockApi.get.mockResolvedValue({ data: { tenants: [], total: 0 } });
    mockApi.patch.mockResolvedValue({});
    deleteTenantMock.mockResolvedValue({});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('preloads the tenant table during idle time', () => {
    const idle = vi.fn((callback) => {
      callback();
      return 1;
    });
    vi.stubGlobal('requestIdleCallback', idle);

    renderWithProviders(<Dashboard />);

    expect(idle).toHaveBeenCalledTimes(1);
  });

  test('delete applies locally and schedules one background refresh', async () => {
    const applyLocalDelete = vi.fn();

    renderWithProviders(<Dashboard />);
    fireEvent.click(screen.getByRole('button', { name: 'Tenants' }));
    expect(await screen.findByTestId('tenant-list')).toBeInTheDocument();
    expect(tenantGetCalls()).toHaveLength(1);

    applyCallbacks.current.delete = applyLocalDelete;
    fireEvent.click(screen.getByTestId('delete-trigger'));
    await screen.findByText(/Delete Tenant/);
    fireEvent.change(screen.getByTestId('typed-confirmation-input'), { target: { value: tenant.name } });
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(applyLocalDelete).toHaveBeenCalledWith(tenant));
    expect(deleteTenantMock).toHaveBeenCalledWith(tenant.id, tenant.name);
    expect(tenantGetCalls()).toHaveLength(1);

    const previousRefresh = tenantListProps.current.refreshTrigger;
    await waitFor(
      () => expect(tenantListProps.current.refreshTrigger).toBe(previousRefresh + 1),
      { timeout: 2000 },
    );
    expect(tenantGetCalls()).toHaveLength(1);
  });

  test('restore applies locally and schedules one background refresh', async () => {
    const applyLocalRestore = vi.fn();
    mockApi.patch.mockResolvedValue({
      data: { tenant: { ...tenant, status: 'Active', is_deleted: false, deleted_at: null } },
    });

    renderWithProviders(<Dashboard />);
    fireEvent.click(screen.getByRole('button', { name: 'Tenants' }));
    expect(await screen.findByTestId('tenant-list')).toBeInTheDocument();
    expect(tenantGetCalls()).toHaveLength(1);

    applyCallbacks.current.restore = applyLocalRestore;
    fireEvent.click(screen.getByTestId('restore-trigger'));
    await screen.findByText(/Restore Acme Corp/);
    fireEvent.click(screen.getByRole('button', { name: 'Restore' }));

    await waitFor(() => expect(applyLocalRestore).toHaveBeenCalledWith(expect.objectContaining({
      id: tenant.id,
      is_deleted: false,
      status: 'Active',
      deleted_at: null,
    })));
    expect(mockApi.patch).toHaveBeenCalledWith(`/admin/api/tenants/${tenant.id}/restore`);
    expect(tenantGetCalls()).toHaveLength(1);

    const previousRefresh = tenantListProps.current.refreshTrigger;
    await waitFor(
      () => expect(tenantListProps.current.refreshTrigger).toBe(previousRefresh + 1),
      { timeout: 2000 },
    );
    expect(tenantGetCalls()).toHaveLength(1);
  });
});
