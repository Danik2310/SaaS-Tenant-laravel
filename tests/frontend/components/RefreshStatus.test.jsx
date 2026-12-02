import React from 'react';
import { renderWithProviders, screen, waitFor } from '../test-utils';
import RefreshStatus from '@/Components/RefreshStatus';

describe('RefreshStatus', () => {
  it('stays empty while idle', () => {
    renderWithProviders(<RefreshStatus refreshing={false} />);

    expect(screen.queryByText('Updating…')).not.toBeInTheDocument();
    expect(screen.queryByText('Updated')).not.toBeInTheDocument();
  });

  it('shows the updating label and then a brief updated confirmation', async () => {
    const { rerender } = renderWithProviders(
      <RefreshStatus refreshing minVisibleMs={0} updatedMs={80} label="Updating tenants" />
    );

    expect(screen.getByTestId('refresh-status')).toHaveAttribute('data-state', 'updating');
    expect(screen.getByText('Updating tenants')).toBeInTheDocument();

    rerender(
      <RefreshStatus refreshing={false} minVisibleMs={0} updatedMs={80} label="Updating tenants" />
    );

    expect(await screen.findByText('Updated')).toBeInTheDocument();
    expect(screen.getByTestId('refresh-status')).toHaveAttribute('data-state', 'updated');

    await waitFor(() => {
      expect(screen.queryByText('Updated')).not.toBeInTheDocument();
    });
  });
});
