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
   * Minimum Laplacian variance to consider a frame "in focus". Tune this
   * against real captures: log sharpness alongside whether Textract found
   * text, and pick the cutoff from that data rather than guessing.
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
  focusThreshold = 40,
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

      onFrameRef.current(frameToJpegBase64(frame.canvas));
    };

    const id = window.setInterval(tick, intervalMs);
    return () => window.clearInterval(id);
  }, [enabled, videoRef, intervalMs, maxWidth, focusThreshold]);

  return { lastSharpness, isFocused };
}
