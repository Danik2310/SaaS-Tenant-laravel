import { vi } from 'vitest';
import React from 'react';
import { renderWithProviders, screen, fireEvent, waitFor, within } from '../test-utils';
import TenantForm from '@/modules/tenants/TenantForm';
import { mockPlans } from '../fixtures';
import { toast } from 'sonner';

const mockApi = vi.hoisted(() => ({
  get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn(),
}));
vi.mock('@/services/api', () => ({ default: mockApi }));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const mockOnSubmit = vi.fn();
const mockOnCancel = vi.fn();

const locationCatalog = {
  countries: [
    { code: 'US', name: 'United States' },
    { code: 'IT', name: 'Italy' },
  ],
  states: {
    US: ['California', 'Illinois'],
    IT: ['Latina'],
  },
};

const cityLists = {
  'United States|Illinois': ['Chicago', 'New Chicago', 'Springfield'],
  'United States|California': ['Los Angeles'],
  'Italy|Latina': ['Latina'],
};

function renderCreate() {
  return renderWithProviders(
    <TenantForm tenant={null} onSubmit={mockOnSubmit} onCancel={mockOnCancel} />
  );
}

function renderEdit() {
  return renderWithProviders(
    <TenantForm
      tenant={{ id: 't-1', name: 'Acme Corp', email: 'admin@acme.com', domain: 'acme.sasapp', plan: { id: 2 } }}
      onSubmit={mockOnSubmit}
      onCancel={mockOnCancel}
    />
  );
}

function renderEditWithLocation(overrides = {}) {
  return renderWithProviders(
    <TenantForm
      tenant={{
        id: 't-2',
        name: 'Acme Corp',
        email: 'admin@acme.com',
        domain: 'acme.sasapp',
        plan: { id: 2 },
        country: 'United States',
        state: 'Illinois',
        city: 'Springfield',
        ...overrides,
      }}
      onSubmit={mockOnSubmit}
      onCancel={mockOnCancel}
    />
  );
}

describe('TenantForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockApi.get.mockImplementation((url, config = {}) => {
      if (url === '/admin/api/plans-list') {
        return Promise.resolve({ data: { plans: mockPlans } });
      }
      if (url === '/admin/api/locations/catalog') {
        return Promise.resolve({ data: { data: locationCatalog } });
      }
      if (url === '/admin/api/locations/cities') {
        const key = `${config.params?.country}|${config.params?.state ?? ''}`;
        return Promise.resolve({ data: { data: cityLists[key] ?? [] } });
      }
      return Promise.resolve({ data: {} });
    });
  });

  test('renders create form with all fields', async () => {
    renderCreate();

    expect(screen.getByText('Create New Tenant')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('e.g., Acme Corp')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('admin@tenant.com')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('acme.sasapp')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Pro ($29.00/mo)')).toBeInTheDocument();
    });
  });

  test('renders edit form with pre-filled data', async () => {
    renderEdit();

    expect(screen.getByText('Edit Tenant')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Acme Corp')).toBeInTheDocument();
    expect(screen.getByDisplayValue('admin@acme.com')).toBeInTheDocument();
    expect(screen.getByText(/acme\.sasapp/)).toBeInTheDocument();
  });

  test('edit form does not show domain input', () => {
    renderEdit();

    expect(screen.queryByPlaceholderText('acme.sasapp')).not.toBeInTheDocument();
  });

  test('fetches plans on mount', async () => {
    renderCreate();

    await waitFor(() => {
      expect(mockApi.get).toHaveBeenCalledWith(
        '/admin/api/plans-list',
        expect.objectContaining({ signal: expect.anything() })
      );
    });
  });

  test('aborts the plans request on unmount', () => {
    let signal;
    mockApi.get.mockImplementation((url, config) => {
      signal = config.signal;
      return new Promise(() => {});
    });

    const { unmount } = renderCreate();
    expect(signal).toBeInstanceOf(AbortSignal);
    expect(signal.aborted).toBe(false);

    unmount();

    expect(signal.aborted).toBe(true);
  });

  test('ignores a plans failure that lands after unmount', async () => {
    let rejectPlans;
    mockApi.get.mockReturnValue(new Promise((_, reject) => { rejectPlans = reject; }));

    const { unmount } = renderCreate();
    unmount();

    rejectPlans(new Error('Network Error'));
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(toast.error).not.toHaveBeenCalled();
  });

  test('calls onSubmit with correct payload for create', async () => {
    mockOnSubmit.mockResolvedValue();

    renderCreate();

    await waitFor(() => {
      expect(screen.getByText('Pro ($29.00/mo)')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText('e.g., Acme Corp'), { target: { value: 'NewCo' } });
    fireEvent.change(screen.getByPlaceholderText('admin@tenant.com'), { target: { value: 'admin@newco.com' } });
    fireEvent.change(screen.getByPlaceholderText('acme.sasapp'), { target: { value: 'newco.sasapp' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'Plan' }), { target: { value: '2' } });

    fireEvent.click(screen.getByText('Create Tenant'));

    await waitFor(() => {
      expect(mockOnSubmit).toHaveBeenCalledWith({
        name: 'NewCo',
        email: 'admin@newco.com',
        company_name: null,
        first_name: null,
        last_name: null,
        phone: null,
        address_line1: null,
        address_line2: null,
        city: null,
        state: null,
        postal_code: null,
        country: null,
        domain: 'newco.sasapp',
        plan: 'pro',
      });
    });
  });

  test('calls onSubmit with business and contact details for create', async () => {
    mockOnSubmit.mockResolvedValue();

    renderCreate();

    await waitFor(() => {
      expect(screen.getByText('Pro ($29.00/mo)')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText('e.g., Acme Corp'), { target: { value: 'NewCo' } });
    fireEvent.change(screen.getByPlaceholderText('admin@tenant.com'), { target: { value: 'admin@newco.com' } });
    fireEvent.change(screen.getByPlaceholderText('acme.sasapp'), { target: { value: 'newco.sasapp' } });
    fireEvent.change(screen.getByPlaceholderText('e.g., Acme Corp LLC'), { target: { value: 'NewCo LLC' } });
    fireEvent.change(screen.getByPlaceholderText('Jane'), { target: { value: 'Jane' } });
    fireEvent.change(screen.getByPlaceholderText('Doe'), { target: { value: 'Doe' } });
    fireEvent.change(screen.getByPlaceholderText('+1 555 123 4567'), { target: { value: '+1 555 123 4567' } });
    fireEvent.change(screen.getByPlaceholderText('123 Main St'), { target: { value: '123 Main St' } });
    fireEvent.change(screen.getByPlaceholderText('Springfield'), { target: { value: 'Springfield' } });
    fireEvent.change(screen.getByPlaceholderText('IL'), { target: { value: 'IL' } });
    fireEvent.change(screen.getByPlaceholderText('62701'), { target: { value: '62701' } });
    fireEvent.change(screen.getByPlaceholderText('United States'), { target: { value: 'United States' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'Plan' }), { target: { value: '2' } });

    fireEvent.click(screen.getByText('Create Tenant'));

    await waitFor(() => {
      expect(mockOnSubmit).toHaveBeenCalledWith({
        name: 'NewCo',
        email: 'admin@newco.com',
        company_name: 'NewCo LLC',
        first_name: 'Jane',
        last_name: 'Doe',
        phone: '+1 555 123 4567',
        address_line1: '123 Main St',
        address_line2: null,
        city: 'Springfield',
        state: 'IL',
        postal_code: '62701',
        country: 'United States',
        domain: 'newco.sasapp',
        plan: 'pro',
      });
    });
  });

  test('calls onSubmit with correct payload for edit', async () => {
    mockOnSubmit.mockResolvedValue();

    renderEdit();

    await waitFor(() => {
      expect(screen.getByDisplayValue('Acme Corp')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByDisplayValue('Acme Corp'), { target: { value: 'Updated Corp' } });
    fireEvent.click(screen.getByText('Update Tenant'));

    await waitFor(() => {
      expect(mockOnSubmit).toHaveBeenCalledWith({
        id: 't-1',
        name: 'Updated Corp',
        email: 'admin@acme.com',
        company_name: null,
        first_name: null,
        last_name: null,
        phone: null,
        address_line1: null,
        address_line2: null,
        city: null,
        state: null,
        postal_code: null,
        country: null,
        plan_id: 2,
      });
    });
  });

  test('shows error message on submit failure', async () => {
    mockOnSubmit.mockRejectedValue(new Error('Server error'));

    renderCreate();

    await waitFor(() => {
      expect(screen.getByPlaceholderText('e.g., Acme Corp')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText('e.g., Acme Corp'), { target: { value: 'Test' } });
    fireEvent.change(screen.getByPlaceholderText('admin@tenant.com'), { target: { value: 'a@b.com' } });
    fireEvent.change(screen.getByPlaceholderText('acme.sasapp'), { target: { value: 't.sasapp' } });

    fireEvent.click(screen.getByText('Create Tenant'));

    await waitFor(() => {
      expect(screen.getByText('Server error')).toBeInTheDocument();
    });
  });

  test('cancel button calls onCancel', () => {
    renderCreate();

    fireEvent.click(screen.getByText('Cancel'));
    expect(mockOnCancel).toHaveBeenCalled();
  });

  test('edit form uses cascading location selectors and submits selected values', async () => {
    mockOnSubmit.mockResolvedValue();
    renderEditWithLocation();

    const country = await screen.findByRole('combobox', { name: 'Country' });
    const state = screen.getByRole('combobox', { name: 'State / Province' });
    const city = screen.getByRole('combobox', { name: 'City' });

    expect(country).toHaveValue('United States');
    expect(state).toHaveValue('Illinois');
    expect(city).toHaveValue('Springfield');

    await waitFor(() => {
      expect(within(city).getByRole('option', { name: 'Chicago' })).toBeInTheDocument();
    });

    fireEvent.change(city, { target: { value: 'Chicago' } });
    fireEvent.click(screen.getByText('Update Tenant'));

    await waitFor(() => {
      expect(mockOnSubmit).toHaveBeenCalledWith(expect.objectContaining({
        id: 't-2',
        country: 'United States',
        state: 'Illinois',
        city: 'Chicago',
      }));
    });
  }, 20000);

  test('changing country and state resets the downstream location fields', async () => {
    renderEditWithLocation();

    const country = await screen.findByRole('combobox', { name: 'Country' });
    const state = screen.getByRole('combobox', { name: 'State / Province' });
    const city = screen.getByRole('combobox', { name: 'City' });

    await waitFor(() => {
      expect(within(city).getByRole('option', { name: 'Springfield' })).toBeInTheDocument();
    });

    fireEvent.change(country, { target: { value: 'Italy' } });
    expect(state).toHaveValue('');
    expect(city).toHaveValue('');

    await waitFor(() => {
      expect(within(state).getByRole('option', { name: 'Latina' })).toBeInTheDocument();
    });

    fireEvent.change(state, { target: { value: 'Latina' } });
    await waitFor(() => {
      expect(within(city).getByRole('option', { name: 'Latina' })).toBeInTheDocument();
    });
  }, 20000);

  test('keeps saved location values that are not in the catalogue', async () => {
    mockOnSubmit.mockResolvedValue();
    renderEditWithLocation({ country: 'Atlantis', state: 'Old State', city: 'Oldtown' });

    const country = await screen.findByRole('combobox', { name: 'Country' });
    const state = screen.getByRole('combobox', { name: 'State / Province' });
    const city = screen.getByRole('combobox', { name: 'City' });

    expect(within(country).getByRole('option', { name: 'Saved: Atlantis' })).toBeInTheDocument();
    expect(within(state).getByRole('option', { name: 'Saved: Old State' })).toBeInTheDocument();
    expect(within(city).getByRole('option', { name: 'Saved: Oldtown' })).toBeInTheDocument();

    fireEvent.click(screen.getByText('Update Tenant'));

    await waitFor(() => {
      expect(mockOnSubmit).toHaveBeenCalledWith(expect.objectContaining({
        country: 'Atlantis',
        state: 'Old State',
        city: 'Oldtown',
      }));
    });
  }, 20000);

  test('create form keeps plain text location inputs', () => {
    renderCreate();

    expect(screen.getByPlaceholderText('Springfield')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('IL')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('United States')).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'City' })).not.toBeInTheDocument();
  });
});
