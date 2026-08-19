import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CaptureToggleButton } from './CaptureToggleButton';

describe('CaptureToggleButton', () => {
  it('shows "Start reading" before capture has started (idle phase)', () => {
    render(<CaptureToggleButton phase="idle" capturing={false} isFocused={false} onToggle={() => {}} />);

    expect(screen.getByRole('button', { name: 'Start reading' })).toBeInTheDocument();
  });

  it('shows "Stop" while capturing but not yet focused (yellow hint)', () => {
    render(<CaptureToggleButton phase="watching" capturing={true} isFocused={false} onToggle={() => {}} />);

    expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument();
  });

  it('shows "Next page" while capturing and focused (green hint)', () => {
    render(<CaptureToggleButton phase="watching" capturing={true} isFocused={true} onToggle={() => {}} />);

    expect(screen.getByRole('button', { name: 'Next page' })).toBeInTheDocument();
  });

  it('hides the button while a capture is being read back (processing phase)', () => {
    render(<CaptureToggleButton phase="processing" capturing={true} isFocused={true} onToggle={() => {}} />);

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('calls onToggle when tapped', () => {
    const onToggle = vi.fn();
    render(<CaptureToggleButton phase="watching" capturing={true} isFocused={true} onToggle={onToggle} />);

    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));

    expect(onToggle).toHaveBeenCalledTimes(1);
  });
});
