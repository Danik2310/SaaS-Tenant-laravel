import React from 'react';
import { renderWithProviders, screen } from '../test-utils';
import AnimatedValue from '@/Components/AnimatedValue';

describe('AnimatedValue', () => {
  it('renders and updates the value without losing the text', () => {
    const { rerender } = renderWithProviders(<AnimatedValue value={12} />);

    expect(screen.getByText('12')).toBeInTheDocument();

    rerender(<AnimatedValue value={13} />);

    expect(screen.getByText('13')).toBeInTheDocument();
    expect(screen.queryByText('12')).not.toBeInTheDocument();
  });
});
