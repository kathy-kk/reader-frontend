import { useEffect, useRef } from 'react';
import type { ReadingResult } from '../hooks/useReadingSocket';

interface ResultPanelProps {
  result: ReadingResult | null;
  error: string | null;
}

export function ResultPanel({ result, error }: ResultPanelProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  useEffect(() => {
    if (!result?.audio) return;

    const bytes = base64ToBytes(result.audio);
    const blob = new Blob([bytes], { type: `audio/${result.audioFormat ?? 'mpeg'}` });
    const url = URL.createObjectURL(blob);

    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    objectUrlRef.current = url;

    if (audioRef.current) {
      audioRef.current.src = url;
      void audioRef.current.play().catch(() => {
        // Autoplay can be blocked until the user interacts with the page;
        // the <audio controls> element still lets them press play manually.
      });
    }
  }, [result]);

  // Release the last object URL when the panel unmounts.
  useEffect(() => () => {
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
  }, []);

  return (
    <div className="result-panel">
      {error && <p className="result-error">{error}</p>}
      {result && (
        <>
          <p className="result-text">{result.text || 'No text detected in this frame.'}</p>
          {result.audio && <audio ref={audioRef} controls className="result-audio" />}
        </>
      )}
      {!result && !error && <p className="result-hint">Point the camera at some text to begin.</p>}
    </div>
  );
}

function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
