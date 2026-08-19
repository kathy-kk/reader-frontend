import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CaptureToggleButton } from './CaptureToggleButton';

describe('CaptureToggleButton', () => {
  it('shows "Start reading" before capture has started (idle phase)', () => {
    render(<CaptureToggleButton phase="idle" capturing={false} hasResult={false} onToggle={() => {}} />);

    expect(screen.getByRole('button', { name: 'Start reading' })).toBeInTheDocument();
  });

  it('shows "Stop" while capturing with no result displayed yet', () => {
    render(<CaptureToggleButton phase="watching" capturing={true} hasResult={false} onToggle={() => {}} />);

    expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument();
  });

  it('shows "Next page" once a result is being displayed', () => {
    render(<CaptureToggleButton phase="watching" capturing={true} hasResult={true} onToggle={() => {}} />);

    expect(screen.getByRole('button', { name: 'Next page' })).toBeInTheDocument();
  });

  it('hides the button while a capture is being read back (processing phase)', () => {
    render(<CaptureToggleButton phase="processing" capturing={true} hasResult={true} onToggle={() => {}} />);

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('calls onToggle when tapped', () => {
    const onToggle = vi.fn();
    render(<CaptureToggleButton phase="watching" capturing={true} hasResult={true} onToggle={onToggle} />);

    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));

    expect(onToggle).toHaveBeenCalledTimes(1);
  });
});
