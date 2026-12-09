import { useMemo, useState } from 'react';
import Box from '@mui/material/Box';
import InputBase from '@mui/material/InputBase';
import Paper from '@mui/material/Paper';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import { useTheme } from '@mui/material/styles';
import createLedgerStyles from './ledgerStyles';

function compareValues(a, b) {
    if (typeof a === 'number' && typeof b === 'number') {
        return a - b;
    }

    return String(a ?? '').localeCompare(String(b ?? ''), undefined, {
        numeric: true,
        sensitivity: 'base',
    });
}

/**
 * Dark ledger panel used by the tenant dashboard.
 *
 * The public marketing table is the visual reference: ink surface, 1px
 * hairlines, sortable uppercase headers, a filter bar and a body that
 * cross-fades (via `sl-demo-swap`) when the active filter/sort changes. The
 * component is intentionally not the admin `DataTable`: it has no pagination,
 * row selection or bulk-action machinery.
 */
export default function LedgerTable({
    index,
    title,
    meta,
    actions,
    ariaLabel,
    columns,
    rows,
    rowKey,
    renderRow,
    initialSort,
    toolbar,
    filterRow,
    emptyState,
    totalCount,
    fadeKey,
    minWidth = 640,
}) {
    const { palette } = useTheme();
    const styles = createLedgerStyles(palette);
    const firstSortable = columns.find((column) => column.sortable !== false) ?? columns[0];
    const [sort, setSort] = useState(initialSort ?? { key: firstSortable?.key, dir: 'asc' });

    const toggleSort = (key) => {
        setSort((previous) => (
            previous.key === key
                ? { key, dir: previous.dir === 'asc' ? 'desc' : 'asc' }
                : { key, dir: 'asc' }
        ));
    };

    const sortedRows = useMemo(() => {
        const column = columns.find((candidate) => candidate.key === sort.key);

        if (!column) {
            return rows;
        }

        const direction = sort.dir === 'asc' ? 1 : -1;

        return [...rows].sort((a, b) => {
            const aValue = column.sortValue ? column.sortValue(a) : a[column.key];
            const bValue = column.sortValue ? column.sortValue(b) : b[column.key];

            return compareValues(aValue, bValue) * direction;
        });
    }, [columns, rows, sort]);

    const rowKeyOf = (row, rowIndex) => (rowKey ? rowKey(row, rowIndex) : (row.id ?? rowIndex));
    const resolvedFadeKey = `${fadeKey ?? sortedRows.map((row, rowIndex) => rowKeyOf(row, rowIndex)).join('|')}|${sort.key}|${sort.dir}`;
    const activeColumn = columns.find((column) => column.key === sort.key);
    const caption = `${title}, sorted by ${activeColumn?.label ?? sort.key} ${
        sort.dir === 'asc' ? 'ascending' : 'descending'
    }. ${sortedRows.length} of ${totalCount ?? rows.length} shown.`;

    return (
        <Paper sx={styles.panel}>
            <Box sx={styles.header}>
                <Box sx={{ alignItems: 'baseline', display: 'flex', gap: 1.5, minWidth: 0 }}>
                    <Box component="span" sx={styles.index}>
                        {index}
                    </Box>
                    <Typography component="h3" sx={styles.title}>
                        {title}
                    </Typography>
                </Box>

                <Box sx={{ alignItems: 'center', display: 'flex', flexShrink: 0, gap: 1.5 }}>
                    {meta && <Typography sx={styles.meta}>{meta}</Typography>}
                    {actions}
                </Box>
            </Box>

            {toolbar}
            {filterRow}

            <TableContainer role="region" aria-label={ariaLabel} tabIndex={0} sx={styles.region}>
                <Table size="small" sx={{ ...styles.table, minWidth }}>
                    <caption className="sr-only">{caption}</caption>

                    <TableHead>
                        <TableRow sx={styles.headRow}>
                            {columns.map((column) => {
                                const active = sort.key === column.key;
                                const sortable = column.sortable !== false;

                                return (
                                    <TableCell
                                        key={column.key}
                                        component="th"
                                        scope="col"
                                        aria-sort={
                                            active
                                                ? (sort.dir === 'asc' ? 'ascending' : 'descending')
                                                : undefined
                                        }
                                        sx={{ ...styles.headCell, textAlign: column.align ?? 'left' }}
                                    >
                                        {sortable ? (
                                            <Box
                                                component="button"
                                                type="button"
                                                onClick={() => toggleSort(column.key)}
                                                sx={styles.sortButton(active, column.align)}
                                            >
                                                {column.label}
                                                <Box
                                                    component="span"
                                                    aria-hidden="true"
                                                    sx={{ fontSize: '0.7em', lineHeight: 1 }}
                                                >
                                                    {active ? (sort.dir === 'asc' ? '▲' : '▼') : '↕'}
                                                </Box>
                                            </Box>
                                        ) : (
                                            column.label
                                        )}
                                    </TableCell>
                                );
                            })}
                        </TableRow>
                    </TableHead>

                    <TableBody key={resolvedFadeKey} className="sl-demo-swap">
                        {sortedRows.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={columns.length} sx={styles.emptyCell}>
                                    {emptyState}
                                </TableCell>
                            </TableRow>
                        ) : (
                            sortedRows.map((row, rowIndex) => (
                                <TableRow key={rowKeyOf(row, rowIndex)} sx={styles.row}>
                                    {renderRow(row)}
                                </TableRow>
                            ))
                        )}
                    </TableBody>
                </Table>
            </TableContainer>
        </Paper>
    );
}

export function LedgerToolbar({ children, counter }) {
    const { palette } = useTheme();
    const styles = createLedgerStyles(palette);

    return (
        <Box sx={styles.toolbar}>
            <Box sx={styles.toolbarControls}>{children}</Box>
            {counter && (
                <Typography component="p" aria-live="polite" sx={styles.counter}>
                    {counter}
                </Typography>
            )}
        </Box>
    );
}

export function LedgerFilterRow({ label, children }) {
    const { palette } = useTheme();
    const styles = createLedgerStyles(palette);

    return (
        <Box sx={styles.filterRow}>
            <Typography component="span" sx={styles.filterLabel}>
                {label}
            </Typography>
            {children}
        </Box>
    );
}

export function LedgerFilterChip({ active, onClick, children }) {
    const { palette } = useTheme();
    const styles = createLedgerStyles(palette);

    return (
        <Box
            component="button"
            type="button"
            aria-pressed={active}
            onClick={onClick}
            sx={styles.filterChip(active)}
        >
            {children}
        </Box>
    );
}

export function LedgerSearch({ label, placeholder, value, onChange }) {
    const { palette } = useTheme();
    const styles = createLedgerStyles(palette);

    return (
        <InputBase
            value={value}
            onChange={(event) => onChange(event.target.value)}
            placeholder={placeholder}
            inputProps={{ 'aria-label': label, type: 'search' }}
            sx={styles.search}
        />
    );
}

export function LedgerEmpty({ title, body, action }) {
    const { palette } = useTheme();
    const styles = createLedgerStyles(palette);

    return (
        <Box>
            <Typography component="p" sx={styles.emptyTitle}>
                {title}
            </Typography>
            {body && (
                <Typography component="p" sx={styles.emptyBody}>
                    {body}
                </Typography>
            )}
            {action && <Box sx={{ mt: 1.5 }}>{action}</Box>}
        </Box>
    );
}
