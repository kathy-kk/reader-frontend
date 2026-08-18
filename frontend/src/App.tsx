import { useState } from 'react';
import { useCamera } from './hooks/useCamera';
import { useReadingSocket } from './hooks/useReadingSocket';
import { useFrameCapture } from './hooks/useFrameCapture';
import { CameraView } from './components/CameraView';
import { ResultPanel } from './components/ResultPanel';
import './App.css';

const WS_URL = import.meta.env.VITE_WS_URL ?? '';

export default function App() {
  const { videoRef, status: cameraStatus, error: cameraError, start, stop } = useCamera();
  const { status: socketStatus, lastResult, lastError, sendFrame } = useReadingSocket(WS_URL);
  const [capturing, setCapturing] = useState(false);

  const { isFocused } = useFrameCapture({
    videoRef,
    enabled: capturing && cameraStatus === 'ready' && socketStatus === 'open',
    onFrame: sendFrame,
  });

  const toggleCapture = async () => {
    if (capturing) {
      stop();
      setCapturing(false);
      return;
    }
    await start();
    setCapturing(true);
  };

  return (
    <div className="app">
      {/* Hidden — only used as the pixel source for the preview canvas and frame capture. */}
      <video ref={videoRef} className="camera-source" playsInline muted autoPlay />
      <CameraView videoRef={videoRef} isFocused={isFocused} active={capturing} />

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
