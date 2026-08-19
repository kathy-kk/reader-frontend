import type { CapturePhase } from './CaptureStatusHint';

interface CaptureToggleButtonProps {
  phase: CapturePhase;
  capturing: boolean;
  onToggle: () => void;
}

/**
 * "Start reading" / "Stop" toggle. Hidden while a capture is being read
 * back (processing phase) — same treatment as SendButton, so nothing in
 * the controls bar is tappable mid-request.
 */
export function CaptureToggleButton({ phase, capturing, onToggle }: CaptureToggleButtonProps) {
  if (phase === 'processing') return null;

  return (
    <button onClick={onToggle} className="capture-button">
      {capturing ? 'Stop' : 'Start reading'}
    </button>
  );
}
