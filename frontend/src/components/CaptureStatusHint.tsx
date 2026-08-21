import { deriveReadinessState } from '../lib/readinessState';

export type CapturePhase = 'idle' | 'watching' | 'processing';

interface CaptureStatusHintProps {
  phase: CapturePhase;
  isFocused: boolean;
  /** Live Laplacian-variance sharpness score. */
  sharpness: number | null;
  /** Score needed to count as "in focus" — shown alongside the live score so the reader knows the actual trigger point, not just their current number. */
  focusThreshold: number;
  /** Second, more expensive readiness check (backend OCR-confidence, via useReliabilityApi) — only meaningful once isFocused is true. */
  isTextReliable: boolean;
  /** True while a reliability check request is actually in flight. */
  checkingText: boolean;
  /**
   * True while the previous result has audio that hasn't finished playing
   * yet — capture/checking is paused for this too (see App.tsx), so the
   * hint should say so rather than showing a stale/misleading readiness
   * state. Not tied to whether it's literally playing at this instant
   * (paused mid-review still counts) — see App.tsx for why.
   */
  hasAudioResult: boolean;
}

/**
 * Floating pill over the camera view telling the reader what's happening:
 * hidden while idle, a live readiness hint (advisory, not a gate) while
 * watching, a distinct "capture paused" hint while an audio result hasn't
 * finished playing, or a spinner once the Send button has been pressed and
 * we're waiting on the backend. Readiness is two checks in sequence —
 * sharpness first (cheap, continuous, client-side), then OCR reliability
 * (a backend call, only once sharp) — so the hint has four distinct states
 * while watching, not two.
 */
export function CaptureStatusHint({
  phase,
  isFocused,
  sharpness,
  focusThreshold,
  isTextReliable,
  checkingText,
  hasAudioResult,
}: CaptureStatusHintProps) {
  if (phase === 'idle') return null;

  if (phase === 'processing') {
    return (
      <div className="status-hint status-hint--processing">
        <span className="status-hint-spinner" />
        Reading…
      </div>
    );
  }

  // Checked before the readiness states below: while an audio result is
  // still unfinished, isFocused/isTextReliable can still read "ready"
  // (App.tsx keeps them sticky), but nothing is actually being sampled
  // right now — showing a readiness hint here would be misleading, not
  // just stale. Deliberately not phrased around "playing" — it applies
  // whether or not playback is literally active at this instant (paused
  // mid-review still counts, per App.tsx's `hasAudioResult`).
  if (hasAudioResult) {
    return (
      <div className="status-hint status-hint--paused">
        <span className="status-hint-dot" />
        Capture paused — reviewing result
      </div>
    );
  }

  // "score/threshold" rather than just the score — makes it explicit what
  // number actually counts as "in focus", not just where things stand now.
  const sharpnessLabel = sharpness === null ? '' : ` (${Math.round(sharpness)}/${focusThreshold})`;

  const readiness = deriveReadinessState({ isFocused, isTextReliable, checkingText });

  if (readiness === 'blurry') {
    return (
      <div className="status-hint status-hint--blurry">
        <span className="status-hint-dot" />
        Hold steady over the text{sharpnessLabel}
      </div>
    );
  }

  if (readiness === 'checking') {
    return (
      <div className="status-hint status-hint--checking">
        <span className="status-hint-spinner" />
        Checking text clarity…
      </div>
    );
  }

  if (readiness === 'unreliable') {
    return (
      <div className="status-hint status-hint--blurry">
        <span className="status-hint-dot" />
        Text unclear — try repositioning
      </div>
    );
  }

  return (
    <div className="status-hint status-hint--focused">
      <span className="status-hint-dot" />
      Looks good — tap Send{sharpnessLabel}
    </div>
  );
}
