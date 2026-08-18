export interface CapturedFrame {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
}

/**
 * Draws the current video frame onto an offscreen canvas, downscaled so its
 * width is at most `maxWidth` (800px is enough for Textract to read text and
 * keeps the WebSocket payload small).
 */
export function captureDownscaledFrame(video: HTMLVideoElement, maxWidth = 800): CapturedFrame | null {
  if (!video.videoWidth || !video.videoHeight) return null;

  const scale = Math.min(1, maxWidth / video.videoWidth);
  const width = Math.round(video.videoWidth * scale);
  const height = Math.round(video.videoHeight * scale);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.drawImage(video, 0, 0, width, height);
  return { canvas, ctx, width, height };
}

/** Encodes a canvas as a base64 JPEG string (no `data:` prefix). */
export function frameToJpegBase64(canvas: HTMLCanvasElement, quality = 0.8): string {
  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  return dataUrl.slice(dataUrl.indexOf(',') + 1);
}
