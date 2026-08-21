import type { CapturePhase } from './CaptureStatusHint';

interface SendButtonProps {
  phase: CapturePhase;
  /** Combined readiness: sharp enough *and* backend-confirmed OCR-reliable (see App.tsx's isReadyToSend). Send only shows once both are true. */
  ready: boolean;
  /**
   * True while the previous result has audio that hasn't finished playing
   * yet — `Boolean(lastResult?.audioUrl)` in App.tsx, cleared on the
   * audio's `ended` event, deliberately *not* tracking play/pause (that
   * was flaky: pausing to buffer/seek isn't "done reviewing"). Text-only
   * results (no audioUrl) never set this, so Send stays available.
   */
  hasAudioResult: boolean;
  onSend: () => void;
}

/**
 * Only rendered while actually ready to send a frame: watching phase, the
 * live frame passes both readiness checks (sharp *and* OCR-reliable), and
 * there's no unfinished audio result still being reviewed. Hidden entirely
 * (not just disabled) otherwise, so there's never a moment where tapping
 * it would do something confusing (send a frame unlikely to OCR well,
 * interrupt playback, or fire while a request is already in flight).
 */
export function SendButton({ phase, ready, hasAudioResult, onSend }: SendButtonProps) {
  if (phase !== 'watching' || !ready || hasAudioResult) return null;

  return (
    <button onClick={onSend} className="send-button">
      Send
    </button>
  );
}
