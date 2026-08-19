import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CaptureToggleButton } from './CaptureToggleButton';

describe('CaptureToggleButton', () => {
  it('shows "Start reading" before capture has started', () => {
    render(<CaptureToggleButton capturing={false} onToggle={() => {}} />);

    expect(screen.getByRole('button', { name: 'Start reading' })).toBeInTheDocument();
  });

  it('is hidden for the rest of the session once capturing starts', () => {
    render(<CaptureToggleButton capturing={true} onToggle={() => {}} />);

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('calls onToggle when tapped', () => {
    const onToggle = vi.fn();
    render(<CaptureToggleButton capturing={false} onToggle={onToggle} />);

    fireEvent.click(screen.getByRole('button', { name: 'Start reading' }));

    expect(onToggle).toHaveBeenCalledTimes(1);
  });
});
