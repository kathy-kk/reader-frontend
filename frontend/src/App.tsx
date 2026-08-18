import { useCallback, useEffect, useState } from 'react';
import { useCamera } from './hooks/useCamera';
import { useReadingSocket } from './hooks/useReadingSocket';
import { useFrameCapture } from './hooks/useFrameCapture';
import { CameraView } from './components/CameraView';
import { CaptureStatusHint, type CapturePhase } from './components/CaptureStatusHint';
import { ResultPanel } from './components/ResultPanel';
import './App.css';

const WS_URL = import.meta.env.VITE_WS_URL ?? '';

export default function App() {
  const { videoRef, status: cameraStatus, error: cameraError, start, stop } = useCamera();
  const { status: socketStatus, lastResult, lastError, sendFrame } = useReadingSocket(WS_URL);
  const [capturing, setCapturing] = useState(false);
  const [awaitingResult, setAwaitingResult] = useState(false);

  const ready = cameraStatus === 'ready' && socketStatus === 'open';

  // Freeze the preview and show a spinner from the moment a frame is sent
  // until the next result (or error) comes back down the socket.
  const handleFrame = useCallback((base64Jpeg: string) => {
    if (sendFrame(base64Jpeg)) setAwaitingResult(true);
  }, [sendFrame]);

  useEffect(() => {
    if (lastResult || lastError) setAwaitingResult(false);
  }, [lastResult, lastError]);

  const { isFocused, lastSharpness } = useFrameCapture({
    videoRef,
    enabled: capturing && ready && !awaitingResult,
    onFrame: handleFrame,
  });

  const phase: CapturePhase = !capturing ? 'idle' : awaitingResult ? 'processing' : 'watching';

  const toggleCapture = async () => {
    if (capturing) {
      stop();
      setCapturing(false);
      setAwaitingResult(false);
      return;
    }
    await start();
    setCapturing(true);
  };

  return (
    <div className="app">
      {/* Hidden — only used as the pixel source for the preview canvas and frame capture. */}
      <video ref={videoRef} className="camera-source" playsInline muted autoPlay />
      <CameraView videoRef={videoRef} isFocused={isFocused} active={capturing} frozen={awaitingResult} />
      <CaptureStatusHint phase={phase} isFocused={isFocused} sharpness={lastSharpness} />

      <div className="controls">
        <button onClick={toggleCapture} className="capture-button">
          {capturing ? 'Stop' : 'Start reading'}
        </button>
        <span className={`status-dot status-${socketStatus}`} title={`Socket: ${socketStatus}`} />
      </div>

      {cameraError && <p className="banner-error">Camera error: {cameraError}</p>}
      {!WS_URL && <p className="banner-error">Set VITE_WS_URL in .env.local to your WebSocket API URL.</p>}

      <ResultPanel result={lastResult} error={lastError} />
    </div>
  );
}
