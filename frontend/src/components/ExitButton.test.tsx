import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ExitButton } from './ExitButton';

describe('ExitButton', () => {
  it('is hidden before capture has started (idle phase)', () => {
    render(<ExitButton phase="idle" onExit={() => {}} />);

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows while capturing (watching phase)', () => {
    render(<ExitButton phase="watching" onExit={() => {}} />);

    expect(screen.getByRole('button', { name: 'Exit' })).toBeInTheDocument();
  });

  it('hides while a capture is being read back (processing phase)', () => {
    render(<ExitButton phase="processing" onExit={() => {}} />);

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('calls onExit when tapped', () => {
    const onExit = vi.fn();
    render(<ExitButton phase="watching" onExit={onExit} />);

    fireEvent.click(screen.getByRole('button', { name: 'Exit' }));

    expect(onExit).toHaveBeenCalledTimes(1);
  });
});
