import { describe, expect, it } from 'vitest';
import { drawFixtureOnCanvas } from '../test/loadFixtureImage';
import { frameToJpegBase64 } from './captureFrame';
import { laplacianVariance } from './sharpness';

describe('frameToJpegBase64', () => {
  it('encodes a real photo drawn on a canvas into valid JPEG bytes', async () => {
    const { canvas } = await drawFixtureOnCanvas('book-page.jpg');

    const base64 = frameToJpegBase64(canvas, 0.85);

    expect(base64.length).toBeGreaterThan(1000);
    expect(base64).toMatch(/^[A-Za-z0-9+/]+=*$/); // base64 alphabet only, no data: prefix leaked through

    // Decodes back to bytes starting with the real JPEG magic number (0xFFD8).
    const bytes = Buffer.from(base64, 'base64');
    expect(bytes[0]).toBe(0xff);
    expect(bytes[1]).toBe(0xd8);
  });
});

describe('laplacianVariance', () => {
  it('scores a real, in-focus photo of text well above the app\'s focus threshold', async () => {
    const { ctx, width, height } = await drawFixtureOnCanvas('book-page.jpg');

    const sharpness = laplacianVariance(ctx, width, height);

    // This fixture is a sharp, well-lit real photo, so it should clear the
    // app's focusThreshold (45, tuned from real device readings) by a wide
    // margin — 150 here isn't the app's threshold, just a much higher bar
    // that a real in-focus photo should still comfortably clear, so a
    // regression here means the scorer itself is broken, not just mis-tuned.
    expect(sharpness).toBeGreaterThan(150);
  });
});
