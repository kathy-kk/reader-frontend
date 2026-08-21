import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { useReliabilityApi } from './useReliabilityApi';

// captureDownscaledFrame needs a real decoded <video> frame, unavailable in
// jsdom (same limitation as elsewhere in this codebase) — mocked so this
// test exercises the hook's own polling/networking logic instead.
vi.mock('../lib/captureFrame', () => ({
  captureDownscaledFrame: vi.fn(),
  frameToJpegBase64: vi.fn(),
}));

import { captureDownscaledFrame, frameToJpegBase64 } from '../lib/captureFrame';

const API_BASE_URL = 'https://example.execute-api.ap-southeast-2.amazonaws.com';
// Long enough that the interval never fires again within a test's
// lifetime — every test relies only on the immediate first check.
const NEVER_AGAIN_MS = 100_000;

describe('useReliabilityApi', () => {
  const videoRef = { current: document.createElement('video') };

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.mocked(captureDownscaledFrame).mockReturnValue({
      canvas: {} as HTMLCanvasElement,
      ctx: {} as CanvasRenderingContext2D,
      width: 800,
      height: 600,
    });
    vi.mocked(frameToJpegBase64).mockReturnValue('ZmFrZS1pbWFnZQ==');
  });

  it('does not poll while disabled', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    renderHook(() =>
      useReliabilityApi({ videoRef, baseApiUrl: API_BASE_URL, enabled: false, intervalMs: NEVER_AGAIN_MS }),
    );

    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('polls /api/v1/reliable as soon as enabled and reports the backend\'s reliable flag', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ reliable: true, confidence: 88, wordCount: 12 }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const { result } = renderHook(() =>
      useReliabilityApi({ videoRef, baseApiUrl: API_BASE_URL, enabled: true, intervalMs: NEVER_AGAIN_MS }),
    );

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe(`${API_BASE_URL}/api/v1/reliable`);
    expect(options.method).toBe('POST');
    expect(JSON.parse(options.body)).toEqual({ image: 'ZmFrZS1pbWFnZQ==' });

    await waitFor(() => expect(result.current.isReliable).toBe(true));
    expect(result.current.checking).toBe(false);
    // The exact bytes that were just POSTed and confirmed reliable — App.tsx
    // stages this for Send rather than re-capturing live.
    expect(result.current.lastCheckedFrame).toBe('ZmFrZS1pbWFnZQ==');
  });

  it('reports not reliable when the backend says so, and does not expose that frame as lastCheckedFrame', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ reliable: false, confidence: 40, wordCount: 5 }),
    }));

    const { result } = renderHook(() =>
      useReliabilityApi({ videoRef, baseApiUrl: API_BASE_URL, enabled: true, intervalMs: NEVER_AGAIN_MS }),
    );

    await waitFor(() => expect(result.current.isReliable).toBe(false));
    expect(result.current.lastCheckedFrame).toBeNull();
  });

  it('reports not reliable (rather than throwing) when the request fails', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 500 });
    vi.stubGlobal('fetch', fetchMock);

    const { result } = renderHook(() =>
      useReliabilityApi({ videoRef, baseApiUrl: API_BASE_URL, enabled: true, intervalMs: NEVER_AGAIN_MS }),
    );

    // isReliable starts false by default, so waiting on it alone could
    // resolve trivially before the fetch even settles — wait for the call
    // to happen, then for `checking` to flip back off, before asserting.
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(result.current.checking).toBe(false));
    expect(result.current.isReliable).toBe(false);
  });

  it('reports not reliable (rather than throwing) on a network error', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('network down'));
    vi.stubGlobal('fetch', fetchMock);

    const { result } = renderHook(() =>
      useReliabilityApi({ videoRef, baseApiUrl: API_BASE_URL, enabled: true, intervalMs: NEVER_AGAIN_MS }),
    );

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(result.current.checking).toBe(false));
    expect(result.current.isReliable).toBe(false);
  });

  it('resets to not reliable when disabled again', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ reliable: true }),
    }));

    const { result, rerender } = renderHook(
      ({ enabled }) => useReliabilityApi({ videoRef, baseApiUrl: API_BASE_URL, enabled, intervalMs: NEVER_AGAIN_MS }),
      { initialProps: { enabled: true } },
    );

    await waitFor(() => expect(result.current.isReliable).toBe(true));
    expect(result.current.lastCheckedFrame).toBe('ZmFrZS1pbWFnZQ==');

    rerender({ enabled: false });
    expect(result.current.isReliable).toBe(false);
    expect(result.current.lastCheckedFrame).toBeNull();
  });
});
