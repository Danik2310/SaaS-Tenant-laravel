import { vi, describe, test, beforeEach, afterEach, expect } from 'vitest';
import React from 'react';
import { act, renderWithProviders, screen } from '../../test-utils';
import Dashboard from '@/Pages/Tenant/Dashboard';

const { reloadMock, pageProps } = vi.hoisted(() => ({
    reloadMock: vi.fn(),
    pageProps: { current: {} },
}));

vi.mock('@inertiajs/react', async () => {
    const ReactActual = await import('react');

    return {
        Head: () => null,
        Link: ({ children, ...props }) => ReactActual.createElement('a', props, children),
        router: { reload: reloadMock },
        usePage: () => ({ props: pageProps.current }),
    };
});

vi.mock('@/Layouts/TenantLayout', async () => {
    const ReactActual = await import('react');

    return {
        default: ({ children }) => ReactActual.createElement(ReactActual.Fragment, null, children),
    };
});

vi.mock('@/shared/money', () => ({
    useMoney: () => ({ formatMoney: (value) => `$${value}` }),
}));

const stats = {
    active_products: 4,
    total_orders: 12,
    total_customers: 7,
    low_stock_count: 2,
};

const recentOrders = [
    {
        id: 10,
        customer_name: 'Ada Lovelace',
        total: 125.5,
        status: 'paid',
        created_at: '2026-12-06',
    },
];

const recentMovements = [
    {
        id: 20,
        product_name: 'Widget',
        warehouse_name: 'Main Warehouse',
        type: 'in',
        quantity: 8,
        created_at: '2026-12-06',
    },
];

function installEcho() {
    const listeners = [];

    window.Echo = {
        private: vi.fn(() => ({
            listen: (event, callback) => {
                listeners.push({ event, callback });

                return { stop: vi.fn() };
            },
        })),
        leave: vi.fn(),
    };

    return listeners;
}

describe('Tenant Dashboard', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.clearAllMocks();
        vi.stubGlobal('route', (name) => `/__route/${name}`);
        pageProps.current = {
            dashboard_channel: 'tenant-dashboard.acme',
            auth: { permissions: ['*'] },
            plan: { features: ['advanced'] },
        };
        reloadMock.mockImplementation((options) => options?.onFinish?.());
        delete window.Echo;
    });

    afterEach(() => {
        vi.clearAllTimers();
        vi.useRealTimers();
        vi.unstubAllGlobals();
        delete window.Echo;
    });

    test('renders the recent tables from the initial response without reloading', () => {
        installEcho();

        renderWithProviders(
            <Dashboard
                stats={stats}
                trends={{}}
                recentOrders={recentOrders}
                recentMovements={recentMovements}
            />,
        );

        expect(window.Echo.private).toHaveBeenCalledWith('tenant-dashboard.acme');
        expect(reloadMock).not.toHaveBeenCalled();
        expect(screen.getByText('Ada Lovelace')).toBeInTheDocument();
        expect(screen.getByText('Widget')).toBeInTheDocument();
    });

    test('renders ledger controls, quick actions, and the low-stock callout', () => {
        installEcho();

        renderWithProviders(
            <Dashboard
                stats={stats}
                trends={{}}
                recentOrders={recentOrders}
                recentMovements={recentMovements}
            />,
        );

        expect(screen.getByLabelText('Search orders by customer or order number')).toBeInTheDocument();
        expect(screen.getByLabelText('Search movements by product or warehouse')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /paid/i })).toHaveAttribute('aria-pressed', 'false');
        expect(screen.getByRole('button', { name: /^in$/i })).toHaveAttribute('aria-pressed', 'false');
        expect(screen.getByRole('link', { name: /add product/i })).toBeInTheDocument();
        expect(
            screen.getByText(
                (content, element) =>
                    element?.tagName === 'P'
                    && element.textContent.replace(/\s+/g, ' ').trim()
                        === '2 products are below the reorder point.',
            ),
        ).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /review products/i })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /view all inventory movements/i })).toBeInTheDocument();
    });

    test('shows empty states when the first response contains no rows', () => {
        installEcho();

        renderWithProviders(
            <Dashboard
                stats={stats}
                trends={{}}
                recentOrders={[]}
                recentMovements={[]}
            />,
        );

        expect(reloadMock).not.toHaveBeenCalled();
        expect(screen.getByText('No orders yet')).toBeInTheDocument();
        expect(screen.getByText('No movements yet')).toBeInTheDocument();
    });

    test('coalesces a burst of live events into one immediate and one trailing reload', async () => {
        const listeners = installEcho();

        renderWithProviders(
            <Dashboard
                stats={stats}
                trends={{}}
                recentOrders={recentOrders}
                recentMovements={recentMovements}
            />,
        );

        expect(listeners).toHaveLength(1);
        expect(listeners[0].event).toBe('.dashboard.updated');

        act(() => {
            listeners[0].callback();
        });

        expect(reloadMock).toHaveBeenCalledTimes(1);
        expect(reloadMock).toHaveBeenLastCalledWith({
            only: ['stats', 'trends', 'recentOrders', 'recentMovements'],
            preserveScroll: true,
            onFinish: expect.any(Function),
        });

        act(() => {
            listeners[0].callback();
            listeners[0].callback();
        });

        await act(async () => {
            await Promise.resolve();
        });
        expect(reloadMock).toHaveBeenCalledTimes(1);

        await act(async () => {
            vi.advanceTimersByTime(1999);
            await Promise.resolve();
        });
        expect(reloadMock).toHaveBeenCalledTimes(1);

        await act(async () => {
            vi.advanceTimersByTime(1);
            await Promise.resolve();
        });
        expect(reloadMock).toHaveBeenCalledTimes(2);
    });

    test('does not subscribe when the page has no dashboard channel', () => {
        installEcho();
        pageProps.current = {};

        renderWithProviders(
            <Dashboard
                stats={stats}
                trends={{}}
                recentOrders={[]}
                recentMovements={[]}
            />,
        );

        expect(window.Echo.private).not.toHaveBeenCalled();
    });
});
