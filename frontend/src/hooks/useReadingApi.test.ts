import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { drawFixtureOnCanvas } from '../test/loadFixtureImage';
import { frameToJpegBase64 } from '../lib/captureFrame';
import { useReadingApi } from './useReadingApi';

const API_BASE_URL = 'https://example.execute-api.ap-southeast-2.amazonaws.com';

describe('useReadingApi.sendFrame', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('POSTs a frame captured from a real picture on canvas to the extract API', async () => {
    // 1. Simulate "a picture displayed on canvas" using a real captured
    // photo (book-page.jpg), not a synthetic stub — same code path
    // useFrameCapture uses: draw onto a canvas, then encode.
    const { canvas } = await drawFixtureOnCanvas('book-page.jpg');
    const imageBase64 = frameToJpegBase64(canvas);

    // 2. Stub the network call instead of hitting the real deployed API.
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        text: 'When Mei Mei had finished her bottle...',
        audioUrl: 'https://example-bucket.s3.amazonaws.com/audio/test.mp3',
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    // 3. Send it through the same hook App.tsx uses.
    const { result } = renderHook(() => useReadingApi(API_BASE_URL));

    let sent = false;
    await act(async () => {
      sent = await result.current.sendFrame(imageBase64);
    });

    // 4. The API was actually called, with this exact image data.
    expect(sent).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe(`${API_BASE_URL}/api/v1/extract`);
    expect(options.method).toBe('POST');
    expect(JSON.parse(options.body)).toEqual({ image: imageBase64 });

    // 5. And the result state reflects what the API returned.
    expect(result.current.lastResult).toEqual({
      text: 'When Mei Mei had finished her bottle...',
      audioUrl: 'https://example-bucket.s3.amazonaws.com/audio/test.mp3',
    });
    expect(result.current.lastError).toBeNull();
  });

  it('surfaces an error and leaves lastResult unset when the API call fails', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      json: async () => ({ error: 'Internal execution breakdown' }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const { result } = renderHook(() => useReadingApi(API_BASE_URL));

    await act(async () => {
      await result.current.sendFrame('dGVzdA=='); // arbitrary base64 — error path doesn't depend on real image data
    });

    expect(result.current.lastResult).toBeNull();
    expect(result.current.lastError).toBe('Internal execution breakdown');
  });

  it('does not call fetch when the API URL is unset', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const { result } = renderHook(() => useReadingApi(''));

    await act(async () => {
      await result.current.sendFrame('dGVzdA==');
    });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.current.lastError).toMatch(/VITE_EXTRACT_API_URL/);
  });

  it('reset() clears both lastResult and lastError', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ text: 'Some text', audioUrl: 'https://example.com/audio.mp3' }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const { result } = renderHook(() => useReadingApi(API_BASE_URL));

    await act(async () => {
      await result.current.sendFrame('dGVzdA==');
    });
    expect(result.current.lastResult).not.toBeNull();

    act(() => {
      result.current.reset();
    });

    expect(result.current.lastResult).toBeNull();
    expect(result.current.lastError).toBeNull();
  });
});
