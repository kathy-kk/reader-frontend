export interface CapturedFrame {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
}

/**
 * Draws the current video frame onto an offscreen canvas, downscaled so its
 * longer edge is at most `maxWidth` (never upscales smaller sources).
 *
 * Scales against the longer edge, not just videoWidth: on a phone held in
 * portrait, videoWidth is the *short* edge (e.g. 720 for a 720x1280 stream),
 * so capping only that dimension against a maxWidth clamps scale to 1 and
 * captures at full native resolution.
 */
export function captureDownscaledFrame(video: HTMLVideoElement, maxWidth = 1200): CapturedFrame | null {
  if (!video.videoWidth || !video.videoHeight) return null;

  const longEdge = Math.max(video.videoWidth, video.videoHeight);
  const scale = Math.min(1, maxWidth / longEdge);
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

/**
 * Encodes a canvas as a base64 JPEG string (no `data:` prefix). No size
 * budgeting needed here — frames go over a plain REST POST now, not a
 * WebSocket frame, so the real ceiling is API Gateway/Lambda's ~6MB
 * synchronous payload limit. A 1200px-long-edge JPEG at quality 0.85 lands
 * nowhere close to that even for a busy, detailed photo of text.
 */
export function frameToJpegBase64(canvas: HTMLCanvasElement, quality = 0.85): string {
  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  return dataUrl.slice(dataUrl.indexOf(',') + 1);
}
