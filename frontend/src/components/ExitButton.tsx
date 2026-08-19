import type { CapturePhase } from './CaptureStatusHint';

interface ExitButtonProps {
  phase: CapturePhase;
  onExit: () => void;
}

/**
 * Small arrow button fixed to the top-left of the screen — the only way to
 * end the session once capturing has started (CaptureToggleButton only
 * ever shows "Start reading", hiding itself the moment capturing begins).
 * Deliberately positioned far from Send (bottom-center) so reaching for
 * Send can't accidentally end the session instead.
 */
export function ExitButton({ phase, onExit }: ExitButtonProps) {
  if (phase !== 'watching') return null;

  return (
    <button onClick={onExit} className="exit-button" aria-label="Exit">
      ←
    </button>
  );
}
