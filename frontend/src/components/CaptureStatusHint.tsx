export type CapturePhase = 'idle' | 'watching' | 'processing';

interface CaptureStatusHintProps {
  phase: CapturePhase;
  isFocused: boolean;
  /** Live Laplacian-variance sharpness score. */
  sharpness: number | null;
  /** Score needed to count as "in focus" — shown alongside the live score so the reader knows the actual trigger point, not just their current number. */
  focusThreshold: number;
}

/**
 * Floating pill over the camera view telling the reader what's happening:
 * hidden while idle, a live focus hint (advisory, not a gate) while
 * watching, or a spinner once the Send button has been pressed and we're
 * waiting on the backend.
 */
export function CaptureStatusHint({ phase, isFocused, sharpness, focusThreshold }: CaptureStatusHintProps) {
  if (phase === 'idle') return null;

  if (phase === 'processing') {
    return (
      <div className="status-hint status-hint--processing">
        <span className="status-hint-spinner" />
        Reading…
      </div>
    );
  }

  // "score/threshold" rather than just the score — makes it explicit what
  // number actually counts as "in focus", not just where things stand now.
  const sharpnessLabel = sharpness === null ? '' : ` (${Math.round(sharpness)}/${focusThreshold})`;

  return (
    <div className={`status-hint ${isFocused ? 'status-hint--focused' : 'status-hint--blurry'}`}>
      <span className="status-hint-dot" />
      {isFocused ? 'Looks good — tap Send' : 'Hold steady over the text'}
      {sharpnessLabel}
    </div>
  );
}
