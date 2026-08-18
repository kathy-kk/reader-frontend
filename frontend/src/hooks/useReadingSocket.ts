import { useCallback, useEffect, useRef, useState } from 'react';
import { MAX_FRAME_PAYLOAD_BYTES } from '../lib/captureFrame';

export type SocketStatus = 'connecting' | 'open' | 'closed' | 'error';

export interface ReadingResult {
  text: string;
  // Presigned S3 URL for the synthesized audio, or null when no text was
  // detected. Not raw audio bytes: a paragraph of speech, base64-encoded,
  // would blow past API Gateway WebSocket's 32KB-per-frame limit on the
  // backend's postToConnection push, so the backend uploads it to S3 and
  // sends back a URL instead.
  audioUrl: string | null;
  receivedAt: number;
}

interface ServerMessage {
  type: 'result' | 'error';
  text?: string;
  audioUrl?: string | null;
  message?: string;
}

/**
 * Owns the WebSocket connection to the reading backend's textExtract API.
 * Sends `{action:"extractFrame", image}` and surfaces the pushed-back
 * `{type:"result", text, audioUrl}` / `{type:"error", message}` messages.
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

    ws.onopen = () => {
      console.debug('[useReadingSocket] connected');
      setStatus('open');
    };
    ws.onclose = (event) => {
      // Code 1009 = message too big -- API Gateway's 32KB per-frame cap.
      console.debug('[useReadingSocket] closed', { code: event.code, reason: event.reason });
      if (event.code === 1009) {
        setLastError('Last frame was too large for the connection and got dropped.');
      }
      setStatus('closed');
    };
    ws.onerror = (event) => {
      console.error('[useReadingSocket] socket error', event);
      setStatus('error');
    };
    ws.onmessage = (event) => {
      try {
        const msg: ServerMessage = JSON.parse(event.data);
        if (msg.type === 'result') {
          setLastResult({
            text: msg.text ?? '',
            audioUrl: msg.audioUrl ?? null,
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
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      console.warn('[useReadingSocket] dropped frame — socket not open', {
        readyState: ws?.readyState ?? 'no socket',
      });
      return false;
    }

    const payload = JSON.stringify({ action: 'extractFrame', image: imageBase64 });
    const payloadBytes = new Blob([payload]).size;
    if (payloadBytes > MAX_FRAME_PAYLOAD_BYTES) {
      // Belt-and-suspenders: frameToJpegBase64 already steps size/quality
      // down to stay under this budget, so this should be unreachable in
      // practice. Kept as a guard against any future caller that bypasses
      // it — sending anyway would just get silently rejected by API
      // Gateway (32KB hard per-frame limit), so refuse client-side where
      // the failure is at least visible.
      console.warn('[useReadingSocket] dropped frame — over API Gateway\'s 32KB per-frame limit', {
        payloadBytes,
        maxPayloadBytes: MAX_FRAME_PAYLOAD_BYTES,
      });
      setLastError(`Captured frame was ${Math.round(payloadBytes / 1024)}KB — too large to send. Try a lower resolution/quality.`);
      return false;
    }

    console.debug('[useReadingSocket] sending extractFrame', { payloadBytes });
    ws.send(payload);
    return true;
  }, []);

  return { status, lastResult, lastError, sendFrame };
}
