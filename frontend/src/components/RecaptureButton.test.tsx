import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { RecaptureButton } from './RecaptureButton';

describe('RecaptureButton', () => {
  it('is hidden while the preview is not staled', () => {
    render(<RecaptureButton visible={false} onRecapture={() => {}} />);

    expect(screen.queryByRole('button', { name: 'Recapture' })).not.toBeInTheDocument();
  });

  it('shows once the preview has staled', () => {
    render(<RecaptureButton visible={true} onRecapture={() => {}} />);

    expect(screen.getByRole('button', { name: 'Recapture' })).toBeInTheDocument();
  });

  it('calls onRecapture when tapped', () => {
    const onRecapture = vi.fn();
    render(<RecaptureButton visible={true} onRecapture={onRecapture} />);

    fireEvent.click(screen.getByRole('button', { name: 'Recapture' }));

    expect(onRecapture).toHaveBeenCalledTimes(1);
  });
});
