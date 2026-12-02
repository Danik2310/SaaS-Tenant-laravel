import { useEffect } from 'react';
import TenantLayout from '@/Layouts/TenantLayout';
import { Head, router, usePage } from '@inertiajs/react';
import { useMoney } from '@/shared/money';
import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import Grid from '@mui/material/Grid';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Avatar from '@mui/material/Avatar';
import Tooltip from '@mui/material/Tooltip';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Chip from '@mui/material/Chip';
import Skeleton from '@mui/material/Skeleton';
import { alpha, useTheme } from '@mui/material/styles';
import InventoryIcon from '@mui/icons-material/Inventory';
import ShoppingCartIcon from '@mui/icons-material/ShoppingCart';
import PeopleIcon from '@mui/icons-material/People';
import WarningIcon from '@mui/icons-material/Warning';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import TrendingDownIcon from '@mui/icons-material/TrendingDown';

function TrendBadge({ value }) {
    const { palette } = useTheme();
    if (value === 0) return null;
    const isUp = value > 0;
    return (
        <Tooltip title={`${isUp ? 'Up' : 'Down'} ${Math.abs(value)}% vs last month`}>
            <Box component="span" sx={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 0.25,
                fontSize: 11,
                fontWeight: 600,
                color: isUp ? palette.success.main : palette.error.main,
                ml: 1,
            }}>
                {isUp ? <TrendingUpIcon sx={{ fontSize: 14 }} /> : <TrendingDownIcon sx={{ fontSize: 14 }} />}
                {Math.abs(value)}%
            </Box>
        </Tooltip>
    );
}

function StatCard({ title, value, icon, color, trend }) {
    const { palette } = useTheme();
    const textPrimary = palette.mode === 'dark' ? '#e2e8f0' : '#0f172a';
    return (
        <Card sx={{
            height: '100%',
            boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
            borderLeft: `4px solid ${color}`,
            borderRadius: 2,
        }}>
            <CardContent sx={{ display: 'flex', alignItems: 'center', gap: 2, p: 3 }}>
                <Avatar sx={{ bgcolor: `${color}15`, color, width: 48, height: 48 }}>
                    {icon}
                </Avatar>
                <Box>
                    <Typography variant="h4" sx={{ fontWeight: 700, color: textPrimary, lineHeight: 1.2 }}>
                        {value}
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ display: 'flex', alignItems: 'center' }}>
                        {title}
                        {trend !== undefined && <TrendBadge value={trend} />}
                    </Typography>
                </Box>
            </CardContent>
        </Card>
    );
}

function LazyTable({ data, loading, emptyMessage, columns, renderRow }) {
    if (loading) {
        return (
            <Box sx={{ p: 3 }}>
                {[1, 2, 3].map((i) => (
                    <Skeleton key={i} variant="text" sx={{ mb: 1, height: 32 }} />
                ))}
            </Box>
        );
    }

    if (!data || data.length === 0) {
        return (
            <TableRow>
                <TableCell colSpan={columns.length} sx={{ textAlign: 'center', py: 4, color: 'text.secondary' }}>
                    {emptyMessage}
                </TableCell>
            </TableRow>
        );
    }

    return data.map((row) => renderRow(row));
}

export default function Dashboard({ stats, trends, recentOrders, recentMovements }) {
    const page = usePage();
    useEffect(() => {
        const channelName = page.props.dashboard_channel;
        if (!channelName || !window.Echo) return undefined;

        const subscription = window.Echo
            .private(channelName)
            .listen('.dashboard.updated', () => {
                router.reload({
                    only: ['stats', 'trends', 'recentOrders', 'recentMovements'],
                });
            });

        return () => {
            subscription?.stop?.();
            window.Echo.leave(channelName);
        };
    }, [page.props.dashboard_channel]);
    const { formatMoney } = useMoney('tenant');
    const { palette } = useTheme();
    const ordersLoading = page.props.recentOrders === undefined || typeof page.props.recentOrders === 'function';
    const movementsLoading = page.props.recentMovements === undefined || typeof page.props.recentMovements === 'function';
    const textPrimary = palette.mode === 'dark' ? '#e2e8f0' : '#0f172a';
    const inkWhite = palette.common.white;
    const inkMuted = alpha(inkWhite, 0.5);
    const inkDivider = alpha(inkWhite, 0.1);
    const inkRowDivider = alpha(inkWhite, 0.05);
    const inkHover = alpha(inkWhite, 0.03);
    const inkSurface = palette.ink.main;
    const inkHeader = alpha(inkWhite, 0.02);

    const statusChipSx = (color) => ({
        bgcolor: alpha(color, 0.12),
        border: `1px solid ${alpha(color, 0.3)}`,
        color,
        fontWeight: 700,
        height: 24,
        fontSize: 11,
        letterSpacing: '0.08em',
        textTransform: 'uppercase',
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

            <Typography variant="h5" sx={{ fontWeight: 700, color: textPrimary, mb: 3 }}>
                Dashboard
            </Typography>

            <Grid container spacing={2} sx={{ mb: 4 }}>
                <Grid item xs={6} sm={6} md={3} lg={3}>
                    <StatCard title="Active Products" value={stats.active_products} icon={<InventoryIcon />} color={palette.primary.main} trend={trends?.active_products} />
                </Grid>
                <Grid item xs={6} sm={6} md={3} lg={3}>
                    <StatCard title="Total Orders" value={stats.total_orders} icon={<ShoppingCartIcon />} color={palette.success.main} trend={trends?.total_orders} />
                </Grid>
                <Grid item xs={6} sm={6} md={3} lg={3}>
                    <StatCard title="Customers" value={stats.total_customers} icon={<PeopleIcon />} color={palette.warning.main} trend={trends?.total_customers} />
                </Grid>
                <Grid item xs={6} sm={6} md={3} lg={3}>
                    <StatCard title="Low Stock Items" value={stats.low_stock_count} icon={<WarningIcon />} color={palette.error.main} />
                </Grid>
            </Grid>

            <Grid container spacing={3}>
                <Grid item xs={12} sm={12} md={6} lg={6}>
                    <Paper sx={{
                        bgcolor: inkSurface,
                        border: `1px solid ${inkDivider}`,
                        borderRadius: 0.25,
                        boxShadow: 'none',
                    }}>
                        <Box sx={{ bgcolor: inkHeader, borderBottom: `1px solid ${inkDivider}`, px: 2.5, py: 2 }}>
                            <Typography sx={{
                                color: palette.brand[400],
                                fontSize: 12,
                                fontWeight: 700,
                                letterSpacing: '0.2em',
                                textTransform: 'uppercase',
                            }}>
                                Recent Orders
                            </Typography>
                        </Box>
                        <TableContainer
                            role="region"
                            aria-label="Recent orders"
                            tabIndex={0}
                            sx={{
                                overflowX: 'auto',
                                '&:focus-visible': { outline: 'none', boxShadow: `inset 0 0 0 2px ${palette.brand[400]}` },
                            }}
                        >
                            <Table size="small" sx={{ minWidth: 560 }}>
                                <TableHead>
                                    <TableRow sx={{ borderBottom: `1px solid ${inkDivider}` }}>
                                        <TableCell sx={headCellSx}>Customer</TableCell>
                                        <TableCell sx={headCellSx}>Total</TableCell>
                                        <TableCell sx={headCellSx}>Status</TableCell>
                                        <TableCell sx={headCellSx}>Date</TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {ordersLoading ? (
                                        <TableRow>
                                            <TableCell colSpan={4} sx={{ p: 0, border: 'none' }}>
                                                <Box sx={{ p: 2.5 }}>
                                                    {[1, 2, 3].map((i) => (
                                                        <Skeleton key={i} variant="text" sx={{ bgcolor: alpha(inkWhite, 0.08), height: 28, mb: 1 }} />
                                                    ))}
                                                </Box>
                                            </TableCell>
                                        </TableRow>
                                    ) : recentOrders.length === 0 ? (
                                        <TableRow>
                                            <TableCell colSpan={4} sx={{ ...cellSx, color: inkMuted, py: 6, textAlign: 'center' }}>
                                                No orders yet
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
                        </TableContainer>
                    </Paper>
                </Grid>

                <Grid item xs={12} sm={12} md={6} lg={6}>
                    <Paper sx={{
                        bgcolor: inkSurface,
                        border: `1px solid ${inkDivider}`,
                        borderRadius: 0.25,
                        boxShadow: 'none',
                    }}>
                        <Box sx={{ bgcolor: inkHeader, borderBottom: `1px solid ${inkDivider}`, px: 2.5, py: 2 }}>
                            <Typography sx={{
                                color: palette.brand[400],
                                fontSize: 12,
                                fontWeight: 700,
                                letterSpacing: '0.2em',
                                textTransform: 'uppercase',
                            }}>
                                Recent Inventory Movements
                            </Typography>
                        </Box>
                        <TableContainer
                            role="region"
                            aria-label="Recent inventory movements"
                            tabIndex={0}
                            sx={{
                                overflowX: 'auto',
                                '&:focus-visible': { outline: 'none', boxShadow: `inset 0 0 0 2px ${palette.brand[400]}` },
                            }}
                        >
                            <Table size="small" sx={{ minWidth: 560 }}>
                                <TableHead>
                                    <TableRow sx={{ borderBottom: `1px solid ${inkDivider}` }}>
                                        <TableCell sx={headCellSx}>Product</TableCell>
                                        <TableCell sx={headCellSx}>Warehouse</TableCell>
                                        <TableCell sx={headCellSx}>Type</TableCell>
                                        <TableCell sx={headCellSx}>Qty</TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {movementsLoading ? (
                                        <TableRow>
                                            <TableCell colSpan={4} sx={{ p: 0, border: 'none' }}>
                                                <Box sx={{ p: 2.5 }}>
                                                    {[1, 2, 3].map((i) => (
                                                        <Skeleton key={i} variant="text" sx={{ bgcolor: alpha(inkWhite, 0.08), height: 28, mb: 1 }} />
                                                    ))}
                                                </Box>
                                            </TableCell>
                                        </TableRow>
                                    ) : recentMovements.length === 0 ? (
                                        <TableRow>
                                            <TableCell colSpan={4} sx={{ ...cellSx, color: inkMuted, py: 6, textAlign: 'center' }}>
                                                No movements yet
                                            </TableCell>
                                        </TableRow>
                                    ) : recentMovements.map((m) => (
                                        <TableRow key={m.id} sx={rowSx}>
                                            <TableCell sx={{ ...cellSx, fontWeight: 600 }}>{m.product_name}</TableCell>
                                            <TableCell sx={cellSx}>{m.warehouse_name}</TableCell>
                                            <TableCell sx={{ px: 2.5, py: 1.75 }}>
                                                <Chip
                                                    label={m.type}
                                                    size="small"
                                                    sx={statusChipSx(
                                                        m.type === 'in'
                                                            ? palette.success.light
                                                            : m.type === 'out'
                                                                ? palette.brand[400]
                                                                : palette.warning.light,
                                                    )}
                                                />
                                            </TableCell>
                                            <TableCell sx={numericCellSx}>{m.quantity}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </TableContainer>
                    </Paper>
                </Grid>
            </Grid>
        </TenantLayout>
    );
}
