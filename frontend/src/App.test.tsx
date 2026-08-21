import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from './App';
import { useFrameCapture } from './hooks/useFrameCapture';
import { useReliabilityApi } from './hooks/useReliabilityApi';

// useCamera/useFrameCapture touch real getUserMedia + video decoding, and
// useReliabilityApi would poll a real network endpoint on an interval —
// none of that is available/desirable in a test, so all three are mocked
// here to exercise App.tsx's own wiring (the actual bugs live there, not
// in any of them) without needing any of those capabilities. Both are
// vi.fn() (rather than plain object mocks) so tests can also inspect what
// `enabled` App.tsx passed them on their most recent call.
vi.mock('./hooks/useCamera', () => ({
  useCamera: () => ({
    videoRef: { current: null },
    status: 'ready',
    error: null,
    start: vi.fn().mockResolvedValue(undefined),
    stop: vi.fn(),
  }),
}));

vi.mock('./hooks/useFrameCapture', () => ({
  DEFAULT_FOCUS_THRESHOLD: 50,
  useFrameCapture: vi.fn(() => ({
    isFocused: true,
    lastSharpness: 200,
    captureNow: () => 'ZmFrZS1pbWFnZQ==',
  })),
}));

vi.mock('./hooks/useReliabilityApi', () => ({
  useReliabilityApi: vi.fn(() => ({
    isReliable: true,
    checking: false,
    lastCheckedFrame: null,
  })),
}));

describe('App', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.stubEnv('VITE_EXTRACT_API_URL', 'https://example.execute-api.ap-southeast-2.amazonaws.com');
    vi.mocked(useFrameCapture).mockReturnValue({
      isFocused: true,
      lastSharpness: 200,
      captureNow: () => 'ZmFrZS1pbWFnZQ==',
    });
    vi.mocked(useReliabilityApi).mockReturnValue({ isReliable: true, checking: false, lastCheckedFrame: null });
  });

  it('hides "Start reading" and shows ExitButton once capturing, before or after a result exists', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ text: 'Once upon a time...', audioUrl: null }),
    }));

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Start reading' }));
    // Capturing now — CaptureToggleButton hides itself immediately; Exit is the only way back.
    await waitFor(() => screen.getByRole('button', { name: 'Exit' }));
    expect(screen.queryByRole('button', { name: 'Start reading' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => screen.getByText('Once upon a time...'));

    // Still just Exit — no bottom toggle reappears once a result is displayed.
    expect(screen.getByRole('button', { name: 'Exit' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start reading' })).not.toBeInTheDocument();
  });

  it('clears the displayed reading text after Exit is pressed', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ text: 'Once upon a time...', audioUrl: null }),
    }));

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Start reading' }));
    await waitFor(() => screen.getByRole('button', { name: 'Exit' }));

    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => screen.getByText('Once upon a time...'));

    // No audioUrl in this response, so there's nothing to "play" — the
    // text should still be treated as stale once the session ends, not
    // only when audio happened to be playing.
    fireEvent.click(screen.getByRole('button', { name: 'Exit' }));

    expect(screen.queryByText('Once upon a time...')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start reading' })).toBeInTheDocument();
  });

  it('stales the preview (shows Recapture) once a frame becomes ready to send', async () => {
    vi.stubGlobal('fetch', vi.fn());

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Start reading' }));

    // Mocks report ready (focused + reliable) from the first render, so
    // staling fires as soon as capturing starts.
    await waitFor(() => screen.getByRole('button', { name: 'Recapture' }));
    expect(screen.getByRole('button', { name: 'Send' })).toBeInTheDocument();
  });

  it('pauses frame capture and reliability polling once the preview has staled', async () => {
    vi.stubGlobal('fetch', vi.fn());

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Start reading' }));
    await waitFor(() => screen.getByRole('button', { name: 'Recapture' }));

    // Staled — both hooks should now be disabled, not still sampling/polling
    // behind the frozen preview.
    await waitFor(() => {
      const lastCaptureCall = vi.mocked(useFrameCapture).mock.calls.at(-1)![0];
      expect(lastCaptureCall.enabled).toBe(false);
    });
    const lastReliabilityCall = vi.mocked(useReliabilityApi).mock.calls.at(-1)![0];
    expect(lastReliabilityCall.enabled).toBe(false);

    // Send still shows — readiness stays sticky off `staled` itself, not
    // the (now paused, and for useReliabilityApi reset-to-false) raw hook
    // output.
    expect(screen.getByRole('button', { name: 'Send' })).toBeInTheDocument();
  });

  it('resumes frame capture once Recapture is tapped', async () => {
    vi.stubGlobal('fetch', vi.fn());

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Start reading' }));
    await waitFor(() => screen.getByRole('button', { name: 'Recapture' }));

    fireEvent.click(screen.getByRole('button', { name: 'Recapture' }));

    await waitFor(() => {
      const lastCaptureCall = vi.mocked(useFrameCapture).mock.calls.at(-1)![0];
      expect(lastCaptureCall.enabled).toBe(true);
    });
  });

  it('un-stales (hides Recapture) without sending or ending the session when Recapture is tapped', async () => {
    vi.stubGlobal('fetch', vi.fn());

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Start reading' }));
    await waitFor(() => screen.getByRole('button', { name: 'Recapture' }));

    fireEvent.click(screen.getByRole('button', { name: 'Recapture' }));

    expect(screen.queryByRole('button', { name: 'Recapture' })).not.toBeInTheDocument();
    // Still capturing — Recapture doesn't end the session.
    expect(screen.getByRole('button', { name: 'Exit' })).toBeInTheDocument();
  });

  it('un-stales (hides Recapture) once Send is pressed', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ text: 'Once upon a time...', audioUrl: null }),
    }));

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Start reading' }));
    await waitFor(() => screen.getByRole('button', { name: 'Recapture' }));

    fireEvent.click(screen.getByRole('button', { name: 'Send' }));

    await waitFor(() => screen.getByText('Once upon a time...'));
    expect(screen.queryByRole('button', { name: 'Recapture' })).not.toBeInTheDocument();
  });

  it('sends the exact frame the backend confirmed reliable (lastCheckedFrame), not a fresh live capture', async () => {
    // The reliability check verified this specific frame — Send should
    // transmit exactly these bytes, not whatever captureNow() would see if
    // called again later (which could easily be a different, blurrier
    // frame if the camera moved during the staled window).
    vi.mocked(useReliabilityApi).mockReturnValue({
      isReliable: true,
      checking: false,
      lastCheckedFrame: 'VkVSSUZJRURfUkVMSUFCTEU=',
    });
    const captureNow = vi.fn().mockReturnValue('TElWRV9DQVBUVVJF'); // should never be used
    vi.mocked(useFrameCapture).mockReturnValue({ isFocused: true, lastSharpness: 200, captureNow });

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ text: 'Once upon a time...', audioUrl: null }),
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Start reading' }));
    await waitFor(() => screen.getByRole('button', { name: 'Recapture' }));

    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => screen.getByText('Once upon a time...'));

    const [, options] = fetchMock.mock.calls[0];
    expect(JSON.parse(options.body)).toEqual({ image: 'VkVSSUZJRURfUkVMSUFCTEU=' });
  });

  it('falls back to captureNow() staged at stale-time when lastCheckedFrame is unavailable', async () => {
    vi.mocked(useReliabilityApi).mockReturnValue({ isReliable: true, checking: false, lastCheckedFrame: null });
    // Simulates drift if Send re-captured live instead of reusing what was
    // staged: the first call (at staling time) sees a sharp frame, a later
    // call would see a blurrier one because the camera moved meanwhile.
    const captureNow = vi.fn()
      .mockReturnValueOnce('U0hBUlBfRlJBTUU=') // staged at the moment it went ready
      .mockReturnValue('QkxVUlJZX0ZSQU1F'); // any later call would see this instead
    vi.mocked(useFrameCapture).mockReturnValue({ isFocused: true, lastSharpness: 200, captureNow });

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ text: 'Once upon a time...', audioUrl: null }),
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Start reading' }));
    await waitFor(() => screen.getByRole('button', { name: 'Recapture' }));

    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => screen.getByText('Once upon a time...'));

    const [, options] = fetchMock.mock.calls[0];
    expect(JSON.parse(options.body)).toEqual({ image: 'U0hBUlBfRlJBTUU=' });
  });

  it('disables frame capture/reliability checking and blanks the canvas as soon as an audio result arrives — no play event needed', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ text: 'Once upon a time...', audioUrl: 'https://example-bucket.s3.amazonaws.com/audio/a.mp3' }),
    }));

    const { container } = render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Start reading' }));
    await waitFor(() => screen.getByRole('button', { name: 'Send' }));

    // Pre-fill the canvas with a non-transparent pixel to prove `blank`
    // actually clears it, rather than the test just seeing an
    // untouched (already-transparent) canvas.
    const canvas = container.querySelector('canvas')!;
    const ctx = canvas.getContext('2d')!;
    canvas.width = 10;
    canvas.height = 10;
    ctx.fillStyle = 'red';
    ctx.fillRect(0, 0, 10, 10);
    expect(ctx.getImageData(0, 0, 1, 1).data[3]).toBe(255); // opaque before

    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => screen.getByText('Once upon a time...'));

    const audioEl = container.querySelector('audio');
    expect(audioEl).not.toBeNull();

    // hasAudioResult is derived straight from lastResult — disabled the
    // instant the result (with audio) arrives, no `play` event required.
    await waitFor(() => {
      const lastCaptureCall = vi.mocked(useFrameCapture).mock.calls.at(-1)![0];
      expect(lastCaptureCall.enabled).toBe(false);
    });
    const lastReliabilityCall = vi.mocked(useReliabilityApi).mock.calls.at(-1)![0];
    expect(lastReliabilityCall.enabled).toBe(false);
    // The preview greys out (CameraView's `frozen` prop) any time capture
    // is actually paused, not just while a request is in flight or staled.
    expect(canvas).toHaveClass('camera-canvas--frozen');
    // Goes further and blanks outright (CameraView's `blank` prop), not just dims/greys.
    expect(ctx.getImageData(0, 0, 1, 1).data[3]).toBe(0);
    // Top panel says so too, rather than showing a stale/misleading
    // readiness hint (the mocks report isFocused/isTextReliable true).
    expect(screen.getByText('Capture paused — reviewing result')).toBeInTheDocument();

    // Pausing (buffering, seeking, an intentional stop — any of it)
    // deliberately does NOT re-enable anything — only `ended` does. This
    // is the whole point of the redesign: no more bouncing on play/pause.
    fireEvent.pause(audioEl!);
    fireEvent.play(audioEl!);
    fireEvent.pause(audioEl!);

    const lastCaptureCallAfterPause = vi.mocked(useFrameCapture).mock.calls.at(-1)![0];
    expect(lastCaptureCallAfterPause.enabled).toBe(false);
    expect(canvas).toHaveClass('camera-canvas--frozen');
    expect(screen.getByText('Once upon a time...')).toBeInTheDocument();

    fireEvent.ended(audioEl!);

    await waitFor(() => {
      const lastCaptureCall = vi.mocked(useFrameCapture).mock.calls.at(-1)![0];
      expect(lastCaptureCall.enabled).toBe(true);
    });
    expect(container.querySelector('canvas')).not.toHaveClass('camera-canvas--frozen');
    expect(screen.queryByText('Capture paused — reviewing result')).not.toBeInTheDocument();
    // ended clears the result too (via reset()), same as Exit does.
    expect(screen.queryByText('Once upon a time...')).not.toBeInTheDocument();
  });

  it('does not disable capture for a text-only result (no audioUrl) — there is nothing to wait out', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ text: 'Once upon a time...', audioUrl: null }),
    }));

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Start reading' }));
    await waitFor(() => screen.getByRole('button', { name: 'Send' }));
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => screen.getByText('Once upon a time...'));

    const lastCaptureCall = vi.mocked(useFrameCapture).mock.calls.at(-1)![0];
    expect(lastCaptureCall.enabled).toBe(true);
    expect(screen.queryByText('Capture paused — reviewing result')).not.toBeInTheDocument();
  });
});
