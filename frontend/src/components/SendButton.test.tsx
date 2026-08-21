import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { SendButton } from './SendButton';

describe('SendButton', () => {
  it('shows the Send button once ready (sharp + OCR-reliable) and no unfinished audio result', () => {
    render(<SendButton phase="watching" ready={true} hasAudioResult={false} onSend={() => {}} />);

    expect(screen.getByRole('button', { name: /send/i })).toBeInTheDocument();
  });

  it('hides the Send button when not capturing yet (idle phase)', () => {
    render(<SendButton phase="idle" ready={true} hasAudioResult={false} onSend={() => {}} />);

    expect(screen.queryByRole('button', { name: /send/i })).not.toBeInTheDocument();
  });

  it('hides the Send button while a capture is being read back (processing phase)', () => {
    render(<SendButton phase="processing" ready={true} hasAudioResult={false} onSend={() => {}} />);

    expect(screen.queryByRole('button', { name: /send/i })).not.toBeInTheDocument();
  });

  it('hides the Send button while not ready (blurry, or OCR unreliable), even in watching phase', () => {
    render(<SendButton phase="watching" ready={false} hasAudioResult={false} onSend={() => {}} />);

    expect(screen.queryByRole('button', { name: /send/i })).not.toBeInTheDocument();
  });

  it('hides the Send button while an audio result hasn\'t finished playing, even when ready and even if currently paused', () => {
    render(<SendButton phase="watching" ready={true} hasAudioResult={true} onSend={() => {}} />);

    expect(screen.queryByRole('button', { name: /send/i })).not.toBeInTheDocument();
  });

  it('calls onSend when tapped', () => {
    const onSend = vi.fn();
    render(<SendButton phase="watching" ready={true} hasAudioResult={false} onSend={onSend} />);

    fireEvent.click(screen.getByRole('button', { name: /send/i }));

    expect(onSend).toHaveBeenCalledTimes(1);
  });
});
