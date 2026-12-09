import { describe, expect, test } from 'vitest';
import React from 'react';
import TableCell from '@mui/material/TableCell';
import { fireEvent, renderWithProviders, screen, within } from '../test-utils';
import LedgerTable, {
    LedgerEmpty,
    LedgerFilterChip,
    LedgerFilterRow,
    LedgerToolbar,
} from '@/Components/Tenant/LedgerTable';

const columns = [
    { key: 'name', label: 'Name', align: 'left' },
    { key: 'quantity', label: 'Quantity', align: 'right' },
];

const rows = [
    { id: 1, name: 'Beta', quantity: 2 },
    { id: 2, name: 'Alpha', quantity: 5 },
];

const renderTable = (overrides = {}) =>
    renderWithProviders(
        <LedgerTable
            index="01"
            title="Test ledger"
            ariaLabel="Test ledger"
            columns={columns}
            rows={rows}
            rowKey={(row) => row.id}
            renderRow={(row) => (
                <>
                    <TableCell>{row.name}</TableCell>
                    <TableCell>{row.quantity}</TableCell>
                </>
            )}
            initialSort={{ key: 'name', dir: 'asc' }}
            totalCount={rows.length}
            {...overrides}
        />,
    );

const table = () => screen.getByRole('table');

const bodyRows = () => within(table()).getAllByRole('row').slice(1);

const names = () =>
    bodyRows().map((row) => within(row).getAllByRole('cell')[0].textContent);

const header = (name) => within(table()).getByRole('columnheader', { name });

describe('LedgerTable', () => {
    test('renders rows in the initial sort order and exposes a caption', () => {
        renderTable();

        expect(names()).toEqual(['Alpha', 'Beta']);
        expect(within(table()).getByText(/sorted by Name ascending/)).toBeInTheDocument();
    });

    test('toggles sort direction and marks only the active column', () => {
        renderTable();

        expect(header('Name')).toHaveAttribute('aria-sort', 'ascending');
        expect(header('Quantity')).not.toHaveAttribute('aria-sort');

        fireEvent.click(screen.getByRole('button', { name: 'Quantity' }));
        expect(header('Quantity')).toHaveAttribute('aria-sort', 'ascending');
        expect(header('Name')).not.toHaveAttribute('aria-sort');
        expect(names()).toEqual(['Beta', 'Alpha']);

        fireEvent.click(screen.getByRole('button', { name: 'Quantity' }));
        expect(header('Quantity')).toHaveAttribute('aria-sort', 'descending');
        expect(names()).toEqual(['Alpha', 'Beta']);
    });

    test('renders toolbar filters and a live counter', () => {
        renderTable({
            toolbar: (
                <LedgerToolbar counter="2 of 2 rows">
                    <span>controls</span>
                </LedgerToolbar>
            ),
            filterRow: (
                <LedgerFilterRow label="Status">
                    <LedgerFilterChip active onClick={() => {}}>
                        All
                    </LedgerFilterChip>
                    <LedgerFilterChip active={false} onClick={() => {}}>
                        Paid
                    </LedgerFilterChip>
                </LedgerFilterRow>
            ),
        });

        expect(screen.getByText('2 of 2 rows')).toHaveAttribute('aria-live', 'polite');
        expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByRole('button', { name: 'Paid' })).toHaveAttribute('aria-pressed', 'false');
    });

    test('renders the empty state across every column', () => {
        renderTable({
            rows: [],
            emptyState: (
                <LedgerEmpty
                    title="Nothing here"
                    body="Try again."
                    action={<button type="button">Reset</button>}
                />
            ),
        });

        expect(screen.getByText('Nothing here')).toBeInTheDocument();
        expect(screen.getByText('Try again.')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Reset' })).toBeInTheDocument();

        const emptyRow = within(table()).getAllByRole('row')[1];
        expect(within(emptyRow).getAllByRole('cell')[0]).toHaveAttribute('colspan', '2');
    });

    test('exposes the table body as a keyboard reachable region', () => {
        renderTable();

        expect(screen.getByRole('region', { name: 'Test ledger' })).toHaveAttribute('tabindex', '0');
    });

    test('does not mutate the source rows when sorting', () => {
        renderTable();

        fireEvent.click(screen.getByRole('button', { name: 'Quantity' }));

        expect(rows.map((row) => row.name)).toEqual(['Beta', 'Alpha']);
    });
});
