import type { CapturePhase } from './CaptureStatusHint';

interface SendButtonProps {
  phase: CapturePhase;
  /** Combined readiness: sharp enough *and* backend-confirmed OCR-reliable (see App.tsx's isReadyToSend). Send only shows once both are true. */
  ready: boolean;
  /** True while the last result's audio is actually playing — a separate lifecycle from the network request itself. */
  playingAudio: boolean;
  onSend: () => void;
}

/**
 * Only rendered while actually ready to send a frame: watching phase, the
 * live frame passes both readiness checks (sharp *and* OCR-reliable), and
 * the previous result's audio isn't still playing. Hidden entirely (not
 * just disabled) otherwise, so there's never a moment where tapping it
 * would do something confusing (send a frame unlikely to OCR well,
 * interrupt playback, or fire while a request is already in flight).
 */
export function SendButton({ phase, ready, playingAudio, onSend }: SendButtonProps) {
  if (phase !== 'watching' || !ready || playingAudio) return null;

  return (
    <button onClick={onSend} className="send-button">
      Send
    </button>
  );
}
