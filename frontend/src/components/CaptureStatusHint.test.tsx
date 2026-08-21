import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { CaptureStatusHint } from './CaptureStatusHint';

describe('CaptureStatusHint', () => {
  it('is hidden while idle', () => {
    render(<CaptureStatusHint phase="idle" isFocused={false} sharpness={null} focusThreshold={50} />);

    expect(screen.queryByText(/./)).not.toBeInTheDocument();
  });

  it('shows a spinner while processing, without the score', () => {
    render(<CaptureStatusHint phase="processing" isFocused={true} sharpness={80} focusThreshold={50} />);

    expect(screen.getByText('Reading…')).toBeInTheDocument();
  });

  it('shows the live score against the threshold while blurry, so the reader knows the actual trigger point', () => {
    render(<CaptureStatusHint phase="watching" isFocused={false} sharpness={38} focusThreshold={50} />);

    expect(screen.getByText('Hold steady over the text (38/50)')).toBeInTheDocument();
  });

  it('shows the live score against the threshold once focused', () => {
    render(<CaptureStatusHint phase="watching" isFocused={true} sharpness={62} focusThreshold={50} />);

    expect(screen.getByText('Looks good — tap Send (62/50)')).toBeInTheDocument();
  });

  it('omits the score entirely when none has been sampled yet', () => {
    render(<CaptureStatusHint phase="watching" isFocused={false} sharpness={null} focusThreshold={50} />);

    expect(screen.getByText('Hold steady over the text')).toBeInTheDocument();
  });
});
