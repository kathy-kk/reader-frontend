import { useEffect, useRef, useState, type RefObject } from 'react';
import { captureDownscaledFrame, frameToJpegBase64 } from '../lib/captureFrame';

interface UseReliabilityApiOptions {
  videoRef: RefObject<HTMLVideoElement | null>;
  baseApiUrl: string;
  /**
   * Only poll while true. App.tsx only enables this once the frame is
   * already sharpness-focused, so this never runs on frames already known
   * to be blurry.
   */
  enabled: boolean;
  /** How often to re-check while enabled. */
  intervalMs?: number;
  /** Downscaled smaller than the final Send capture (1200px) — this is a rough gate, not the image actually sent for the real extract, so a smaller/faster image is fine. */
  maxWidth?: number;
}

/**
 * Polls the backend's `/api/v1/reliable` endpoint while watching (after
 * the frame is already sharpness-focused, before Send is pressed) to check
 * whether it's likely to OCR well — using AWS Textract's own per-word
 * confidence, server-side. An earlier version of this ran Tesseract.js
 * client-side instead; that was reverted for being too slow on real phone
 * hardware (real OCR is CPU-heavy work). This trades that for network
 * round-trip time instead, which in practice is faster: Textract itself
 * typically responds in well under a second, and this endpoint does no
 * Polly call or S3 upload — just the OCR confidence check.
 */
export function useReliabilityApi({
  videoRef,
  baseApiUrl,
  enabled,
  intervalMs = 2000,
  maxWidth = 800,
}: UseReliabilityApiOptions) {
  const [isReliable, setIsReliable] = useState(false);
  const [checking, setChecking] = useState(false);
  const inFlightRef = useRef(false);

  useEffect(() => {
    if (!enabled || !baseApiUrl) {
      setIsReliable(false);
      return;
    }

    const tick = async () => {
      const video = videoRef.current;
      // Previous check still in flight — never let two overlap.
      if (!video || inFlightRef.current) return;

      const frame = captureDownscaledFrame(video, maxWidth);
      if (!frame) return;

      inFlightRef.current = true;
      setChecking(true);
      try {
        const imageBase64 = frameToJpegBase64(frame.canvas);
        const response = await fetch(`${baseApiUrl.replace(/\/$/, '')}/api/v1/reliable`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ image: imageBase64 }),
        });

        if (!response.ok) {
          console.warn('[useReliabilityApi] check failed', { status: response.status });
          setIsReliable(false);
          return;
        }

        const data: { reliable?: boolean; confidence?: number; wordCount?: number } = await response.json();
        console.debug('[useReliabilityApi] check', data);
        setIsReliable(Boolean(data.reliable));
      } catch (err) {
        console.error('[useReliabilityApi] network error', err);
        setIsReliable(false);
      } finally {
        inFlightRef.current = false;
        setChecking(false);
      }
    };

    void tick();
    const id = window.setInterval(tick, intervalMs);
    return () => window.clearInterval(id);
  }, [enabled, baseApiUrl, videoRef, intervalMs, maxWidth]);

  return { isReliable, checking };
}
