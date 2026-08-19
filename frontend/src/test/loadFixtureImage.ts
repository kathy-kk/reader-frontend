import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const FIXTURES_DIR = join(__dirname, 'fixtures');

/**
 * Loads a fixture image (e.g. book-page.jpg — a real captured photo, not a
 * synthetic test pattern) as an `HTMLImageElement`, decoded via jsdom's
 * `canvas` (node-canvas) integration — real pixel data, not a stub.
 */
export function loadFixtureImage(filename: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const bytes = readFileSync(join(FIXTURES_DIR, filename));
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to decode fixture image: ${filename}`));
    img.src = `data:image/jpeg;base64,${bytes.toString('base64')}`;
  });
}

/** Draws a fixture image onto a same-sized canvas and returns both. */
export async function drawFixtureOnCanvas(filename: string): Promise<{
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
}> {
  const img = await loadFixtureImage(filename);
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0);
  return { canvas, ctx, width: img.width, height: img.height };
}
