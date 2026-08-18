/**
 * Sharpness estimate via variance of the Laplacian. A sharp, in-focus image
 * has high-variance edges; a blurry one is flat. Higher = more in-focus.
 * Cheap enough to run on an ~800px-wide frame on every capture tick.
 */
export function laplacianVariance(ctx: CanvasRenderingContext2D, width: number, height: number): number {
  const { data } = ctx.getImageData(0, 0, width, height);
  const gray = new Float32Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    gray[i] = 0.299 * r + 0.587 * g + 0.114 * b;
  }

  let sum = 0;
  let sumSq = 0;
  let n = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const laplacian = 4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - width] - gray[i + width];
      sum += laplacian;
      sumSq += laplacian * laplacian;
      n++;
    }
  }

  const mean = sum / n;
  return sumSq / n - mean * mean;
}
