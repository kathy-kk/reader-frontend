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
  /**
   * Downscaled smaller than useFrameCapture's default (1200px) for a
   * faster round-trip. Used to be "just a rough gate" with a separate,
   * higher-res frame re-captured for the real Send — but App.tsx now
   * stages *this exact frame* (via `lastCheckedFrame`) once it comes back
   * reliable, so what's actually sent is precisely what was verified, not
   * a fresh capture that might not match anymore.
   */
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
  // The exact base64 JPEG that the backend actually confirmed reliable —
  // set in lockstep with `isReliable` turning true. App.tsx stages *this*
  // for Send rather than re-capturing live, so what's sent is the same
  // bytes the backend already verified, not a fresh frame the camera might
  // have drifted onto in the meantime.
  const [lastCheckedFrame, setLastCheckedFrame] = useState<string | null>(null);
  const inFlightRef = useRef(false);

  useEffect(() => {
    if (!enabled || !baseApiUrl) {
      setIsReliable(false);
      setLastCheckedFrame(null);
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
          setLastCheckedFrame(null);
          return;
        }

        const data: { reliable?: boolean; confidence?: number; wordCount?: number } = await response.json();
        console.debug('[useReliabilityApi] check', data);
        const reliable = Boolean(data.reliable);
        setIsReliable(reliable);
        setLastCheckedFrame(reliable ? imageBase64 : null);
      } catch (err) {
        console.error('[useReliabilityApi] network error', err);
        setIsReliable(false);
        setLastCheckedFrame(null);
      } finally {
        inFlightRef.current = false;
        setChecking(false);
      }
    };

    void tick();
    const id = window.setInterval(tick, intervalMs);
    return () => window.clearInterval(id);
  }, [enabled, baseApiUrl, videoRef, intervalMs, maxWidth]);

  return { isReliable, checking, lastCheckedFrame };
}
