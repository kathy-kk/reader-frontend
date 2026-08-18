import { useCallback, useState } from 'react';
import { useCamera } from './hooks/useCamera';
import { useReadingApi } from './hooks/useReadingApi';
import { useFrameCapture } from './hooks/useFrameCapture';
import { CameraView } from './components/CameraView';
import { CaptureStatusHint, type CapturePhase } from './components/CaptureStatusHint';
import { ResultPanel } from './components/ResultPanel';
import './App.css';

const EXTRACT_API_URL = import.meta.env.VITE_EXTRACT_API_URL ?? '';

export default function App() {
  const { videoRef, status: cameraStatus, error: cameraError, start, stop } = useCamera();
  const { lastResult, lastError, sendFrame } = useReadingApi(EXTRACT_API_URL);
  const [capturing, setCapturing] = useState(false);
  const [awaitingResult, setAwaitingResult] = useState(false);

  const ready = cameraStatus === 'ready';

  // Freeze the preview and show a spinner for the duration of the request —
  // a plain REST call, so we know exactly when it starts and ends, unlike
  // the old WebSocket push-back flow which needed to watch for a message.
  const handleFrame = useCallback(async (base64Jpeg: string) => {
    setAwaitingResult(true);
    await sendFrame(base64Jpeg);
    setAwaitingResult(false);
  }, [sendFrame]);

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
      </div>

      {cameraError && <p className="banner-error">Camera error: {cameraError}</p>}
      {!EXTRACT_API_URL && <p className="banner-error">Set VITE_EXTRACT_API_URL in .env.local to your extract API URL.</p>}

      <ResultPanel result={lastResult} error={lastError} />
    </div>
  );
}
