import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from './App';

// useCamera/useFrameCapture touch real getUserMedia + video decoding, which
// isn't available outside a real browser — mocked here so this test can
// exercise App.tsx's own wiring (the actual bugs live there, not in either
// hook) without needing either capability.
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
  useFrameCapture: () => ({
    isFocused: true,
    lastSharpness: 200,
    captureNow: () => 'ZmFrZS1pbWFnZQ==',
  }),
}));

describe('App', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.stubEnv('VITE_EXTRACT_API_URL', 'https://example.execute-api.ap-southeast-2.amazonaws.com');
  });

  it('labels the toggle button "Stop" before a result exists, then "Next page" once one is displayed', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ text: 'Once upon a time...', audioUrl: null }),
    }));

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Start reading' }));
    // Nothing captured yet — "Next page" wouldn't make sense here.
    await waitFor(() => screen.getByRole('button', { name: 'Stop' }));

    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => screen.getByText('Once upon a time...'));

    // Once a result is on screen, "Next page" is the meaningful label.
    expect(screen.getByRole('button', { name: 'Next page' })).toBeInTheDocument();
  });

  it('clears the displayed reading text after Stop/Next page is pressed', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ text: 'Once upon a time...', audioUrl: null }),
    }));

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Start reading' }));
    await waitFor(() => screen.getByRole('button', { name: 'Stop' }));

    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => screen.getByText('Once upon a time...'));

    // No audioUrl in this response, so there's nothing to "play" — the
    // text should still be treated as stale once the session ends, not
    // only when audio happened to be playing.
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));

    expect(screen.queryByText('Once upon a time...')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start reading' })).toBeInTheDocument();
  });
});
