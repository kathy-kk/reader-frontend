import type { CapturePhase } from './CaptureStatusHint';

interface SendButtonProps {
  phase: CapturePhase;
  /** Live focus state from useFrameCapture — Send only shows once this is true ("Looks good"), not while "Hold steady" is showing. */
  isFocused: boolean;
  /** True while the last result's audio is actually playing — a separate lifecycle from the network request itself. */
  playingAudio: boolean;
  onSend: () => void;
}

/**
 * Only rendered while actually ready to send a frame: watching phase, the
 * live frame currently looks in-focus, and the previous result's audio
 * isn't still playing. Hidden entirely (not just disabled) otherwise, so
 * there's never a moment where tapping it would do something confusing
 * (send a blurry frame, interrupt playback, or fire while a request is
 * already in flight).
 */
export function SendButton({ phase, isFocused, playingAudio, onSend }: SendButtonProps) {
  if (phase !== 'watching' || !isFocused || playingAudio) return null;

  return (
    <button onClick={onSend} className="send-button">
      Send
    </button>
  );
}
