import type { CapturePhase } from '../components/CaptureStatusHint';

export interface CapturePhaseInputs {
  /** "Start reading" has been pressed. */
  capturing: boolean;
  /** Camera stream is actually up (not just requested). */
  ready: boolean;
  /** A captured frame is currently being sent/read back — the "Reading…" state. */
  awaitingResult: boolean;
}

/**
 * Derives the single phase that drives both CaptureStatusHint and
 * SendButton from the app's raw state. 'watching' (hint + Send button both
 * shown) requires the camera to actually be streaming (`ready`), not just
 * "Start reading" pressed — otherwise there'd be a window where Send is
 * visible but there's nothing yet for it to capture.
 */
export function deriveCapturePhase({ capturing, ready, awaitingResult }: CapturePhaseInputs): CapturePhase {
  if (!capturing || !ready) return 'idle';
  return awaitingResult ? 'processing' : 'watching';
}
