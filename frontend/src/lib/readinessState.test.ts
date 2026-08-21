import { describe, expect, it } from 'vitest';
import { deriveReadinessState, READINESS_GUIDE_COLOR } from './readinessState';

describe('deriveReadinessState', () => {
  it('is "blurry" while not sharpness-focused, regardless of the other checks', () => {
    expect(deriveReadinessState({ isFocused: false, isTextReliable: true, checkingText: true })).toBe('blurry');
  });

  it('is "checking" once focused but the reliability check is still in flight', () => {
    expect(deriveReadinessState({ isFocused: true, isTextReliable: false, checkingText: true })).toBe('checking');
  });

  it('is "unreliable" once focused and checked, but the backend says it is not reliable', () => {
    expect(deriveReadinessState({ isFocused: true, isTextReliable: false, checkingText: false })).toBe('unreliable');
  });

  it('is "ready" once both focused and OCR-reliable', () => {
    expect(deriveReadinessState({ isFocused: true, isTextReliable: true, checkingText: false })).toBe('ready');
  });
});

describe('READINESS_GUIDE_COLOR', () => {
  // Pinned to App.css's .status-hint--* `color` values exactly — the pill's
  // actual text color is the source of truth (not its border/background
  // rgb, which is a different, less saturated shade of the same hue). If
  // this test needs updating, App.css's matching `color` value must too.
  it('matches CaptureStatusHint pill text color exactly, per state', () => {
    expect(READINESS_GUIDE_COLOR.blurry).toBe('#fde68a');
    expect(READINESS_GUIDE_COLOR.unreliable).toBe('#fde68a');
    expect(READINESS_GUIDE_COLOR.checking).toBe('#e2e8f0');
    expect(READINESS_GUIDE_COLOR.ready).toBe('#86efac');
  });

  it('gives "blurry" and "unreliable" the same color as each other (matches CaptureStatusHint sharing one CSS class for both)', () => {
    expect(READINESS_GUIDE_COLOR.blurry).toBe(READINESS_GUIDE_COLOR.unreliable);
  });

  it('gives "checking" and "ready" each a distinct color from "blurry"/"unreliable"', () => {
    expect(READINESS_GUIDE_COLOR.checking).not.toBe(READINESS_GUIDE_COLOR.blurry);
    expect(READINESS_GUIDE_COLOR.ready).not.toBe(READINESS_GUIDE_COLOR.blurry);
    expect(READINESS_GUIDE_COLOR.checking).not.toBe(READINESS_GUIDE_COLOR.ready);
  });
});
