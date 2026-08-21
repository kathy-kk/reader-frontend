import { describe, expect, it, vi } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import { ResultPanel } from './ResultPanel';

describe('ResultPanel', () => {
  const result = { text: 'Hello world', audioUrl: 'https://example.com/audio.mp3' };

  it('notifies the parent once audio finishes playing (ended)', () => {
    const onAudioEnded = vi.fn();
    render(<ResultPanel result={result} error={null} onAudioEnded={onAudioEnded} />);

    const audio = document.querySelector('audio')!;

    fireEvent.ended(audio);
    expect(onAudioEnded).toHaveBeenCalledTimes(1);
  });

  it('does not notify the parent on play/pause — only ended counts as "done reviewing"', () => {
    const onAudioEnded = vi.fn();
    render(<ResultPanel result={result} error={null} onAudioEnded={onAudioEnded} />);

    const audio = document.querySelector('audio')!;

    fireEvent.play(audio);
    fireEvent.pause(audio);
    fireEvent.play(audio);

    expect(onAudioEnded).not.toHaveBeenCalled();
  });

  it('does not render an <audio> element when there is no audioUrl', () => {
    render(<ResultPanel result={{ text: 'No text detected', audioUrl: null }} error={null} />);

    expect(document.querySelector('audio')).toBeNull();
  });
});
