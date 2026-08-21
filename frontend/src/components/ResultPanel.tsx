import { useEffect, useRef } from 'react';
import type { ReadingResult } from '../hooks/useReadingApi';

interface ResultPanelProps {
  result: ReadingResult | null;
  error: string | null;
  /**
   * Fires once the <audio> element finishes playing through to the end.
   * Deliberately *not* play/pause — App.tsx used to track those too, but
   * gating capture on "is it literally playing right now" was flaky (pause
   * fires for buffering/seeking, not just an intentional stop) and kept
   * capture/button state bouncing. `ended` is the one unambiguous signal
   * that reviewing this result is actually done.
   */
  onAudioEnded?: () => void;
}

export function ResultPanel({ result, error, onAudioEnded }: ResultPanelProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (!result?.audioUrl || !audioRef.current) return;

    // Presigned S3 URL — the browser fetches and streams it directly, no
    // decoding needed on our end (the backend used to send raw base64
    // audio bytes inline over the socket, but a paragraph of speech
    // routinely exceeded API Gateway WebSocket's 32KB-per-frame limit).
    audioRef.current.src = result.audioUrl;
    void audioRef.current.play().catch(() => {
      // Autoplay can be blocked until the user interacts with the page;
      // the <audio controls> element still lets them press play manually
      // — onPlay below still fires once they do.
    });
  }, [result]);

  return (
    <div className="result-panel">
      {error && <p className="result-error">{error}</p>}
      {result && (
        <>
          {result.audioUrl && (
            <audio
              ref={audioRef}
              controls
              className="result-audio"
              onEnded={() => onAudioEnded?.()}
            />
          )}
          <p className="result-text">{result.text || 'No text detected in this frame.'}</p>
        </>
      )}
      {!result && !error && <p className="result-hint">Point the camera at some text to begin.</p>}
    </div>
  );
}
