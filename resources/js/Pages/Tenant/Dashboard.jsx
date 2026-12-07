import { useCallback } from 'react';
import TenantLayout from '@/Layouts/TenantLayout';
import { Head, router, usePage } from '@inertiajs/react';
import useDashboardLiveRefresh from '@/hooks/useDashboardLiveRefresh';
import { useMoney } from '@/shared/money';
import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import Grid from '@mui/material/Grid';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Chip from '@mui/material/Chip';
import { alpha, useTheme } from '@mui/material/styles';
import InventoryIcon from '@mui/icons-material/Inventory';
import ShoppingCartIcon from '@mui/icons-material/ShoppingCart';
import PeopleIcon from '@mui/icons-material/People';
import WarningIcon from '@mui/icons-material/Warning';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import TrendingDownIcon from '@mui/icons-material/TrendingDown';

function TrendIndicator({ value }) {
    const { palette } = useTheme();

    if (value === 0) {
        return (
            <Typography component="span" sx={{ fontSize: 12, color: 'text.secondary' }}>
                No change vs last month
            </Typography>
        );
    }

    const isUp = value > 0;
    const color = isUp ? palette.success.main : palette.error.main;

    return (
        <Box
            component="span"
            sx={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 0.5,
                fontSize: 12,
                fontWeight: 700,
                color,
                fontVariantNumeric: 'tabular-nums',
            }}
        >
            {isUp ? <TrendingUpIcon sx={{ fontSize: 15 }} /> : <TrendingDownIcon sx={{ fontSize: 15 }} />}
            {Math.abs(value)}%
            <Box component="span" sx={{ ml: 0.25, color: 'text.secondary', fontWeight: 400 }}>
                vs last month
            </Box>
        </Box>
    );
}

function MetricCell({ index, title, value, icon, trend, note, alert = false }) {
    const { palette } = useTheme();
    const accent = alert ? palette.warning.main : palette.brand[500];
    const valueColor = alert ? palette.warning.dark : palette.text.primary;
    const iconColor = alert ? palette.warning.main : palette.text.disabled;

    return (
        <Box
            sx={{
                bgcolor: 'background.paper',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                minHeight: { xs: 150, md: 170 },
                p: { xs: 2.25, md: 3 },
            }}
        >
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
                <Box
                    component="span"
                    sx={{
                        color: accent,
                        fontSize: 11,
                        fontWeight: 700,
                        letterSpacing: '0.18em',
                        lineHeight: 1,
                        fontVariantNumeric: 'tabular-nums',
                    }}
                >
                    {index}
                </Box>
                <Box sx={{ color: iconColor, display: 'flex' }}>{icon}</Box>
            </Box>

            <Box sx={{ mt: 2 }}>
                <Typography
                    sx={{
                        color: 'text.secondary',
                        fontSize: { xs: 10, md: 11 },
                        fontWeight: 700,
                        letterSpacing: '0.16em',
                        lineHeight: 1.4,
                        textTransform: 'uppercase',
                    }}
                >
                    {title}
                </Typography>
                <Typography
                    component="p"
                    variant="h4"
                    sx={{
                        mt: 1,
                        color: valueColor,
                        fontSize: { xs: '2.25rem', md: '2.75rem' },
                        lineHeight: 1,
                        fontVariantNumeric: 'tabular-nums',
                    }}
                >
                    {value}
                </Typography>
                <Box sx={{ alignItems: 'center', display: 'flex', minHeight: 18, mt: 1.25 }}>
                    {trend !== undefined && trend !== null ? (
                        <TrendIndicator value={trend} />
                    ) : (
                        <Typography
                            component="span"
                            sx={{ color: alert ? palette.warning.dark : 'text.secondary', fontSize: 12 }}
                        >
                            {note ?? 'Current period'}
                        </Typography>
                    )}
                </Box>
            </Box>
        </Box>
    );
}

function RecentPanel({ index, title, count, ariaLabel, children }) {
    const { palette } = useTheme();
    const inkWhite = palette.common.white;
    const inkMuted = alpha(inkWhite, 0.5);
    const inkDivider = alpha(inkWhite, 0.1);

    return (
        <Paper
            sx={{
                bgcolor: palette.ink.main,
                border: `1px solid ${inkDivider}`,
                borderRadius: 0.25,
                boxShadow: 'none',
                height: '100%',
                overflow: 'hidden',
            }}
        >
            <Box
                sx={{
                    alignItems: 'baseline',
                    bgcolor: alpha(inkWhite, 0.02),
                    borderBottom: `1px solid ${inkDivider}`,
                    display: 'flex',
                    gap: 2,
                    justifyContent: 'space-between',
                    px: 2.5,
                    py: 2,
                }}
            >
                <Box sx={{ alignItems: 'baseline', display: 'flex', gap: 1.5, minWidth: 0 }}>
                    <Box
                        component="span"
                        sx={{
                            color: palette.brand[400],
                            fontSize: 11,
                            fontWeight: 700,
                            letterSpacing: '0.18em',
                            lineHeight: 1,
                            fontVariantNumeric: 'tabular-nums',
                        }}
                    >
                        {index}
                    </Box>
                    <Typography
                        component="h3"
                        sx={{
                            color: palette.brand[400],
                            fontSize: 12,
                            fontWeight: 700,
                            letterSpacing: '0.2em',
                            lineHeight: 1.4,
                            textTransform: 'uppercase',
                        }}
                    >
                        {title}
                    </Typography>
                </Box>
                <Typography
                    sx={{
                        color: inkMuted,
                        fontSize: 11,
                        fontVariantNumeric: 'tabular-nums',
                        whiteSpace: 'nowrap',
                    }}
                >
                    {count}
                </Typography>
            </Box>

            <TableContainer
                role="region"
                aria-label={ariaLabel}
                tabIndex={0}
                sx={{
                    overflowX: 'auto',
                    '&:focus-visible': { outline: 'none', boxShadow: `inset 0 0 0 2px ${palette.brand[400]}` },
                }}
            >
                {children}
            </TableContainer>
        </Paper>
    );
}

export default function Dashboard({ stats, trends, recentOrders = [], recentMovements = [] }) {
    const page = usePage();

    const refreshDashboard = useCallback(() => new Promise((resolve) => {
        router.reload({
            only: ['stats', 'trends', 'recentOrders', 'recentMovements'],
            onFinish: () => resolve(),
        });
    }), []);

    useDashboardLiveRefresh(refreshDashboard, {
        enabled: Boolean(page.props.dashboard_channel),
        channel: page.props.dashboard_channel,
        privateChannel: true,
        throttleMs: 2000,
        fallbackMs: null,
    });

    const { formatMoney } = useMoney('tenant');
    const { palette } = useTheme();
    const inkWhite = palette.common.white;
    const inkMuted = alpha(inkWhite, 0.5);
    const inkRowDivider = alpha(inkWhite, 0.05);
    const inkHover = alpha(inkWhite, 0.03);

    const metrics = [
        {
            index: '01',
            title: 'Active products',
            value: stats.active_products,
            icon: <InventoryIcon fontSize="small" />,
            trend: trends?.active_products,
        },
        {
            index: '02',
            title: 'Total orders',
            value: stats.total_orders,
            icon: <ShoppingCartIcon fontSize="small" />,
            trend: trends?.total_orders,
        },
        {
            index: '03',
            title: 'Customers',
            value: stats.total_customers,
            icon: <PeopleIcon fontSize="small" />,
            trend: trends?.total_customers,
        },
        {
            index: '04',
            title: 'Low stock items',
            value: stats.low_stock_count,
            icon: <WarningIcon fontSize="small" />,
            note: stats.low_stock_count > 0 ? 'Needs attention' : 'All clear',
            alert: stats.low_stock_count > 0,
        },
    ];

    const statusChipSx = (color) => ({
        bgcolor: 'transparent',
        border: `1px solid ${alpha(color, 0.5)}`,
        borderRadius: '2px',
        color,
        fontSize: 10,
        fontWeight: 700,
        height: 22,
        letterSpacing: '0.12em',
        textTransform: 'uppercase',
        '& .MuiChip-label': { px: 1 },
    });

    const cellSx = { color: inkWhite, fontSize: 13, px: 2.5, py: 1.75 };
    const mutedCellSx = { ...cellSx, color: inkMuted };
    const numericCellSx = { ...cellSx, fontVariantNumeric: 'tabular-nums' };
    const headCellSx = {
        bgcolor: 'transparent',
        borderBottom: 0,
        color: inkMuted,
        fontSize: 11,
        fontWeight: 700,
        letterSpacing: '0.2em',
        px: 2.5,
        py: 1.5,
        textTransform: 'uppercase',
    };
    const rowSx = {
        '& td': { borderBottom: `1px solid ${inkRowDivider}` },
        '&:last-child td': { borderBottom: 0 },
        '&:hover': { bgcolor: inkHover },
        transition: 'background-color 150ms ease-out',
        '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
    };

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

                    {page.props.dashboard_channel && (
                        <Box
                            sx={{
                                alignItems: 'center',
                                color: 'text.secondary',
                                display: 'inline-flex',
                                flexShrink: 0,
                                gap: 1,
                                pb: { sm: 0.5 },
                            }}
                        >
                            <Box
                                component="span"
                                className="sl-pulse"
                                sx={{ bgcolor: palette.brand[500], borderRadius: '50%', height: 6, width: 6 }}
                            />
                            <Typography
                                sx={{
                                    fontSize: 10,
                                    fontWeight: 700,
                                    letterSpacing: '0.16em',
                                    textTransform: 'uppercase',
                                }}
                            >
                                Live updates
                            </Typography>
                        </Box>
                    )}
                </Box>
            </Box>

            <Box component="section" aria-label="Key metrics">
                <Paper sx={{ bgcolor: 'divider', borderRadius: 0.25, boxShadow: 'none', p: '1px' }}>
                    <Box
                        sx={{
                            display: 'grid',
                            gap: '1px',
                            gridTemplateColumns: {
                                xs: 'repeat(2, minmax(0, 1fr))',
                                md: 'repeat(4, minmax(0, 1fr))',
                            },
                        }}
                    >
                        {metrics.map((metric) => (
                            <MetricCell key={metric.index} {...metric} />
                        ))}
                    </Box>
                </Paper>
            </Box>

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

            <Grid container spacing={3}>
                <Grid item xs={12} md={6}>
                    <RecentPanel
                        index="01"
                        title="Recent orders"
                        count={`${recentOrders.length} shown`}
                        ariaLabel="Recent orders"
                    >
                        <Table size="small" sx={{ minWidth: 560 }}>
                            <TableHead>
                                <TableRow sx={{ borderBottom: `1px solid ${alpha(inkWhite, 0.1)}` }}>
                                    <TableCell sx={headCellSx}>Customer</TableCell>
                                    <TableCell sx={headCellSx}>Total</TableCell>
                                    <TableCell sx={headCellSx}>Status</TableCell>
                                    <TableCell sx={headCellSx}>Date</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {recentOrders.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={4} sx={{ borderBottom: 0, px: 2.5, py: 7, textAlign: 'center' }}>
                                            <Typography sx={{ color: alpha(inkWhite, 0.65), fontSize: 13 }}>No orders yet</Typography>
                                            <Typography sx={{ color: inkMuted, fontSize: 11, mt: 0.5 }}>
                                                New orders will appear here.
                                            </Typography>
                                        </TableCell>
                                    </TableRow>
                                ) : recentOrders.map((order) => (
                                    <TableRow key={order.id} sx={rowSx}>
                                        <TableCell sx={{ ...cellSx, fontWeight: 600 }}>{order.customer_name}</TableCell>
                                        <TableCell sx={numericCellSx}>{formatMoney(order.total)}</TableCell>
                                        <TableCell sx={{ px: 2.5, py: 1.75 }}>
                                            <Chip
                                                label={order.status}
                                                size="small"
                                                sx={statusChipSx(
                                                    order.status === 'paid'
                                                        ? palette.success.light
                                                        : order.status === 'pending'
                                                            ? palette.warning.light
                                                            : palette.error.light,
                                                )}
                                            />
                                        </TableCell>
                                        <TableCell sx={mutedCellSx}>{order.created_at}</TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </RecentPanel>
                </Grid>

                <Grid item xs={12} md={6}>
                    <RecentPanel
                        index="02"
                        title="Recent inventory movements"
                        count={`${recentMovements.length} shown`}
                        ariaLabel="Recent inventory movements"
                    >
                        <Table size="small" sx={{ minWidth: 560 }}>
                            <TableHead>
                                <TableRow sx={{ borderBottom: `1px solid ${alpha(inkWhite, 0.1)}` }}>
                                    <TableCell sx={headCellSx}>Product</TableCell>
                                    <TableCell sx={headCellSx}>Warehouse</TableCell>
                                    <TableCell sx={headCellSx}>Type</TableCell>
                                    <TableCell sx={headCellSx}>Qty</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {recentMovements.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={4} sx={{ borderBottom: 0, px: 2.5, py: 7, textAlign: 'center' }}>
                                            <Typography sx={{ color: alpha(inkWhite, 0.65), fontSize: 13 }}>No movements yet</Typography>
                                            <Typography sx={{ color: inkMuted, fontSize: 11, mt: 0.5 }}>
                                                Stock changes will appear here.
                                            </Typography>
                                        </TableCell>
                                    </TableRow>
                                ) : recentMovements.map((movement) => (
                                    <TableRow key={movement.id} sx={rowSx}>
                                        <TableCell sx={{ ...cellSx, fontWeight: 600 }}>{movement.product_name}</TableCell>
                                        <TableCell sx={cellSx}>{movement.warehouse_name}</TableCell>
                                        <TableCell sx={{ px: 2.5, py: 1.75 }}>
                                            <Chip
                                                label={movement.type}
                                                size="small"
                                                sx={statusChipSx(
                                                    movement.type === 'in'
                                                        ? palette.success.light
                                                        : movement.type === 'out'
                                                            ? palette.brand[400]
                                                            : palette.warning.light,
                                                )}
                                            />
                                        </TableCell>
                                        <TableCell sx={numericCellSx}>{movement.quantity}</TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </RecentPanel>
                </Grid>
            </Grid>
        </TenantLayout>
    );
}
