interface CaptureToggleButtonProps {
  capturing: boolean;
  onToggle: () => void;
}

/**
 * "Start reading" — only ever shown before capture begins. Hidden for the
 * rest of the session once `capturing` is true; `ExitButton` (top-left) is
 * the only way back from then on, deliberately far from `SendButton` in
 * the bottom controls bar.
 */
export function CaptureToggleButton({ capturing, onToggle }: CaptureToggleButtonProps) {
  if (capturing) return null;

  return (
    <button onClick={onToggle} className="capture-button">
      Start reading
    </button>
  );
}
