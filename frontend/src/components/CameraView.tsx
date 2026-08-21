import { useEffect, useRef, type RefObject } from 'react';
import { deriveReadinessState, READINESS_GUIDE_COLOR } from '../lib/readinessState';

interface CameraViewProps {
  videoRef: RefObject<HTMLVideoElement | null>;
  isFocused: boolean;
  /** Second, more expensive readiness check (backend OCR-confidence) — only meaningful once isFocused is true. Same signal CaptureStatusHint's pill uses, so the guide box color always matches the pill. */
  isTextReliable: boolean;
  /** True while a reliability check request is actually in flight. */
  checkingText: boolean;
  active: boolean;
  /**
   * Stop updating the canvas from the live feed — leaves the last drawn
   * frame on screen, greyed out (`.camera-canvas--frozen`) as a visual cue
   * that nothing is currently being captured/checked. True whenever
   * capture is actually paused: a request in flight, the preview staled,
   * or an audio result hasn't finished playing yet.
   */
  frozen: boolean;
  /**
   * Clear the canvas outright (blank, same as idle) rather than leaving a
   * dimmed freeze-frame — used while an audio result hasn't finished
   * playing, since there's nothing meaningful left to show and a blank
   * screen reads more clearly as "capture is off" than a grey photo does.
   * Implies `frozen` (App.tsx already includes `hasAudioResult` in what it
   * passes as `frozen`); this just goes one step further for that case.
   */
  blank: boolean;
}

/**
 * Renders the live camera feed onto a <canvas> (rather than a plain <video>)
 * so a focus guide can be drawn directly on top of the frame using the same
 * 2D context. While `frozen`, the draw loop keeps running (so it resumes
 * smoothly) but stops copying new video frames in, which visually "stales"
 * the preview (dimmed + greyscale) on whatever was last captured — or, if
 * `blank` too, wipes it to nothing instead of leaving that freeze-frame up.
 */
export function CameraView({ videoRef, isFocused, isTextReliable, checkingText, active, frozen, blank }: CameraViewProps) {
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
      // READINESS_GUIDE_COLOR's values are literally the pill's text color
      // (App.css's `.status-hint--*` `color`), not a separately-chosen
      // shade, so the box and the pill are always the exact same color, not
      // just "close" (e.g. the pill's translucent border rgb looks similar
      // but isn't identical to its text color).
      const readiness = deriveReadinessState({ isFocused, isTextReliable, checkingText });
      ctx.strokeStyle = READINESS_GUIDE_COLOR[readiness];
      ctx.lineWidth = 3;
      const margin = Math.min(canvas.width, canvas.height) * 0.08;
      ctx.strokeRect(margin, margin, canvas.width - margin * 2, canvas.height - margin * 2);
    };

    rafRef.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafRef.current);
  }, [videoRef, isFocused, isTextReliable, checkingText, active, frozen]);

  // Going back to idle (session ended) should look like idle, not a
  // freeze-frame of whatever was last on screen — clear the canvas so the
  // CSS black background shows through, instead of leaving stale pixels.
  // Same treatment while `blank` (audio playing): there's nothing useful
  // left to show, so go fully blank rather than a dimmed freeze-frame. The
  // draw loop naturally repopulates the canvas on its own once `blank`
  // (and `frozen`, which App.tsx keeps in step with it) clears again — no
  // extra effect needed to resume.
  useEffect(() => {
    if (active && !blank) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
  }, [active, blank]);

  return <canvas ref={canvasRef} className={`camera-canvas ${frozen ? 'camera-canvas--frozen' : ''}`} />;
}
