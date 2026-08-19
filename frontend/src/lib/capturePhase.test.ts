import { describe, expect, it } from 'vitest';
import { deriveCapturePhase } from './capturePhase';

describe('deriveCapturePhase', () => {
  it('is "watching" (Send button shown) once capturing, ready, and no request in flight', () => {
    expect(deriveCapturePhase({ capturing: true, ready: true, awaitingResult: false })).toBe('watching');
  });

  it('is "idle" (Send button hidden) before "Start reading" is pressed', () => {
    expect(deriveCapturePhase({ capturing: false, ready: false, awaitingResult: false })).toBe('idle');
    expect(deriveCapturePhase({ capturing: false, ready: true, awaitingResult: false })).toBe('idle');
  });

  it('is "idle" (Send button hidden) while capturing but the camera stream isn\'t up yet', () => {
    expect(deriveCapturePhase({ capturing: true, ready: false, awaitingResult: false })).toBe('idle');
  });

  it('is "processing" (Send button hidden) while a captured frame is being read back', () => {
    expect(deriveCapturePhase({ capturing: true, ready: true, awaitingResult: true })).toBe('processing');
  });

  it('is never "watching" while awaitingResult is true, regardless of capturing/ready', () => {
    expect(deriveCapturePhase({ capturing: true, ready: true, awaitingResult: true })).not.toBe('watching');
    expect(deriveCapturePhase({ capturing: false, ready: true, awaitingResult: true })).not.toBe('watching');
  });
});
