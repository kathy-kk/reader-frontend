import { useEffect, useRef, useState, type RefObject } from 'react';
import { captureDownscaledFrame, frameToJpegBase64 } from '../lib/captureFrame';
import { laplacianVariance } from '../lib/sharpness';

interface UseFrameCaptureOptions {
  videoRef: RefObject<HTMLVideoElement | null>;
  enabled: boolean;
  /** How often to capture and (if in focus) send a frame. */
  intervalMs?: number;
  /** Downscale target width before sending — 800px is enough for OCR. */
  maxWidth?: number;
  /**
   * Minimum Laplacian variance to consider a frame "in focus". The live
   * value is shown in CaptureStatusHint precisely so this can be tuned
   * against real captures instead of guessed — watch the number, note what
   * it reads for text you can and can't actually read back, and adjust.
   * 150 is a stricter starting point than the original untested guess of
   * 40, which was letting visibly blurry frames (e.g. curved/angled page
   * edges) through.
   */
  focusThreshold?: number;
  onFrame: (base64Jpeg: string) => void;
}

/**
 * Periodically grabs a downscaled frame from the video element, checks
 * whether it's sharp enough to be worth OCR'ing, and only then calls
 * `onFrame` — this keeps blurry frames from burning Textract/Polly calls.
 */
export function useFrameCapture({
  videoRef,
  enabled,
  intervalMs = 1500,
  maxWidth = 800,
  focusThreshold = 150,
  onFrame,
}: UseFrameCaptureOptions) {
  const [lastSharpness, setLastSharpness] = useState<number | null>(null);
  const [isFocused, setIsFocused] = useState(false);

  // Keep the latest callback without re-subscribing the interval every render.
  const onFrameRef = useRef(onFrame);
  onFrameRef.current = onFrame;

  useEffect(() => {
    if (!enabled) return;

    const tick = () => {
      const video = videoRef.current;
      if (!video) return;

      const frame = captureDownscaledFrame(video, maxWidth);
      if (!frame) return;

      const sharpness = laplacianVariance(frame.ctx, frame.width, frame.height);
      setLastSharpness(sharpness);

      const focused = sharpness >= focusThreshold;
      setIsFocused(focused);
      if (!focused) return; // too blurry — skip sending this frame

      // May re-capture at a smaller resolution than `frame` if quality
      // stepping alone can't fit the budget — see frameToJpegBase64.
      const encoded = frameToJpegBase64(video);
      if (!encoded.withinBudget) {
        console.warn('[useFrameCapture] frame too large even at smallest size/quality tried, skipping', {
          bytes: encoded.bytes,
        });
        return;
      }

      onFrameRef.current(encoded.base64);
    };

    const id = window.setInterval(tick, intervalMs);
    return () => window.clearInterval(id);
  }, [enabled, videoRef, intervalMs, maxWidth, focusThreshold]);

  return { lastSharpness, isFocused };
}
