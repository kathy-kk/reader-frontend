import { useEffect, useRef, type RefObject } from 'react';

interface CameraViewProps {
  videoRef: RefObject<HTMLVideoElement | null>;
  isFocused: boolean;
  active: boolean;
  /**
   * Stop updating the canvas from the live feed — leaves the last drawn
   * frame on screen, greyed out (`.camera-canvas--frozen`) as a visual cue
   * that nothing is currently being captured/checked. True whenever
   * capture is actually paused: a request in flight, the preview staled,
   * or the result audio playing.
   */
  frozen: boolean;
}

/**
 * Renders the live camera feed onto a <canvas> (rather than a plain <video>)
 * so a focus guide can be drawn directly on top of the frame using the same
 * 2D context. While `frozen`, the draw loop keeps running (so it resumes
 * smoothly) but stops copying new video frames in, which visually "stales"
 * the preview (dimmed + greyscale) on whatever was last captured.
 */
export function CameraView({ videoRef, isFocused, active, frozen }: CameraViewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const draw = () => {
      rafRef.current = requestAnimationFrame(draw);
      if (!active || frozen || video.readyState < video.HAVE_CURRENT_DATA) return;

      const { clientWidth: w, clientHeight: h } = canvas;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      if (!canvas.width || !canvas.height) return;

      // Cover-fit the video into the canvas (crop instead of letterbox).
      const videoRatio = video.videoWidth / video.videoHeight;
      const canvasRatio = canvas.width / canvas.height;
      let drawWidth = canvas.width;
      let drawHeight = canvas.height;
      if (videoRatio > canvasRatio) {
        drawHeight = canvas.height;
        drawWidth = drawHeight * videoRatio;
      } else {
        drawWidth = canvas.width;
        drawHeight = drawWidth / videoRatio;
      }
      const offsetX = (canvas.width - drawWidth) / 2;
      const offsetY = (canvas.height - drawHeight) / 2;
      ctx.drawImage(video, offsetX, offsetY, drawWidth, drawHeight);

      // Focus guide box — the floating CaptureStatusHint carries the text.
      const guideColor = isFocused ? 'rgba(80, 220, 140, 0.9)' : 'rgba(240, 200, 80, 0.9)';
      ctx.strokeStyle = guideColor;
      ctx.lineWidth = 3;
      const margin = Math.min(canvas.width, canvas.height) * 0.08;
      ctx.strokeRect(margin, margin, canvas.width - margin * 2, canvas.height - margin * 2);
    };

    rafRef.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafRef.current);
  }, [videoRef, isFocused, active, frozen]);

  // Going back to idle (session ended) should look like idle, not a
  // freeze-frame of whatever was last on screen — clear the canvas so the
  // CSS black background shows through, instead of leaving stale pixels.
  useEffect(() => {
    if (active) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
  }, [active]);

  return <canvas ref={canvasRef} className={`camera-canvas ${frozen ? 'camera-canvas--frozen' : ''}`} />;
}
