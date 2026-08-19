import type { CapturePhase } from './CaptureStatusHint';

interface CaptureToggleButtonProps {
  phase: CapturePhase;
  capturing: boolean;
  /** Whether a result (text/audio) is currently being displayed — "Next page" only makes sense once there's something to move past. */
  hasResult: boolean;
  onToggle: () => void;
}

/**
 * "Start reading" / "Stop" / "Next page" toggle. Hidden while a capture is
 * being read back (processing phase) — same treatment as SendButton, so
 * nothing in the controls bar is tappable mid-request. The label while
 * capturing tracks whether a result is on screen: "Stop" before anything's
 * been captured yet (nothing to move past), "Next page" once a result is
 * displayed.
 */
export function CaptureToggleButton({ phase, capturing, hasResult, onToggle }: CaptureToggleButtonProps) {
  if (phase === 'processing') return null;

  const label = !capturing ? 'Start reading' : hasResult ? 'Next page' : 'Stop';

  return (
    <button onClick={onToggle} className="capture-button">
      {label}
    </button>
  );
}
