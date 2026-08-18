export type CapturePhase = 'idle' | 'watching' | 'processing';

interface CaptureStatusHintProps {
  phase: CapturePhase;
  isFocused: boolean;
  /** Live Laplacian-variance sharpness score — shown so the threshold can be calibrated against real captures instead of guessed. */
  sharpness: number | null;
}

/**
 * Floating pill over the camera view telling the reader what's happening:
 * hidden while idle, focus state (+ live sharpness number) while watching
 * for a good frame, and a spinner once a frame's been sent and we're
 * waiting on the backend.
 */
export function CaptureStatusHint({ phase, isFocused, sharpness }: CaptureStatusHintProps) {
  if (phase === 'idle') return null;

  if (phase === 'processing') {
    return (
      <div className="status-hint status-hint--processing">
        <span className="status-hint-spinner" />
        Reading…
      </div>
    );
  }

  const sharpnessLabel = sharpness === null ? '' : ` (${Math.round(sharpness)})`;

  return (
    <div className={`status-hint ${isFocused ? 'status-hint--focused' : 'status-hint--blurry'}`}>
      <span className="status-hint-dot" />
      {isFocused ? 'In focus — capturing' : 'Hold steady over the text'}
      {sharpnessLabel}
    </div>
  );
}
