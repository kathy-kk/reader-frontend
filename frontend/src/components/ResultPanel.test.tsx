import { describe, expect, it, vi } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import { ResultPanel } from './ResultPanel';

describe('ResultPanel', () => {
  const result = { text: 'Hello world', audioUrl: 'https://example.com/audio.mp3' };

  it('notifies the parent when audio starts and stops playing', () => {
    const onAudioPlayingChange = vi.fn();
    render(<ResultPanel result={result} error={null} onAudioPlayingChange={onAudioPlayingChange} />);

    const audio = document.querySelector('audio')!;

    fireEvent.play(audio);
    expect(onAudioPlayingChange).toHaveBeenLastCalledWith(true);

    fireEvent.pause(audio);
    expect(onAudioPlayingChange).toHaveBeenLastCalledWith(false);

    fireEvent.play(audio);
    fireEvent.ended(audio);
    expect(onAudioPlayingChange).toHaveBeenLastCalledWith(false);
  });

  it('does not render an <audio> element when there is no audioUrl', () => {
    render(<ResultPanel result={{ text: 'No text detected', audioUrl: null }} error={null} />);

    expect(document.querySelector('audio')).toBeNull();
  });
});
