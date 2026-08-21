export type ReadinessState = 'blurry' | 'checking' | 'unreliable' | 'ready';

interface ReadinessInputs {
  isFocused: boolean;
  /** Second, more expensive readiness check (backend OCR-confidence) — only meaningful once isFocused is true. */
  isTextReliable: boolean;
  /** True while a reliability check request is actually in flight. */
  checkingText: boolean;
}

/**
 * The single source of truth for "how ready is this frame", used by both
 * CaptureStatusHint (the text pill) and CameraView (the guide box color)
 * so the two can never visually disagree — e.g. a green box while the
 * pill says "Checking text clarity…", which happened when each derived
 * its own state independently (the box only ever looked at `isFocused`).
 */
export function deriveReadinessState({ isFocused, isTextReliable, checkingText }: ReadinessInputs): ReadinessState {
  if (!isFocused) return 'blurry';
  if (checkingText) return 'checking';
  if (!isTextReliable) return 'unreliable';
  return 'ready';
}

/**
 * The pill's actual readable text color (App.css's `.status-hint--*`
 * `color` property) *is* the source of truth here — CameraView's guide box
 * uses these same hex values for its stroke, not a separately-chosen shade.
 * Previously the box used the pill's translucent border/background rgb
 * (`rgb(80,220,140)` etc.) instead of its text color (`#86efac` etc.) —
 * close, but a visibly different, less saturated tone, so the two still
 * didn't actually match. If App.css's `.status-hint--*` `color` values ever
 * change, update these to match — `readinessState.test.ts` pins the exact
 * hex so a drift here is caught.
 */
export const READINESS_GUIDE_COLOR: Record<ReadinessState, string> = {
  blurry: '#fde68a',
  unreliable: '#fde68a',
  checking: '#e2e8f0',
  ready: '#86efac',
};
