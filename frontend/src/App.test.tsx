import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from './App';

// useCamera/useFrameCapture touch real getUserMedia + video decoding, and
// useReliabilityApi would poll a real network endpoint on an interval —
// none of that is available/desirable in a test, so all three are mocked
// here to exercise App.tsx's own wiring (the actual bugs live there, not
// in any of them) without needing any of those capabilities.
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
  useFrameCapture: () => ({
    isFocused: true,
    lastSharpness: 200,
    captureNow: () => 'ZmFrZS1pbWFnZQ==',
  }),
}));

vi.mock('./hooks/useReliabilityApi', () => ({
  useReliabilityApi: () => ({
    isReliable: true,
    checking: false,
  }),
}));

describe('App', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.stubEnv('VITE_EXTRACT_API_URL', 'https://example.execute-api.ap-southeast-2.amazonaws.com');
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
});
