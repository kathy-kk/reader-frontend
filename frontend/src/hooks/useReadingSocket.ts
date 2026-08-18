import { useCallback, useEffect, useRef, useState } from 'react';

export type SocketStatus = 'connecting' | 'open' | 'closed' | 'error';

export interface ReadingResult {
  text: string;
  audio: string | null; // base64-encoded audio, or null when no text was detected
  audioFormat?: string;
  receivedAt: number;
}

interface ServerMessage {
  type: 'result' | 'error';
  text?: string;
  audio?: string | null;
  audioFormat?: string;
  message?: string;
}

/**
 * Owns the WebSocket connection to the reading backend's textExtract API.
 * Sends `{action:"extractFrame", image}` and surfaces the pushed-back
 * `{type:"result", text, audio}` / `{type:"error", message}` messages.
 */
export function useReadingSocket(url: string) {
  const wsRef = useRef<WebSocket | null>(null);
  const [status, setStatus] = useState<SocketStatus>('connecting');
  const [lastResult, setLastResult] = useState<ReadingResult | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);

  useEffect(() => {
    if (!url) return;

    const ws = new WebSocket(url);
    wsRef.current = ws;
    setStatus('connecting');

    ws.onopen = () => setStatus('open');
    ws.onclose = () => setStatus('closed');
    ws.onerror = () => setStatus('error');
    ws.onmessage = (event) => {
      try {
        const msg: ServerMessage = JSON.parse(event.data);
        if (msg.type === 'result') {
          setLastResult({
            text: msg.text ?? '',
            audio: msg.audio ?? null,
            audioFormat: msg.audioFormat,
            receivedAt: Date.now(),
          });
          setLastError(null);
        } else if (msg.type === 'error') {
          setLastError(msg.message ?? 'Unknown server error');
        }
      } catch {
        setLastError('Received a malformed message from the server');
      }
    };

    return () => ws.close();
  }, [url]);

  const sendFrame = useCallback((imageBase64: string) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    ws.send(JSON.stringify({ action: 'extractFrame', image: imageBase64 }));
    return true;
  }, []);

  return { status, lastResult, lastError, sendFrame };
}
