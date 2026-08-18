export interface CapturedFrame {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
}

// API Gateway WebSocket APIs hard-cap incoming messages at 32KB PER FRAME
// (32,768 bytes) — confirmed live: a ~93KB payload got the connection
// closed with code 1009, "Max frame length of 32768 has been exceeded."
// (Their docs lead with a 128KB *total message* limit, which only applies
// if a client fragments a send across multiple WS frames — browsers and
// Node's WebSocket alike send a single `.send()` call as one frame, so
// 32KB is the real ceiling to design for.) Not adjustable, and anything
// over it is rejected before the Lambda ever runs, with no error surfaced
// beyond (at best) the connection closing. Shared with useReadingSocket's
// send-time guard so the two never drift apart.
export const MAX_FRAME_PAYLOAD_BYTES = 30 * 1024;

const JPEG_QUALITY_STEPS = [0.8, 0.6, 0.45, 0.3, 0.2, 0.1];
// Detailed/high-contrast content (text especially) can still exceed the
// budget at every quality step while held at 800px — quality alone doesn't
// always converge. Step the resolution down too as a second lever.
const LONG_EDGE_STEPS = [800, 600, 450, 320, 240];

/**
 * Draws the current video frame onto an offscreen canvas, downscaled so its
 * longer edge is at most `maxWidth` (never upscales smaller sources).
 *
 * Scales against the longer edge, not just videoWidth: on a phone held in
 * portrait, videoWidth is the *short* edge (e.g. 720 for a 720x1280 stream),
 * so capping only that dimension against an 800px maxWidth clamps scale to 1
 * and captures at full native resolution — easily 900K+ pixels.
 */
export function captureDownscaledFrame(video: HTMLVideoElement, maxWidth = 800): CapturedFrame | null {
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

export interface EncodedFrame {
  base64: string;
  bytes: number;
  /** false means even the smallest size/quality tried didn't fit — caller should not send this. */
  withinBudget: boolean;
}

function encodeCanvasAtQuality(canvas: HTMLCanvasElement, quality: number): { base64: string; bytes: number } {
  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  // Base64 is pure ASCII, so string length == byte length of the payload.
  return { base64, bytes: base64.length };
}

/**
 * Re-captures the video at progressively smaller long edges (800px down to
 * 240px), stepping JPEG quality down at each size, until the base64 payload
 * fits under MAX_FRAME_PAYLOAD_BYTES. Takes the video element (not a single
 * pre-drawn canvas) because fitting the budget can require re-drawing at a
 * smaller resolution, not just re-encoding the same pixels at a lower
 * quality — a fixed size + quality that "usually" fits can still blow the
 * budget on exactly the detailed/high-contrast frames most worth sending.
 */
export function frameToJpegBase64(video: HTMLVideoElement, maxBytes = MAX_FRAME_PAYLOAD_BYTES): EncodedFrame {
  let smallest: EncodedFrame | null = null;

  for (const longEdge of LONG_EDGE_STEPS) {
    const frame = captureDownscaledFrame(video, longEdge);
    if (!frame) break;

    for (const quality of JPEG_QUALITY_STEPS) {
      const { base64, bytes } = encodeCanvasAtQuality(frame.canvas, quality);

      if (!smallest || bytes < smallest.bytes) {
        smallest = { base64, bytes, withinBudget: bytes <= maxBytes };
      }
      if (bytes <= maxBytes) return smallest;
    }
  }

  return smallest ?? { base64: '', bytes: 0, withinBudget: false };
}
