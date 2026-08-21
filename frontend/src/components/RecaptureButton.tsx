interface RecaptureButtonProps {
  /** True once the preview has staled on a ready-to-send frame (App.tsx's `staled` state). */
  visible: boolean;
  onRecapture: () => void;
}

/**
 * Only shown once the camera preview has staled (frozen because a frame
 * passed both readiness checks — see App.tsx). Lets the reader say "not
 * this one" and go back to a live preview without ending the session the
 * way ExitButton would, and without committing to Send.
 */
export function RecaptureButton({ visible, onRecapture }: RecaptureButtonProps) {
  if (!visible) return null;

  return (
    <button onClick={onRecapture} className="recapture-button">
      Recapture
    </button>
  );
}
