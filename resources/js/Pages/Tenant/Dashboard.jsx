import { useCallback, useMemo, useState } from 'react';
import TenantLayout from '@/Layouts/TenantLayout';
import { Head, Link, router, usePage } from '@inertiajs/react';
import useDashboardLiveRefresh from '@/hooks/useDashboardLiveRefresh';
import { useMoney } from '@/shared/money';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import TableCell from '@mui/material/TableCell';
import { alpha, useTheme } from '@mui/material/styles';
import InventoryIcon from '@mui/icons-material/Inventory';
import ShoppingCartIcon from '@mui/icons-material/ShoppingCart';
import PeopleIcon from '@mui/icons-material/People';
import WarningIcon from '@mui/icons-material/Warning';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import TrendingDownIcon from '@mui/icons-material/TrendingDown';
import AddIcon from '@mui/icons-material/Add';
import SwapVertIcon from '@mui/icons-material/SwapVert';
import WarehouseIcon from '@mui/icons-material/Warehouse';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import AnimatedValue from '@/Components/AnimatedValue';
import LedgerTable, {
    LedgerEmpty,
    LedgerFilterChip,
    LedgerFilterRow,
    LedgerSearch,
    LedgerToolbar,
} from '@/Components/Tenant/LedgerTable';
import createLedgerStyles, { ledgerTokens } from '@/Components/Tenant/ledgerStyles';

const ORDER_COLUMNS = [
    {
        key: 'customer_name',
        label: 'Customer',
        align: 'left',
        sortValue: (order) => (order.customer_name ?? '').toLowerCase(),
    },
    { key: 'total', label: 'Total', align: 'right' },
    {
        key: 'status',
        label: 'Status',
        align: 'left',
        sortValue: (order) => (order.status ?? '').toLowerCase(),
    },
    { key: 'created_at', label: 'Date', align: 'left' },
];

const MOVEMENT_COLUMNS = [
    {
        key: 'product_name',
        label: 'Product',
        align: 'left',
        sortValue: (movement) => (movement.product_name ?? '').toLowerCase(),
    },
    {
        key: 'warehouse_name',
        label: 'Warehouse',
        align: 'left',
        sortValue: (movement) => (movement.warehouse_name ?? '').toLowerCase(),
    },
    { key: 'created_at', label: 'Date', align: 'left' },
    {
        key: 'quantity',
        label: 'Movement',
        align: 'right',
        sortValue: (movement) => Number(movement.quantity ?? 0),
    },
];

const ORDER_SORT = { key: 'created_at', dir: 'desc' };
const MOVEMENT_SORT = { key: 'created_at', dir: 'desc' };

const ORDER_STATUS_ORDER = { paid: 0, pending: 1, failed: 2, refunded: 3, cancelled: 4 };
const MOVEMENT_TYPE_ORDER = { in: 0, out: 1, adjustment: 2 };

function formatDate(value) {
    if (!value) {
        return '—';
    }

    const parts = String(value).split('-');

    if (parts.length === 3) {
        const [year, month, day] = parts.map(Number);

        if (year && month && day) {
            return new Intl.DateTimeFormat(undefined, {
                month: 'short',
                day: 'numeric',
            }).format(new Date(year, month - 1, day));
        }
    }

    return value;
}

function TrendIndicator({ value }) {
    if (value === 0) {
        return (
            <Typography component="span" sx={{ color: ledgerTokens.textMuted, fontSize: 12 }}>
                No change vs last month
            </Typography>
        );
    }

    const isUp = value > 0;
    const color = isUp ? ledgerTokens.success : ledgerTokens.error;

    return (
        <Box
            component="span"
            sx={{
                alignItems: 'center',
                color,
                display: 'inline-flex',
                fontSize: 12,
                fontVariantNumeric: 'tabular-nums',
                fontWeight: 700,
                gap: 0.5,
            }}
        >
            {isUp ? <TrendingUpIcon sx={{ fontSize: 15 }} /> : <TrendingDownIcon sx={{ fontSize: 15 }} />}
            {Math.abs(value)}%
            <Box component="span" sx={{ color: ledgerTokens.textMuted, fontWeight: 400, ml: 0.25 }}>
                vs last month
            </Box>
        </Box>
    );
}

function MetricCard({
    index,
    title,
    value,
    icon,
    trend,
    note,
    alert = false,
    href,
    ariaLabel,
    barWidth,
    barColor,
    styles,
}) {
    const interactive = Boolean(href);
    const cardSx = { ...styles.kpiCard, ...(interactive ? styles.kpiCardInteractive : {}) };

    const content = (
        <>
            <Box sx={{ alignItems: 'center', display: 'flex', gap: 2, justifyContent: 'space-between' }}>
                <Box component="span" sx={styles.kpiIndex}>
                    {index}
                </Box>
                <Box sx={{ alignItems: 'center', display: 'flex', gap: 1 }}>
                    <Box sx={{ color: alert ? ledgerTokens.warning : ledgerTokens.textMuted, display: 'flex' }}>
                        {icon}
                    </Box>
                    {interactive && (
                        <ArrowForwardIcon
                            className="ledger-kpi-arrow"
                            sx={{
                                color: ledgerTokens.textMuted,
                                fontSize: 16,
                                transition: 'color 150ms ease-out',
                                '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
                            }}
                        />
                    )}
                </Box>
            </Box>

            <Box sx={{ mt: 2 }}>
                <Typography sx={styles.kpiLabel}>{title}</Typography>
                <Typography component="p" sx={{ ...styles.kpiValue, ...(alert ? styles.kpiValueAlert : {}) }}>
                    <AnimatedValue value={value} />
                </Typography>
                <Box sx={styles.kpiTrend}>
                    {trend !== undefined && trend !== null ? (
                        <TrendIndicator value={trend} />
                    ) : (
                        <Typography
                            component="span"
                            sx={{ color: alert ? ledgerTokens.warning : ledgerTokens.textMuted, fontSize: 12 }}
                        >
                            {note ?? 'Current period'}
                        </Typography>
                    )}
                </Box>
                {barWidth !== undefined && (
                    <Box sx={styles.kpiBarTrack}>
                        <Box sx={styles.kpiBarFill(barColor ?? ledgerTokens.accent, barWidth)} />
                    </Box>
                )}
            </Box>
        </>
    );

    if (interactive) {
        return (
            <Box component={Link} href={href} aria-label={ariaLabel} sx={cardSx}>
                {content}
            </Box>
        );
    }

    return <Box sx={cardSx}>{content}</Box>;
}

function orderStatusColor(palette, status) {
    if (status === 'paid') {
        return palette.success.light;
    }

    if (status === 'pending' || status === 'refunded') {
        return palette.warning.light;
    }

    return palette.error.light;
}

function movementColor(palette, type) {
    if (type === 'in') {
        return ledgerTokens.success;
    }

    if (type === 'out') {
        return palette.brand[300];
    }

    return ledgerTokens.warning;
}

function movementLabel(type, quantity) {
    const qty = Math.abs(Number(quantity) || 0);

    if (type === 'in') {
        return `+${qty} in`;
    }

    if (type === 'out') {
        return `−${qty} out`;
    }

    if (type === 'adjustment') {
        return `±${qty} adj`;
    }

    return `${qty} ${type ?? ''}`.trim();
}

function LedgerActionButton({ href, onClick, children }) {
    const commonSx = {
        borderColor: 'rgba(255,255,255,0.35)',
        borderRadius: '2px',
        color: ledgerTokens.text,
        fontSize: 12,
        fontWeight: 600,
        px: 1.5,
        py: 0.5,
        textTransform: 'none',
        '&:focus-visible': {
            boxShadow: `0 0 0 2px ${ledgerTokens.accentStrong}`,
            outline: 'none',
        },
        '&:hover': {
            bgcolor: 'rgba(255,255,255,0.04)',
            borderColor: ledgerTokens.text,
        },
    };

    if (href) {
        return (
            <Button component={Link} href={href} size="small" variant="outlined" sx={commonSx}>
                {children}
            </Button>
        );
    }

    return (
        <Button type="button" onClick={onClick} size="small" variant="outlined" sx={commonSx}>
            {children}
        </Button>
    );
}

export default function Dashboard({ stats, trends, recentOrders = [], recentMovements = [] }) {
    const page = usePage();
    const { palette } = useTheme();
    const { formatMoney } = useMoney('tenant');
    const styles = createLedgerStyles(palette);

    const [isRefreshing, setIsRefreshing] = useState(false);
    const [orderQuery, setOrderQuery] = useState('');
    const [orderStatus, setOrderStatus] = useState('all');
    const [movementQuery, setMovementQuery] = useState('');
    const [movementType, setMovementType] = useState('all');

    const refreshDashboard = useCallback(() => new Promise((resolve) => {
        setIsRefreshing(true);

        router.reload({
            only: ['stats', 'trends', 'recentOrders', 'recentMovements'],
            preserveScroll: true,
            onFinish: () => {
                setIsRefreshing(false);
                resolve();
            },
        });
    }), []);

    useDashboardLiveRefresh(refreshDashboard, {
        enabled: Boolean(page.props.dashboard_channel),
        channel: page.props.dashboard_channel,
        privateChannel: true,
        throttleMs: 2000,
        fallbackMs: null,
    });

    const permissions = page.props.auth?.permissions ?? [];
    const features = page.props.plan?.features ?? [];
    const can = (permission) => permissions.includes('*') || permissions.includes(permission);
    const canManageProducts = can('manage products');
    const canManageInventory = can('manage inventory');
    const canManagePayments = can('manage payments');
    const hasAdvanced = features.includes('advanced');

    const productsHref = canManageProducts ? route('tenant.products.index') : undefined;

    const activeTrend = trends?.active_products;
    const orderTrend = trends?.total_orders;
    const customerTrend = trends?.total_customers;

    const metrics = [
        {
            index: '01',
            title: 'Active products',
            value: stats.active_products,
            icon: <InventoryIcon fontSize="small" />,
            trend: activeTrend,
            href: productsHref,
            ariaLabel: `View ${stats.active_products} active products`,
            barWidth: typeof activeTrend === 'number' && activeTrend !== 0
                ? Math.min(Math.abs(activeTrend), 100)
                : undefined,
            barColor: activeTrend > 0 ? ledgerTokens.success : ledgerTokens.error,
        },
        {
            index: '02',
            title: 'Total orders',
            value: stats.total_orders,
            icon: <ShoppingCartIcon fontSize="small" />,
            trend: orderTrend,
            barWidth: typeof orderTrend === 'number' && orderTrend !== 0
                ? Math.min(Math.abs(orderTrend), 100)
                : undefined,
            barColor: orderTrend > 0 ? ledgerTokens.success : ledgerTokens.error,
        },
        {
            index: '03',
            title: 'Customers',
            value: stats.total_customers,
            icon: <PeopleIcon fontSize="small" />,
            trend: customerTrend,
            barWidth: typeof customerTrend === 'number' && customerTrend !== 0
                ? Math.min(Math.abs(customerTrend), 100)
                : undefined,
            barColor: customerTrend > 0 ? ledgerTokens.success : ledgerTokens.error,
        },
        {
            index: '04',
            title: 'Low stock items',
            value: stats.low_stock_count,
            icon: <WarningIcon fontSize="small" />,
            note: stats.low_stock_count > 0 ? 'Needs attention' : 'All clear',
            alert: stats.low_stock_count > 0,
            href: productsHref,
            ariaLabel: stats.low_stock_count > 0
                ? `Review ${stats.low_stock_count} low stock products`
                : 'View products',
            barWidth: stats.low_stock_count > 0
                ? Math.min((stats.low_stock_count / Math.max(stats.active_products, 1)) * 100, 100)
                : undefined,
            barColor: ledgerTokens.warning,
        },
    ];

    const quickActions = [];

    if (canManageProducts) {
        quickActions.push({
            label: 'Add product',
            href: route('tenant.products.create'),
            icon: <AddIcon />,
            primary: true,
        });
    }

    if (canManageInventory && hasAdvanced) {
        quickActions.push({
            label: 'Record movement',
            href: route('tenant.inventory.create'),
            icon: <SwapVertIcon />,
        });
    }

    if (canManageInventory) {
        quickActions.push({
            label: 'Manage warehouses',
            href: route('tenant.warehouses.index'),
            icon: <WarehouseIcon />,
        });
    }

    const orderStatuses = useMemo(() => {
        const unique = [...new Set(recentOrders.map((order) => order.status).filter(Boolean))];

        return unique.sort((a, b) => (ORDER_STATUS_ORDER[a] ?? 99) - (ORDER_STATUS_ORDER[b] ?? 99));
    }, [recentOrders]);

    const visibleOrders = useMemo(() => {
        const needle = orderQuery.trim().toLowerCase();

        return recentOrders.filter((order) => {
            if (orderStatus !== 'all' && order.status !== orderStatus) {
                return false;
            }

            if (!needle) {
                return true;
            }

            return `${order.customer_name ?? ''} #${order.id} ${order.status ?? ''}`
                .toLowerCase()
                .includes(needle);
        });
    }, [orderQuery, orderStatus, recentOrders]);

    const movementTypes = useMemo(() => {
        const unique = [...new Set(recentMovements.map((movement) => movement.type).filter(Boolean))];

        return unique.sort((a, b) => (MOVEMENT_TYPE_ORDER[a] ?? 99) - (MOVEMENT_TYPE_ORDER[b] ?? 99));
    }, [recentMovements]);

    const visibleMovements = useMemo(() => {
        const needle = movementQuery.trim().toLowerCase();

        return recentMovements.filter((movement) => {
            if (movementType !== 'all' && movement.type !== movementType) {
                return false;
            }

            if (!needle) {
                return true;
            }

            return `${movement.product_name ?? ''} ${movement.warehouse_name ?? ''} ${movement.type ?? ''}`
                .toLowerCase()
                .includes(needle);
        });
    }, [movementQuery, movementType, recentMovements]);

    const clearOrderFilters = () => {
        setOrderQuery('');
        setOrderStatus('all');
    };

    const clearMovementFilters = () => {
        setMovementQuery('');
        setMovementType('all');
    };

    const orderEmptyState = recentOrders.length === 0 ? (
        <LedgerEmpty
            title="No orders yet"
            body="New orders will appear here as customers check out."
            action={canManageProducts ? (
                <LedgerActionButton href={route('tenant.products.create')}>Add product</LedgerActionButton>
            ) : null}
        />
    ) : (
        <LedgerEmpty
            title="No orders match these filters."
            body="Try a different customer, order number, or status."
            action={<LedgerActionButton onClick={clearOrderFilters}>Clear filters</LedgerActionButton>}
        />
    );

    const movementEmptyState = recentMovements.length === 0 ? (
        <LedgerEmpty
            title="No movements yet"
            body={hasAdvanced
                ? 'Stock changes will appear here.'
                : 'Inventory movements are available on the Growth plan.'}
            action={
                !hasAdvanced && canManagePayments ? (
                    <LedgerActionButton href={route('billing.upgrade')}>See plans</LedgerActionButton>
                ) : hasAdvanced && canManageInventory ? (
                    <LedgerActionButton href={route('tenant.inventory.create')}>Record movement</LedgerActionButton>
                ) : null
            }
        />
    ) : (
        <LedgerEmpty
            title="No movements match these filters."
            body="Try a different product, warehouse, or movement type."
            action={<LedgerActionButton onClick={clearMovementFilters}>Clear filters</LedgerActionButton>}
        />
    );

    const orderFadeKey = `${recentOrders
        .map((order) => `${order.id}:${order.status}:${order.total}`)
        .join('|')}|${orderStatus}`;

    const movementFadeKey = `${recentMovements
        .map((movement) => `${movement.id}:${movement.type}:${movement.quantity}`)
        .join('|')}|${movementType}`;

    const movementActions = canManageInventory && hasAdvanced ? (
        <Box
            component={Link}
            href={route('tenant.inventory.index')}
            aria-label="View all inventory movements"
            sx={styles.actionLink}
        >
            View all
        </Box>
    ) : null;

    const orderToolbar = recentOrders.length > 0 ? (
        <LedgerToolbar counter={`${visibleOrders.length} of ${recentOrders.length} orders`}>
            <LedgerSearch
                label="Search orders by customer or order number"
                placeholder="Search customer or order #…"
                value={orderQuery}
                onChange={setOrderQuery}
            />
        </LedgerToolbar>
    ) : null;

    const orderFilterRow = orderStatuses.length > 0 ? (
        <LedgerFilterRow label="Status">
            <LedgerFilterChip active={orderStatus === 'all'} onClick={() => setOrderStatus('all')}>
                All
            </LedgerFilterChip>
            {orderStatuses.map((status) => (
                <LedgerFilterChip
                    key={status}
                    active={orderStatus === status}
                    onClick={() => setOrderStatus(status)}
                >
                    {status}
                </LedgerFilterChip>
            ))}
        </LedgerFilterRow>
    ) : null;

    const movementToolbar = recentMovements.length > 0 ? (
        <LedgerToolbar counter={`${visibleMovements.length} of ${recentMovements.length} movements`}>
            <LedgerSearch
                label="Search movements by product or warehouse"
                placeholder="Search product or warehouse…"
                value={movementQuery}
                onChange={setMovementQuery}
            />
        </LedgerToolbar>
    ) : null;

    const movementFilterRow = movementTypes.length > 0 ? (
        <LedgerFilterRow label="Type">
            <LedgerFilterChip active={movementType === 'all'} onClick={() => setMovementType('all')}>
                All
            </LedgerFilterChip>
            {movementTypes.map((type) => (
                <LedgerFilterChip
                    key={type}
                    active={movementType === type}
                    onClick={() => setMovementType(type)}
                >
                    {type}
                </LedgerFilterChip>
            ))}
        </LedgerFilterRow>
    ) : null;

    const renderOrderRow = (order) => (
        <>
            <TableCell sx={styles.cell}>
                <Typography sx={styles.cellPrimary}>{order.customer_name || 'Guest customer'}</Typography>
                <Typography sx={styles.cellSecondary}>Order #{order.id}</Typography>
            </TableCell>
            <TableCell sx={styles.cellNumeric}>{formatMoney(order.total)}</TableCell>
            <TableCell sx={styles.cell}>
                <Chip
                    label={order.status || 'unknown'}
                    size="small"
                    sx={styles.statusChip(orderStatusColor(palette, order.status))}
                />
            </TableCell>
            <TableCell sx={styles.cellMuted}>{formatDate(order.created_at)}</TableCell>
        </>
    );

    const renderMovementRow = (movement) => (
        <>
            <TableCell sx={styles.cell}>
                <Typography sx={styles.cellPrimary}>
                    {movement.product_name || 'Unknown product'}
                </Typography>
                <Typography sx={styles.cellSecondary}>Movement #{movement.id}</Typography>
            </TableCell>
            <TableCell sx={styles.cellMuted}>{movement.warehouse_name || '—'}</TableCell>
            <TableCell sx={styles.cellMuted}>{formatDate(movement.created_at)}</TableCell>
            <TableCell sx={styles.cellNumeric}>
                <Box component="span" sx={styles.movement(movementColor(palette, movement.type))}>
                    {movementLabel(movement.type, movement.quantity)}
                </Box>
            </TableCell>
        </>
    );

    return (
        <TenantLayout>
            <Head title="Dashboard" />

            <Box component="header" sx={{ borderBottom: '1px solid', borderColor: 'divider', mb: 3, pb: 3 }}>
                <Box
                    sx={{
                        alignItems: { xs: 'flex-start', sm: 'flex-end' },
                        display: 'flex',
                        flexDirection: { xs: 'column', sm: 'row' },
                        gap: 2,
                        justifyContent: 'space-between',
                    }}
                >
                    <Box sx={{ minWidth: 0 }}>
                        <Typography
                            sx={{
                                color: palette.brand[700],
                                fontSize: 11,
                                fontWeight: 700,
                                letterSpacing: '0.2em',
                                textTransform: 'uppercase',
                            }}
                        >
                            Workspace overview
                        </Typography>
                        <Typography
                            component="h1"
                            variant="h4"
                            sx={{
                                color: 'text.primary',
                                fontSize: { xs: '2rem', md: '2.75rem' },
                                lineHeight: 1.05,
                                mt: 1,
                            }}
                        >
                            Your shop at a glance.
                        </Typography>
                        <Typography sx={{ color: 'text.secondary', fontSize: { xs: 14, sm: 15 }, mt: 1.25 }}>
                            Products, orders and stock in one view.
                        </Typography>
                    </Box>

                    <Box
                        sx={{
                            alignItems: { xs: 'flex-start', sm: 'flex-end' },
                            display: 'flex',
                            flexDirection: 'column',
                            flexShrink: 0,
                            gap: 1.5,
                        }}
                    >
                        {page.props.dashboard_channel && (
                            <Box
                                sx={{
                                    alignItems: 'center',
                                    color: 'text.secondary',
                                    display: 'inline-flex',
                                    gap: 1,
                                }}
                            >
                                <Box
                                    component="span"
                                    className={isRefreshing ? undefined : 'sl-pulse'}
                                    sx={{ bgcolor: palette.brand[500], borderRadius: '50%', height: 6, width: 6 }}
                                />
                                <Typography
                                    aria-live="polite"
                                    sx={{
                                        fontSize: 10,
                                        fontWeight: 700,
                                        letterSpacing: '0.16em',
                                        textTransform: 'uppercase',
                                    }}
                                >
                                    {isRefreshing ? 'Updating…' : 'Live updates'}
                                </Typography>
                            </Box>
                        )}

                        {quickActions.length > 0 && (
                            <Box
                                sx={{
                                    display: 'flex',
                                    flexWrap: 'wrap',
                                    gap: 1,
                                    justifyContent: { xs: 'flex-start', sm: 'flex-end' },
                                }}
                            >
                                {quickActions.map((action) => (
                                    <Button
                                        key={action.label}
                                        component={Link}
                                        href={action.href}
                                        size="small"
                                        variant={action.primary ? 'contained' : 'outlined'}
                                        startIcon={action.icon}
                                        sx={{
                                            borderRadius: '2px',
                                            fontSize: 12,
                                            fontWeight: 600,
                                            px: 1.75,
                                            py: 0.75,
                                            ...(action.primary
                                                ? {
                                                    boxShadow: 'none',
                                                    '&:hover': {
                                                        bgcolor: palette.brand[600],
                                                        boxShadow: 'none',
                                                    },
                                                }
                                                : {
                                                    borderColor: 'divider',
                                                    color: 'text.primary',
                                                    '&:hover': {
                                                        borderColor: palette.brand[500],
                                                        bgcolor: 'transparent',
                                                    },
                                                }),
                                        }}
                                    >
                                        {action.label}
                                    </Button>
                                ))}
                            </Box>
                        )}
                    </Box>
                </Box>
            </Box>

            <Box component="section" aria-label="Key metrics">
                <Box sx={styles.kpiGrid}>
                    {metrics.map((metric) => (
                        <MetricCard key={metric.index} {...metric} styles={styles} />
                    ))}
                </Box>
            </Box>

            {stats.low_stock_count > 0 && (
                <Box
                    sx={{
                        alignItems: 'center',
                        bgcolor: palette.ink.main,
                        border: `1px solid ${alpha(palette.warning.light, 0.35)}`,
                        borderLeft: `3px solid ${palette.warning.light}`,
                        borderRadius: '2px',
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: 1.5,
                        justifyContent: 'space-between',
                        mt: 3,
                        px: 2.5,
                        py: 1.75,
                    }}
                >
                    <Box sx={{ alignItems: 'center', display: 'flex', gap: 1.25, minWidth: 0 }}>
                        <WarningIcon sx={{ color: palette.warning.light, fontSize: 18 }} />
                        <Typography sx={{ color: palette.common.white, fontSize: 13 }}>
                            <Box component="span" sx={{ fontWeight: 700 }}>
                                {stats.low_stock_count}
                            </Box>{' '}
                            {stats.low_stock_count === 1 ? 'product is' : 'products are'} below the reorder point.
                        </Typography>
                    </Box>

                    {productsHref && (
                        <Button
                            component={Link}
                            href={productsHref}
                            size="small"
                            variant="text"
                            sx={{
                                color: palette.brand[300],
                                fontSize: 11,
                                fontWeight: 700,
                                letterSpacing: '0.08em',
                                textTransform: 'uppercase',
                                '&:hover': {
                                    bgcolor: alpha(palette.common.white, 0.06),
                                    color: palette.brand[200],
                                },
                            }}
                        >
                            Review products
                        </Button>
                    )}
                </Box>
            )}

            <Box sx={{ alignItems: 'center', display: 'flex', gap: 2, mb: 2, mt: 4 }}>
                <Typography
                    component="h2"
                    sx={{
                        color: 'text.secondary',
                        fontSize: 11,
                        fontWeight: 700,
                        letterSpacing: '0.2em',
                        textTransform: 'uppercase',
                        whiteSpace: 'nowrap',
                    }}
                >
                    Latest activity
                </Typography>
                <Box sx={{ bgcolor: 'divider', flex: 1, height: '1px' }} />
            </Box>

            <Box sx={{ display: 'grid', gap: 3 }}>
                <LedgerTable
                    index="01"
                    title="Recent orders"
                    ariaLabel="Recent orders"
                    columns={ORDER_COLUMNS}
                    rows={visibleOrders}
                    totalCount={recentOrders.length}
                    rowKey={(order) => order.id}
                    renderRow={renderOrderRow}
                    initialSort={ORDER_SORT}
                    toolbar={orderToolbar}
                    filterRow={orderFilterRow}
                    emptyState={orderEmptyState}
                    fadeKey={orderFadeKey}
                />

                <LedgerTable
                    index="02"
                    title="Recent inventory movements"
                    ariaLabel="Recent inventory movements"
                    actions={movementActions}
                    columns={MOVEMENT_COLUMNS}
                    rows={visibleMovements}
                    totalCount={recentMovements.length}
                    rowKey={(movement) => movement.id}
                    renderRow={renderMovementRow}
                    initialSort={MOVEMENT_SORT}
                    toolbar={movementToolbar}
                    filterRow={movementFilterRow}
                    emptyState={movementEmptyState}
                    fadeKey={movementFadeKey}
                />
            </Box>
        </TenantLayout>
    );
}
