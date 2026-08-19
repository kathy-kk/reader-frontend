import type { CapturePhase } from './CaptureStatusHint';

interface CaptureToggleButtonProps {
  phase: CapturePhase;
  capturing: boolean;
  /** Live focus state — while capturing, "Stop" shows when not yet focused (yellow hint), "Next page" once it is (green hint). */
  isFocused: boolean;
  onToggle: () => void;
}

/**
 * "Start reading" / "Stop" / "Next page" toggle. Hidden while a capture is
 * being read back (processing phase) — same treatment as SendButton, so
 * nothing in the controls bar is tappable mid-request. The label while
 * capturing tracks the focus hint: "Stop" while still hunting for focus
 * (nothing worth moving on from yet), "Next page" once focused.
 */
export function CaptureToggleButton({ phase, capturing, isFocused, onToggle }: CaptureToggleButtonProps) {
  if (phase === 'processing') return null;

  const label = !capturing ? 'Start reading' : isFocused ? 'Next page' : 'Stop';

  return (
    <button onClick={onToggle} className="capture-button">
      {label}
    </button>
  );
}
