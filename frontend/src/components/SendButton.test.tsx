import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { SendButton } from './SendButton';

describe('SendButton', () => {
  it('shows the Send button once ready (sharp + OCR-reliable) and no audio playing', () => {
    render(<SendButton phase="watching" ready={true} playingAudio={false} onSend={() => {}} />);

    expect(screen.getByRole('button', { name: /send/i })).toBeInTheDocument();
  });

  it('hides the Send button when not capturing yet (idle phase)', () => {
    render(<SendButton phase="idle" ready={true} playingAudio={false} onSend={() => {}} />);

    expect(screen.queryByRole('button', { name: /send/i })).not.toBeInTheDocument();
  });

  it('hides the Send button while a capture is being read back (processing phase)', () => {
    render(<SendButton phase="processing" ready={true} playingAudio={false} onSend={() => {}} />);

    expect(screen.queryByRole('button', { name: /send/i })).not.toBeInTheDocument();
  });

  it('hides the Send button while not ready (blurry, or OCR unreliable), even in watching phase', () => {
    render(<SendButton phase="watching" ready={false} playingAudio={false} onSend={() => {}} />);

    expect(screen.queryByRole('button', { name: /send/i })).not.toBeInTheDocument();
  });

  it('hides the Send button while the previous result\'s audio is playing, even when ready', () => {
    render(<SendButton phase="watching" ready={true} playingAudio={true} onSend={() => {}} />);

    expect(screen.queryByRole('button', { name: /send/i })).not.toBeInTheDocument();
  });

  it('calls onSend when tapped', () => {
    const onSend = vi.fn();
    render(<SendButton phase="watching" ready={true} playingAudio={false} onSend={onSend} />);

    fireEvent.click(screen.getByRole('button', { name: /send/i }));

    expect(onSend).toHaveBeenCalledTimes(1);
  });
});
