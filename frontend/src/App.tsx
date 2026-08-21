import { useState } from 'react';
import { useCamera } from './hooks/useCamera';
import { useReadingApi } from './hooks/useReadingApi';
import { useFrameCapture, DEFAULT_FOCUS_THRESHOLD } from './hooks/useFrameCapture';
import { useReliabilityApi } from './hooks/useReliabilityApi';
import { CameraView } from './components/CameraView';
import { CaptureStatusHint } from './components/CaptureStatusHint';
import { CaptureToggleButton } from './components/CaptureToggleButton';
import { ExitButton } from './components/ExitButton';
import { SendButton } from './components/SendButton';
import { ResultPanel } from './components/ResultPanel';
import { deriveCapturePhase } from './lib/capturePhase';
import './App.css';

const EXTRACT_API_URL = import.meta.env.VITE_EXTRACT_API_URL ?? '';

export default function App() {
  const { videoRef, status: cameraStatus, error: cameraError, start, stop } = useCamera();
  const { lastResult, lastError, sendFrame, reset } = useReadingApi(EXTRACT_API_URL);
  const [capturing, setCapturing] = useState(false);
  const [awaitingResult, setAwaitingResult] = useState(false);
  const [playingAudio, setPlayingAudio] = useState(false);

  const ready = cameraStatus === 'ready';

  const { isFocused, lastSharpness, captureNow } = useFrameCapture({
    videoRef,
    enabled: capturing && ready && !awaitingResult,
    focusThreshold: DEFAULT_FOCUS_THRESHOLD,
  });

  // Second, more expensive readiness check: the backend's own OCR
  // confidence (Textract), polled over the network rather than run
  // on-device. Only enabled once already sharpness-focused — no point
  // checking a frame already known to be blurry.
  const { isReliable: isTextReliable, checking: checkingText } = useReliabilityApi({
    videoRef,
    baseApiUrl: EXTRACT_API_URL,
    enabled: capturing && ready && !awaitingResult && isFocused,
  });

  const isReadyToSend = isFocused && isTextReliable;

  const phase = deriveCapturePhase({ capturing, ready, awaitingResult });

  // Fully ends the session — stops the camera, back to idle. Always clears
  // the last result too, not just when audio happened to be playing:
  // leftover text (with or without audio, playing or not) is stale the
  // moment the session ends, and reset() is also what unmounts
  // ResultPanel's <audio> element, which is what actually stops playback
  // if it was still going.
  const toggleCapture = async () => {
    if (capturing) {
      stop();
      setCapturing(false);
      setAwaitingResult(false);
      setPlayingAudio(false);
      reset();
      return;
    }
    await start();
    setCapturing(true);
  };

  // User-triggered send: grabs whatever's on screen right now and POSTs
  // it. Freezes the preview and shows a spinner for the duration of the
  // request. SendButton itself gates on isReadyToSend (only rendered once
  // both readiness checks pass), so by the time this fires the frame
  // should be sharp and OCR-reliable.
  const handleSend = async () => {
    const base64Jpeg = captureNow();
    if (!base64Jpeg) return; // camera not ready yet

    setAwaitingResult(true);
    await sendFrame(base64Jpeg);
    setAwaitingResult(false);
  };

  return (
    <div className="app">
      {/* Hidden — only used as the pixel source for the preview canvas and frame capture. */}
      <video ref={videoRef} className="camera-source" playsInline muted autoPlay />
      <CameraView videoRef={videoRef} isFocused={isFocused} active={capturing} frozen={awaitingResult} />
      <CaptureStatusHint
        phase={phase}
        isFocused={isFocused}
        sharpness={lastSharpness}
        focusThreshold={DEFAULT_FOCUS_THRESHOLD}
        isTextReliable={isTextReliable}
        checkingText={checkingText}
      />
      <ExitButton phase={phase} onExit={toggleCapture} />

      <div className="controls">
        <CaptureToggleButton capturing={capturing} onToggle={toggleCapture} />
        <SendButton phase={phase} ready={isReadyToSend} playingAudio={playingAudio} onSend={handleSend} />
      </div>

      {cameraError && <p className="banner-error">Camera error: {cameraError}</p>}
      {!EXTRACT_API_URL && <p className="banner-error">Set VITE_EXTRACT_API_URL in .env.local to your extract API URL.</p>}

      <ResultPanel result={lastResult} error={lastError} onAudioPlayingChange={setPlayingAudio} />
    </div>
  );
}
