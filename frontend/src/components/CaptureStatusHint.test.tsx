import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { CaptureStatusHint } from './CaptureStatusHint';

const baseProps = {
  sharpness: null as number | null,
  focusThreshold: 50,
  isTextReliable: false,
  checkingText: false,
  hasAudioResult: false,
};

describe('CaptureStatusHint', () => {
  it('is hidden while idle', () => {
    render(<CaptureStatusHint {...baseProps} phase="idle" isFocused={false} />);

    expect(screen.queryByText(/./)).not.toBeInTheDocument();
  });

  it('shows a spinner while processing, regardless of the other readiness props', () => {
    render(<CaptureStatusHint {...baseProps} phase="processing" isFocused={true} sharpness={80} isTextReliable={true} />);

    expect(screen.getByText('Reading…')).toBeInTheDocument();
  });

  it('shows the live score against the threshold while blurry (sharpness check not yet passed)', () => {
    render(<CaptureStatusHint {...baseProps} phase="watching" isFocused={false} sharpness={38} />);

    expect(screen.getByText('Hold steady over the text (38/50)')).toBeInTheDocument();
  });

  it('shows a "checking" state once sharp but while the reliability check is still in flight', () => {
    render(<CaptureStatusHint {...baseProps} phase="watching" isFocused={true} sharpness={62} checkingText={true} />);

    expect(screen.getByText('Checking text clarity…')).toBeInTheDocument();
  });

  it('shows "text unclear" once sharp but the backend reliability check came back false', () => {
    render(<CaptureStatusHint {...baseProps} phase="watching" isFocused={true} sharpness={62} checkingText={false} isTextReliable={false} />);

    expect(screen.getByText('Text unclear — try repositioning')).toBeInTheDocument();
  });

  it('shows "Looks good" with the live score once both sharp and OCR-reliable', () => {
    render(<CaptureStatusHint {...baseProps} phase="watching" isFocused={true} sharpness={62} checkingText={false} isTextReliable={true} />);

    expect(screen.getByText('Looks good — tap Send (62/50)')).toBeInTheDocument();
  });

  it('shows a "capture paused" hint while an audio result hasn\'t finished, taking priority over the readiness states', () => {
    // isFocused/isTextReliable both read "ready" here (App.tsx keeps them
    // sticky while hasAudioResult too), but nothing is actually being
    // sampled — the hint should say so, not show "Looks good".
    render(<CaptureStatusHint {...baseProps} phase="watching" isFocused={true} sharpness={62} checkingText={false} isTextReliable={true} hasAudioResult={true} />);

    expect(screen.getByText('Capture paused — reviewing result')).toBeInTheDocument();
    expect(screen.queryByText(/Looks good/)).not.toBeInTheDocument();
  });

  it('still shows the spinner while processing even if hasAudioResult is somehow also true', () => {
    render(<CaptureStatusHint {...baseProps} phase="processing" isFocused={true} hasAudioResult={true} />);

    expect(screen.getByText('Reading…')).toBeInTheDocument();
  });
});
