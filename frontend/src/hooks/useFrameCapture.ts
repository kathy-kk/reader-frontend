import { useCallback, useEffect, useState, type RefObject } from 'react';
import { captureDownscaledFrame, frameToJpegBase64 } from '../lib/captureFrame';
import { laplacianVariance } from '../lib/sharpness';

// Exported (not just a default param) so App.tsx can pass the same value to
// CaptureStatusHint — the hint shows "score/threshold" so the reader knows
// what number actually triggers "in focus", not just their current score.
export const DEFAULT_FOCUS_THRESHOLD = 50;

interface UseFrameCaptureOptions {
  videoRef: RefObject<HTMLVideoElement | null>;
  enabled: boolean;
  /** How often to sample the video for the live focus hint. */
  intervalMs?: number;
  /** Downscale target width before sending. */
  maxWidth?: number;
  /**
   * Minimum Laplacian variance to consider a frame "in focus". Purely
   * advisory now — it only drives the CaptureStatusHint text/color, it
   * doesn't gate `captureNow`, which always sends whatever's on screen when
   * the user presses the send button. The live value is shown in the hint
   * precisely so this can be tuned against real captures instead of
   * guessed — watch the number, note what it reads for text you can and
   * can't actually read back, and adjust.
   */
  focusThreshold?: number;
}

/**
 * Continuously samples the video feed to report whether it currently looks
 * in-focus (for the on-screen hint), and exposes `captureNow` to grab +
 * encode the current frame on demand — capture is user-triggered (a Send
 * button), not automatic.
 */
export function useFrameCapture({
  videoRef,
  enabled,
  intervalMs = 500,
  maxWidth = 1200,
  focusThreshold = DEFAULT_FOCUS_THRESHOLD,
}: UseFrameCaptureOptions) {
  const [lastSharpness, setLastSharpness] = useState<number | null>(null);
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    console.debug('[useFrameCapture] enabled changed', { enabled });
    if (!enabled) return;

    const tick = () => {
      const video = videoRef.current;
      if (!video) {
        console.warn('[useFrameCapture] tick skipped — no video element');
        return;
      }

      const frame = captureDownscaledFrame(video, maxWidth);
      if (!frame) {
        console.warn('[useFrameCapture] tick skipped — captureDownscaledFrame returned null (video not ready? videoWidth/videoHeight are 0 until the stream actually starts playing)', {
          videoWidth: video.videoWidth,
          videoHeight: video.videoHeight,
          readyState: video.readyState,
        });
        return;
      }

      const sharpness = laplacianVariance(frame.ctx, frame.width, frame.height);
      setLastSharpness(sharpness);
      setIsFocused(sharpness >= focusThreshold);
    };

    const id = window.setInterval(tick, intervalMs);
    return () => window.clearInterval(id);
  }, [enabled, videoRef, intervalMs, maxWidth, focusThreshold]);

  // User-triggered capture: grabs + encodes whatever's on screen right now,
  // regardless of the focus hint — the reader's own judgement, not a gate.
  const captureNow = useCallback((): string | null => {
    const video = videoRef.current;
    if (!video) {
      console.warn('[useFrameCapture] captureNow — no video element');
      return null;
    }

    const frame = captureDownscaledFrame(video, maxWidth);
    if (!frame) {
      console.warn('[useFrameCapture] captureNow — captureDownscaledFrame returned null');
      return null;
    }

    return frameToJpegBase64(frame.canvas);
  }, [videoRef, maxWidth]);

  return { lastSharpness, isFocused, captureNow };
}
