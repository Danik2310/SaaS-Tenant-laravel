import { useEffect, useState } from 'react';
import Drawer from '@mui/material/Drawer';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Chip from '@mui/material/Chip';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import LinearProgress from '@mui/material/LinearProgress';
import CircularProgress from '@mui/material/CircularProgress';
import Alert from '@mui/material/Alert';
import CloseIcon from '@mui/icons-material/Close';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import { fetchTenant } from '@/repositories/TenantRepository';

const SECTION_ORDER = ['Overview', 'Plan & billing', 'Operations', 'Access', 'Danger zone'];

const formatStorage = (kb) => {
    if (!Number.isFinite(kb) || kb <= 0) return '0 MB';
    if (kb >= 1024 * 1024) return `${(kb / (1024 * 1024)).toFixed(1)} GB`;
    if (kb >= 1024) return `${Math.round(kb / 1024)} MB`;
    return `${Math.round(kb)} KB`;
};

const formatDate = (value) => {
    if (!value) return '—';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString();
};

const statusColor = (status) => {
    if (status === 'Active') return 'success';
    if (status === 'Trial') return 'warning';
    if (status === 'Suspended' || status === 'Deleted') return 'error';
    return 'default';
};

function DetailItem({ label, value }) {
    return (
        <Box sx={{ minWidth: 0 }}>
            <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
                {label}
            </Typography>
            <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>
                {value ?? '—'}
            </Typography>
        </Box>
    );
}

function UsageRow({ label, value, displayValue, limit, limitDisplay, percentage }) {
    const over = limit !== null && limit !== undefined && value > limit;
    const pct = Number.isFinite(percentage) ? percentage : 0;

    return (
        <Box data-testid={`tenant-detail-usage-${label.toLowerCase()}`} sx={{ mb: 1.5 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                    {label}
                </Typography>
                <Typography variant="caption" sx={{ fontWeight: 600, color: over ? 'error.main' : 'text.primary' }}>
                    {displayValue}
                    {limitDisplay ? ` / ${limitDisplay}` : ''}
                    {Number.isFinite(percentage) ? ` · ${pct}%` : ''}
                </Typography>
            </Box>
            <LinearProgress
                variant="determinate"
                value={Math.min(Math.max(pct, 0), 100)}
                color={over ? 'error' : 'primary'}
                sx={{ height: 6, borderRadius: 3, bgcolor: 'action.hover' }}
            />
        </Box>
    );
}

export default function TenantDetailDrawer({ tenant, actions = [], onClose }) {
    const [detail, setDetail] = useState(tenant);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);

    useEffect(() => {
        if (!tenant) return undefined;

        let active = true;
        setDetail(tenant);
        setError(null);
        setLoading(true);

        fetchTenant(tenant.id)
            .then(({ data }) => {
                if (active && data?.tenant) setDetail(data.tenant);
            })
            .catch(() => {
                if (active) setError('Could not refresh tenant details. Showing the list snapshot.');
            })
            .finally(() => {
                if (active) setLoading(false);
            });

        return () => {
            active = false;
        };
    }, [tenant?.id]);

    // Keep the drawer in sync when the parent replaces the row snapshot
    // (for example after an optimistic restore) without refetching.
    useEffect(() => {
        if (tenant) setDetail(tenant);
    }, [tenant]);

    if (!tenant) return null;

    const current = detail ?? tenant;
    const usage = current.usage ?? tenant.usage ?? null;
    const groupedActions = SECTION_ORDER
        .map((section) => ({
            section,
            items: actions.filter((action) => (action.section ?? 'Operations') === section),
        }))
        .filter((group) => group.items.length > 0);

    const limits = usage?.limits ?? {};
    const utilization = usage?.utilization ?? {};

    return (
        <Drawer
            anchor="right"
            open={!!tenant}
            onClose={onClose}
            PaperProps={{ sx: { width: { xs: '100%', sm: 460 }, maxWidth: '100%' } }}
        >
            <Box data-testid="tenant-detail-drawer" sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
                <Box sx={{ px: 3, py: 2.5, borderBottom: '1px solid', borderColor: 'divider' }}>
                    <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 1 }}>
                        <Box sx={{ minWidth: 0 }}>
                            <Typography variant="h6" sx={{ fontWeight: 700, color: 'text.primary' }}>
                                {current.name}
                            </Typography>
                            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                                {current.reference_id} {'\u00b7'} {current.domain}
                            </Typography>
                        </Box>
                        <Tooltip title="Close tenant details">
                            <IconButton size="small" aria-label="Close tenant details" onClick={onClose}>
                                <CloseIcon fontSize="small" />
                            </IconButton>
                        </Tooltip>
                    </Box>
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 1.5 }}>
                        <Chip size="small" label={current.status} color={statusColor(current.status)} />
                        {current.owner_email_verified && (
                            <Chip size="small" variant="outlined" color="success" label="Owner verified" />
                        )}
                        {usage?.over_limit && (
                            <Chip
                                size="small"
                                variant="outlined"
                                color="error"
                                icon={<WarningAmberIcon />}
                                label="Over plan limit"
                            />
                        )}
                    </Box>
                </Box>

                <Box sx={{ flex: 1, overflowY: 'auto', px: 3, py: 2.5 }}>
                    {loading && (
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                            <CircularProgress size={16} aria-label="Loading tenant details" />
                            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                                Refreshing details…
                            </Typography>
                        </Box>
                    )}
                    {error && <Alert severity="info" sx={{ mb: 2 }}>{error}</Alert>}

                    <Typography variant="subtitle2" sx={{ fontWeight: 700, color: 'text.primary', mb: 1 }}>
                        Overview
                    </Typography>
                    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5, mb: 3 }}>
                        <DetailItem label="Owner email" value={current.email} />
                        <DetailItem label="Plan" value={current.plan_name ?? 'None'} />
                        <DetailItem label="Trial ends" value={formatDate(current.trial_ends_at)} />
                        <DetailItem label="Created" value={formatDate(current.created_at)} />
                    </Box>

                    <Typography variant="subtitle2" sx={{ fontWeight: 700, color: 'text.primary', mb: 1 }}>
                        Usage vs plan limits
                    </Typography>
                    {usage ? (
                        <Box sx={{ mb: 3 }}>
                            <UsageRow
                                label="Users"
                                value={usage.users_count}
                                displayValue={usage.users_count}
                                limit={limits.users}
                                limitDisplay={limits.users ?? null}
                                percentage={utilization.users}
                            />
                            <UsageRow
                                label="Products"
                                value={usage.products_count}
                                displayValue={usage.products_count}
                                limit={limits.products}
                                limitDisplay={limits.products ?? null}
                                percentage={utilization.products}
                            />
                            <UsageRow
                                label="Storage"
                                value={usage.storage_kb}
                                displayValue={formatStorage(usage.storage_kb)}
                                limit={limits.storage === null || limits.storage === undefined ? null : limits.storage * 1024}
                                limitDisplay={limits.storage === null || limits.storage === undefined ? null : `${limits.storage} MB`}
                                percentage={utilization.storage}
                            />
                            <UsageRow
                                label="Warehouses"
                                value={usage.warehouses_count}
                                displayValue={usage.warehouses_count}
                                limit={limits.warehouses}
                                limitDisplay={limits.warehouses ?? null}
                                percentage={utilization.warehouses}
                            />
                            <UsageRow
                                label="Categories"
                                value={usage.categories_count}
                                displayValue={usage.categories_count}
                                limit={limits.categories}
                                limitDisplay={limits.categories ?? null}
                                percentage={utilization.categories}
                            />
                            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                                Collected {formatDate(usage.collected_at)}
                            </Typography>
                        </Box>
                    ) : (
                        <Typography variant="body2" sx={{ color: 'text.secondary', mb: 3 }}>
                            No usage snapshot collected yet.
                        </Typography>
                    )}

                    {groupedActions.map((group) => (
                        <Box key={group.section} sx={{ mb: 2.5 }}>
                            <Typography variant="subtitle2" sx={{ fontWeight: 700, color: 'text.primary', mb: 1 }}>
                                {group.section}
                            </Typography>
                            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                                {group.items.map((action, index) => (
                                    <Button
                                        key={`${group.section}-${action.label}-${index}`}
                                        variant="outlined"
                                        size="small"
                                        startIcon={action.icon}
                                        disabled={action.disabled}
                                        onClick={() => {
                                            action.onClick?.();
                                            onClose?.();
                                        }}
                                        sx={{ justifyContent: 'flex-start', textTransform: 'none' }}
                                    >
                                        {action.label}
                                    </Button>
                                ))}
                            </Box>
                        </Box>
                    ))}
                </Box>
            </Box>
        </Drawer>
    );
}
