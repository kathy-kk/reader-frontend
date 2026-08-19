import { useCallback, useState } from 'react';

export interface ReadingResult {
  text: string;
  audioUrl: string | null; // presigned S3 URL, or null when no text was detected
}

interface ApiResponse {
  text?: string;
  audioUrl?: string | null;
  error?: string;
}

/**
 * Talks to the reading backend's textExtract REST API: POSTs a captured
 * frame and gets back `{text, audioUrl}` (or `{error}`) synchronously in
 * the same request/response — no persistent connection, no push-back
 * plumbing, no per-frame message-size limit to work around (API Gateway +
 * Lambda's synchronous payload limit is ~6MB, plenty of headroom).
 */
export function useReadingApi(baseApiUrl: string) {
  const [lastResult, setLastResult] = useState<ReadingResult | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);

  const sendFrame = useCallback(async (imageBase64: string): Promise<boolean> => {
    if (!baseApiUrl) {
      setLastError('Missing API URL — set VITE_EXTRACT_API_URL.');
      return false;
    }

    try {
      console.debug('[useReadingApi] sending frame', { bytes: imageBase64.length });
      const response = await fetch(`${baseApiUrl.replace(/\/$/, '')}/api/v1/extract`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: imageBase64 }),
      });

      const data: ApiResponse = await response.json();

      if (!response.ok) {
        console.warn('[useReadingApi] request failed', { status: response.status, data });
        setLastError(data.error ?? `Request failed with status ${response.status}`);
        return false;
      }

      setLastResult({ text: data.text ?? '', audioUrl: data.audioUrl ?? null });
      setLastError(null);
      return true;
    } catch (err) {
      console.error('[useReadingApi] network error', err);
      setLastError(err instanceof Error ? err.message : 'Network error contacting the reading API');
      return false;
    }
  }, [baseApiUrl]);

  // Clears the displayed result/error. Used to fully reset to the initial
  // state — clearing lastResult also unmounts ResultPanel's <audio>
  // element, which is the idiomatic way to actually stop playback rather
  // than reaching into it with a ref.
  const reset = useCallback(() => {
    setLastResult(null);
    setLastError(null);
  }, []);

  return { lastResult, lastError, sendFrame, reset };
}
