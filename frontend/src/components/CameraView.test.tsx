import { useRef } from 'react';
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { CameraView } from './CameraView';

function Wrapper({ active, blank = false }: { active: boolean; blank?: boolean }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  return (
    <>
      <video ref={videoRef} />
      <CameraView videoRef={videoRef} isFocused={false} isTextReliable={false} checkingText={false} active={active} frozen={false} blank={blank} />
    </>
  );
}

describe('CameraView', () => {
  it('clears the canvas (revealing the black CSS background) when active goes false', () => {
    const { container, rerender } = render(<Wrapper active={true} />);
    const canvas = container.querySelector('canvas')!;
    const ctx = canvas.getContext('2d')!;

    // Pre-fill with a non-black, non-transparent color to prove the effect
    // actually clears it, rather than the test just seeing an untouched canvas.
    canvas.width = 10;
    canvas.height = 10;
    ctx.fillStyle = 'red';
    ctx.fillRect(0, 0, 10, 10);
    expect(ctx.getImageData(0, 0, 1, 1).data[3]).toBe(255); // opaque before

    rerender(<Wrapper active={false} />);

    expect(ctx.getImageData(0, 0, 1, 1).data[3]).toBe(0); // transparent after — CSS black shows through
  });

  it('clears the canvas when `blank` goes true, even while still active (audio playing)', () => {
    const { container, rerender } = render(<Wrapper active={true} blank={false} />);
    const canvas = container.querySelector('canvas')!;
    const ctx = canvas.getContext('2d')!;

    canvas.width = 10;
    canvas.height = 10;
    ctx.fillStyle = 'red';
    ctx.fillRect(0, 0, 10, 10);
    expect(ctx.getImageData(0, 0, 1, 1).data[3]).toBe(255); // opaque before

    rerender(<Wrapper active={true} blank={true} />);

    expect(ctx.getImageData(0, 0, 1, 1).data[3]).toBe(0); // transparent — blanked even though still active
  });
});
