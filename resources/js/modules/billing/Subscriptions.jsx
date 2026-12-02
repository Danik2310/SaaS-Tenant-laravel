import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { MaterialReactTable } from 'material-react-table';
import api from '@/services/api';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import Chip from '@mui/material/Chip';
import Tooltip from '@mui/material/Tooltip';
import LinearProgress from '@mui/material/LinearProgress';
import InboxIcon from '@mui/icons-material/Inbox';
import VisibilityIcon from '@mui/icons-material/Visibility';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import { toast } from 'sonner';
import { useMoney } from '@/shared/money';
import PaymentHistoryDialog from './components/PaymentHistoryDialog';
import { tableMotionSx, tableHeadCellSx, tableRowSx, iconButtonMotionSx as iconButtonSx } from '@/Components/tableMotion';
import RefreshStatus from '@/Components/RefreshStatus';

const STATUS_OPTIONS = [
    { text: 'Active', value: 'active' },
    { text: 'Pending', value: 'pending' },
    { text: 'Cancelled', value: 'cancelled' },
    { text: 'Expired', value: 'expired' },
];

const TENANT_STATUS_STYLES = {
    Active:    { bgcolor: 'action.hover', color: 'primary.dark', border: '1px solid', borderColor: 'primary.light' },
    Suspended: { bgcolor: 'error.main', color: 'error.contrastText' },
    Trial:     { bgcolor: 'warning.main', color: 'warning.contrastText' },
    Cancelled: { bgcolor: 'background.default', color: 'text.secondary' },
    Deleted:   { bgcolor: 'background.default', color: 'text.secondary', fontStyle: 'italic' },
};

function formatPeriod(value) {
    if (!value) return '\u2014';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
}

function TenantCell({ cell, row }) {
    const name = cell.getValue();
    const status = row.original.tenant_actual_status;

    if (!status) {
        return (
            <Typography variant="body2" sx={{ color: 'text.disabled', fontSize: 13 }}>
                {name || '\u2014'}
            </Typography>
        );
    }

    if (status === 'Deleted') {
        return (
            <Tooltip title="Tenant deleted — click View to restore">
                <Chip
                    label={`${name || 'Unknown'} \u2014 Deleted`}
                    size="small"
                    sx={{ fontWeight: 600, ...TENANT_STATUS_STYLES.Deleted }}
                />
            </Tooltip>
        );
    }

    return (
        <Tooltip title={status === 'Trial' ? 'Tenant is on trial - temporary full access' : `Tenant is ${status}`}>
            <Chip label={name} size="small" sx={{ fontWeight: 600, ...TENANT_STATUS_STYLES[status] }} />
        </Tooltip>
    );
}

export default function Subscriptions({ initialSearch = '', onViewTenant, refreshToken = 0 }) {
    const [data, setData] = useState([]);
    const dataRef = useRef(data);
    dataRef.current = data;
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [total, setTotal] = useState(0);
    const [error, setError] = useState(null);
    const { formatMoney } = useMoney();

    const [plans, setPlans] = useState([]);

    const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: 5 });
    const [globalFilter, setGlobalFilter] = useState(initialSearch);
    const [columnFilters, setColumnFilters] = useState([]);
    const [sorting, setSorting] = useState([]);

    const [paymentDialog, setPaymentDialog] = useState({ open: false, subscription: null });

    useEffect(() => {
        api.get('/admin/api/plans-list').then(r => setPlans(r.data.plans ?? [])).catch(() => {});
    }, []);

    const fetchSubscriptions = useCallback(async ({ silent = false } = {}) => {
        const showSkeleton = dataRef.current.length === 0;
        if (!silent || showSkeleton) {
            setLoading(true);
        } else {
            setRefreshing(true);
        }
        setError(null);
        try {
            const params = new URLSearchParams();
            params.set('page', pagination.pageIndex + 1);
            params.set('per_page', pagination.pageSize);

            if (globalFilter) params.set('search', globalFilter);

            columnFilters.forEach(f => {
                if (f.id === 'status' && f.value) {
                    params.set('status', f.value);
                }
                if (f.id === 'plan_name' && f.value) {
                    params.set('plan_name', f.value);
                }
                if (f.id === 'tenant_name' && f.value) {
                    params.set('tenant_name', f.value);
                }
            });

            const sortMapping = {
                'tenant_name': 'tenant_name',
                'plan_name': 'plan_name',
                'status': 'status',
                'created_at': 'created_at',
            };
            if (sorting.length > 0) {
                const sortField = sortMapping[sorting[0].id] || 'created_at';
                params.set('sort', sortField);
                params.set('order', sorting[0].desc ? 'desc' : 'asc');
            }

            const response = await api.get(`/admin/api/subscriptions?${params}`);
            setData(response.data.subscriptions);
            setTotal(response.data.total);
        } catch (err) {
            const message = 'Failed to fetch subscriptions';
            toast.error(message);
            if (!silent || dataRef.current.length === 0) {
                setError(message);
            }
        } finally {
            if (!silent || showSkeleton) {
                setLoading(false);
            } else {
                setRefreshing(false);
            }
        }
    }, [pagination, globalFilter, columnFilters, sorting]);

    const fetchSubscriptionsRef = useRef(fetchSubscriptions);
    fetchSubscriptionsRef.current = fetchSubscriptions;

    useEffect(() => {
        fetchSubscriptions();
    }, [fetchSubscriptions]);

    useEffect(() => {
        if (!refreshToken) return;
        fetchSubscriptionsRef.current({ silent: true });
    }, [refreshToken]);

    const columns = useMemo(() => [
        {
            accessorKey: 'tenant_name',
            header: 'Tenant',
            size: 180,
            Cell: TenantCell,
        },
        {
            accessorKey: 'plan_name',
            header: 'Plan',
            filterVariant: 'select',
            filterSelectOptions: plans.map(p => ({ text: p.name, value: p.name })),
            Cell: ({ cell }) => {
                const val = cell.getValue();
                return val ? (
                    <Typography variant="body2" sx={{ fontWeight: 600, fontSize: 13, color: 'primary.dark' }}>
                        {val}
                    </Typography>
                ) : (
                    <Typography variant="body2" sx={{ color: 'text.disabled', fontSize: 13 }}>No Plan</Typography>
                );
            },
        },
        {
            accessorKey: 'plan_price',
            header: 'Price',
            enableColumnFilter: false,
            enableSorting: false,
            Cell: ({ cell }) => {
                const price = cell.getValue();
                return (
                    <Typography variant="body2" sx={{ fontWeight: 600, fontSize: 13, color: 'success.dark' }}>
                        {formatMoney(price)}
                    </Typography>
                );
            },
        },
        {
            accessorKey: 'status',
            header: 'Status',
            filterVariant: 'select',
            filterSelectOptions: STATUS_OPTIONS,
            Cell: ({ cell }) => {
                const status = cell.getValue();
                const styles = {
                    active:    { bgcolor: 'success.main', color: 'success.contrastText' },
                    pending:   { bgcolor: 'warning.main', color: 'warning.contrastText' },
                    cancelled: { bgcolor: 'error.main', color: 'error.contrastText' },
                    expired:   { bgcolor: 'background.default', color: 'text.secondary' },
                };
                const s = styles[status] || styles.expired;
                return (
                    <Tooltip title={`Status: ${status}`}>
                        <Chip
                            label={status}
                            size="small"
                            sx={{ fontWeight: 600, textTransform: 'capitalize', ...s }}
                        />
                    </Tooltip>
                );
            },
        },
        {
            accessorKey: 'starts_at',
            header: 'Period',
            enableColumnFilter: false,
            enableSorting: false,
            Cell: ({ row }) => {
                const starts = row.original.starts_at;
                const ends = row.original.ends_at;
                const duration = row.original.duration_days;
                if (!starts) {
                    return (
                        <Typography variant="body2" sx={{ color: 'text.disabled', fontSize: 13 }}>
                            {'\u2014'}
                        </Typography>
                    );
                }
                return (
                    <Box>
                        <Typography variant="body2" sx={{ color: 'text.primary', fontSize: 13 }}>
                            {formatPeriod(starts)} {'\u2192'} {ends ? formatPeriod(ends) : 'Present'}
                        </Typography>
                        {duration !== null && duration !== undefined && (
                            <Typography variant="caption" sx={{ color: 'text.disabled', fontSize: 11 }}>
                                {duration}d
                            </Typography>
                        )}
                    </Box>
                );
            },
        },
        {
            accessorKey: 'created_at',
            header: 'Created',
            enableColumnFilter: false,
            Cell: ({ cell }) => (
                <Typography variant="body2" sx={{ color: 'text.secondary', fontSize: 13 }}>
                    {cell.getValue() ? new Date(cell.getValue()).toLocaleDateString() : '\u2014'}
                </Typography>
            ),
        },
    ], [plans]);

    return (
        <Box aria-busy={refreshing}>
            <Box sx={{ mb: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 600, color: 'text.primary' }}>
                    Subscriptions
                </Typography>
                <RefreshStatus refreshing={refreshing} label="Updating subscriptions" />
            </Box>

            <Box sx={{ height: 2, mb: 1 }}>
                {refreshing && <LinearProgress aria-label="Refreshing subscriptions" sx={{ height: 2 }} />}
            </Box>

            {error ? (
                <Box sx={{ p: 2, textAlign: 'center' }}>
                    <Typography color="error">{error}</Typography>
                    <Button variant="outlined" size="small" sx={{ mt: 1 }} onClick={fetchSubscriptions}>
                        Retry
                    </Button>
                </Box>
            ) : (
                <MaterialReactTable
                    columns={columns}
                    data={data}
                    rowCount={total}
                    state={{
                        isLoading: loading,
                        pagination,
                        globalFilter,
                        columnFilters,
                        sorting,
                    }}
                    onPaginationChange={setPagination}
                    onGlobalFilterChange={setGlobalFilter}
                    onColumnFiltersChange={setColumnFilters}
                    onSortingChange={setSorting}
                    enableGlobalFilter
                    enableColumnFilters
                    enableSorting
                    enableRowActions
                    manualFiltering
                    manualPagination
                    manualSorting
                    positionGlobalFilter="left"
                    renderEmptyRowsFallback={() => (
                        <Box sx={{ textAlign: 'center', py: 6 }}>
                            <InboxIcon sx={{ fontSize: 48, color: 'text.disabled', mb: 1 }} />
                            <Typography variant="body1" sx={{ fontWeight: 600, color: 'text.secondary' }}>
                                No subscriptions found.
                            </Typography>
                        </Box>
                    )}
                    renderRowActions={({ row }) => {
                        const sub = row.original;
                        const canView = sub.tenant_actual_status !== null;
                        return (
                            <Box sx={{ display: 'flex', gap: '0.25rem', alignItems: 'center' }}>
                                <Tooltip title={canView ? (sub.tenant_actual_status === 'Deleted' ? 'View & Restore Tenant' : 'View Tenant') : 'Tenant unavailable'}>
                                    <Box
                                        component="button"
                                        data-testid="view-tenant-btn"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            if (canView && onViewTenant) onViewTenant(sub.tenant_id, sub.tenant_name);
                                        }}
                                        disabled={!canView}
                                        sx={{
                                            ...iconButtonSx,
                                            color: canView ? 'primary.dark' : 'text.disabled',
                                            cursor: canView ? 'pointer' : 'default',
                                        }}
                                    >
                                        <VisibilityIcon fontSize="small" />
                                    </Box>
                                </Tooltip>
                                <Tooltip title="Payment History">
                                    <Box
                                        component="button"
                                        data-testid="payment-history-btn"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setPaymentDialog({ open: true, subscription: sub });
                                        }}
                                        sx={iconButtonSx}
                                    >
                                        <ReceiptLongIcon fontSize="small" />
                                    </Box>
                                </Tooltip>
                            </Box>
                        );
                    }}
                    muiTablePaperProps={{ elevation: 0, sx: { borderRadius: 2, border: '1px solid', borderColor: 'divider', boxShadow: 'none', ...tableMotionSx } }}
                    muiTableHeadCellProps={{ sx: tableHeadCellSx }}
                    muiTableBodyRowProps={{ sx: tableRowSx }}
                    initialState={{ density: 'compact' }}
                    localization={{ toolbarSearchPlaceholder: 'Search by plan or tenant...' }}
                />
            )}

            <PaymentHistoryDialog
                open={paymentDialog.open}
                subscription={paymentDialog.subscription}
                onClose={() => setPaymentDialog({ open: false, subscription: null })}
            />
        </Box>
    );
}

