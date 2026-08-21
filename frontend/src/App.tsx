import { useEffect, useRef, useState } from 'react';
import { useCamera } from './hooks/useCamera';
import { useReadingApi } from './hooks/useReadingApi';
import { useFrameCapture, DEFAULT_FOCUS_THRESHOLD } from './hooks/useFrameCapture';
import { useReliabilityApi } from './hooks/useReliabilityApi';
import { CameraView } from './components/CameraView';
import { CaptureStatusHint } from './components/CaptureStatusHint';
import { CaptureToggleButton } from './components/CaptureToggleButton';
import { ExitButton } from './components/ExitButton';
import { SendButton } from './components/SendButton';
import { RecaptureButton } from './components/RecaptureButton';
import { ResultPanel } from './components/ResultPanel';
import { deriveCapturePhase } from './lib/capturePhase';
import './App.css';

const EXTRACT_API_URL = import.meta.env.VITE_EXTRACT_API_URL ?? '';

export default function App() {
  const { videoRef, status: cameraStatus, error: cameraError, start, stop } = useCamera();
  const { lastResult, lastError, sendFrame, reset } = useReadingApi(EXTRACT_API_URL);
  const [capturing, setCapturing] = useState(false);
  const [awaitingResult, setAwaitingResult] = useState(false);
  // Sticks once a frame becomes ready to send (see the effect below) so the
  // preview holds still for review instead of continuing to live-update.
  // Cleared by Recapture, by sending, or by ending the session — never by
  // the readiness checks alone, so a moment's hand-shake right after
  // staling doesn't yank the frozen preview out from under the reader.
  const [staled, setStaled] = useState(false);
  // The exact frame staged at the moment staling kicks in (see the effect
  // below, which prefers useReliabilityApi's `lastCheckedFrame` — the
  // literal bytes the backend already confirmed reliable) — Send reuses
  // these rather than re-capturing live, so what actually gets sent always
  // matches what was verified. Without this, captureNow() read straight
  // from the still-live <video> element at click-time; since staling also
  // pauses the checking loop (nothing left to warn the reader the live
  // camera has drifted), a hand-shake during the staled window meant Send
  // silently shipped a blurrier, unverified frame instead.
  const stagedFrameRef = useRef<string | null>(null);
  // Mirrors `staled` for the staging effect below to read without being a
  // reactive dependency of it — see that effect's comment for why.
  const staledRef = useRef(false);

  const ready = cameraStatus === 'ready';

  // Derived straight from lastResult — not tracked as separate state.
  // Previously App.tsx tracked a `playingAudio` boolean fed by the
  // <audio>'s play/pause/ended events, which was flaky: gating on "is it
  // literally playing right now" meant capture/button state could bounce
  // on pause events that fire for buffering or seeking, not just an
  // intentional stop. This is stable instead — true from the moment a
  // result with audio arrives until it's cleared (only on `ended`, see
  // handleAudioEnded below), regardless of whether playback is paused at
  // any given instant. Text-only results (no audioUrl) never set this, so
  // they don't disable capture at all — there's nothing to wait out.
  const hasAudioResult = Boolean(lastResult?.audioUrl);

  // Also paused while an audio result hasn't finished playing, or once the
  // preview has staled — nothing left to capture/check once a frame is
  // already locked in for review, and it saves the network/CPU cost of
  // sampling and polling for no reason (this used to keep running behind
  // the frozen preview, a real bug: the reliability endpoint kept getting
  // hit every ~2s even though nothing on screen was changing).
  const { isFocused, lastSharpness, captureNow } = useFrameCapture({
    videoRef,
    enabled: capturing && ready && !awaitingResult && !hasAudioResult && !staled,
    focusThreshold: DEFAULT_FOCUS_THRESHOLD,
  });

  // Second, more expensive readiness check: the backend's own OCR
  // confidence (Textract), polled over the network rather than run
  // on-device. Only enabled once already sharpness-focused — no point
  // checking a frame already known to be blurry.
  const { isReliable: isTextReliable, checking: checkingText, lastCheckedFrame } = useReliabilityApi({
    videoRef,
    baseApiUrl: EXTRACT_API_URL,
    enabled: capturing && ready && !awaitingResult && !hasAudioResult && !staled && isFocused,
  });

  // Once staled, both hooks above are paused — and useReliabilityApi
  // explicitly resets isReliable to false whenever it's disabled (correct
  // for "the camera moved off text", wrong here). So readiness is sticky
  // off `staled` itself rather than the raw (now-frozen/reset) hook
  // outputs: a frame that was ready enough to stale stays displayed as
  // ready until Recapture/Send/Exit says otherwise.
  const isReadyToSend = staled || (isFocused && isTextReliable);

  useEffect(() => {
    staledRef.current = staled;
  }, [staled]);

  // One-way trigger: staling only ever turns on here. Recapture/Send/Exit
  // are the only things that turn it back off (below), so a frame doesn't
  // un-stale on its own the instant sharpness or reliability flickers. This
  // deliberately does NOT list `staled` itself as a dependency — reading it
  // reactively would make this effect re-run the instant Recapture clears
  // it (still `isReadyToSend`, since that resolves live-focus timing is a
  // touch behind), immediately re-staling and undoing the tap. `staledRef`
  // lets it check "already staled" without being retriggered by that same
  // flag's own transitions.
  //
  // Also stages the frame right now, at the instant it's ready — prefers
  // `lastCheckedFrame` (the exact bytes the backend already confirmed
  // reliable) so what Send transmits later is precisely what was verified,
  // not a fresh re-capture that could've drifted in the meantime. Only
  // falls back to a live captureNow() if that's somehow unavailable.
  useEffect(() => {
    if (!isReadyToSend || staledRef.current) return;
    const frame = lastCheckedFrame ?? captureNow();
    if (!frame) return; // video not actually ready yet — stay live, try again next tick
    stagedFrameRef.current = frame;
    setStaled(true);
  }, [isReadyToSend, lastCheckedFrame, captureNow]);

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
      setStaled(false);
      stagedFrameRef.current = null;
      reset();
      return;
    }
    await start();
    setCapturing(true);
  };

  // User-triggered send: transmits the frame staged when the preview
  // staled (see the effect above) — exactly what's frozen on screen, not
  // whatever the live camera happens to see at the moment of the tap.
  // Falls back to a fresh live capture only for the rare race where Send
  // somehow renders a tick before staging has caught up.
  // Freezes the preview and shows a spinner for the duration of the
  // request. SendButton itself gates on isReadyToSend (only rendered once
  // both readiness checks pass), so by the time this fires the frame
  // should be sharp and OCR-reliable.
  const handleSend = async () => {
    const base64Jpeg = stagedFrameRef.current ?? captureNow();
    if (!base64Jpeg) return; // camera not ready yet

    setStaled(false);
    stagedFrameRef.current = null;
    setAwaitingResult(true);
    await sendFrame(base64Jpeg);
    setAwaitingResult(false);
  };

  // "Not this one" — drop the staled preview and go back to a live feed
  // without sending anything or ending the session.
  const handleRecapture = () => {
    stagedFrameRef.current = null;
    setStaled(false);
  };

  // Audio finished playing through — the one unambiguous "done reviewing"
  // signal (see hasAudioResult's comment above for why not pause/play).
  // Clearing the result also clears hasAudioResult, which is what actually
  // resumes capture and un-blanks the camera for the next page.
  const handleAudioEnded = () => reset();

  return (
    <div className="app">
      {/* Hidden — only used as the pixel source for the preview canvas and frame capture. */}
      <video ref={videoRef} className="camera-source" playsInline muted autoPlay />
      {/* Frozen (and greyed, via CameraView) whenever capture/checking is
          paused: a request in flight, the preview staled, or an audio
          result hasn't finished playing — not just "in flight", so the
          visual always matches whether anything is actually being sampled
          right now. isFocused/isTextReliable are passed the same
          sticky-while-staled way as CaptureStatusHint below, so the guide
          box color and the pill text can never disagree. While an audio
          result is unfinished specifically, `blank` goes further than
          `frozen`'s dim/grey — the canvas clears outright, since there's
          nothing meaningful left to show. */}
      <CameraView
        videoRef={videoRef}
        isFocused={staled || isFocused}
        isTextReliable={staled || isTextReliable}
        checkingText={checkingText}
        active={capturing}
        frozen={awaitingResult || staled || hasAudioResult}
        blank={hasAudioResult}
      />
      <CaptureStatusHint
        phase={phase}
        isFocused={staled || isFocused}
        sharpness={lastSharpness}
        focusThreshold={DEFAULT_FOCUS_THRESHOLD}
        isTextReliable={staled || isTextReliable}
        checkingText={checkingText}
        hasAudioResult={hasAudioResult}
      />
      <ExitButton phase={phase} onExit={toggleCapture} />

      <div className="controls">
        <CaptureToggleButton capturing={capturing} onToggle={toggleCapture} />
        <SendButton phase={phase} ready={isReadyToSend} hasAudioResult={hasAudioResult} onSend={handleSend} />
        <RecaptureButton visible={isReadyToSend} onRecapture={handleRecapture} />
      </div>

      {cameraError && <p className="banner-error">Camera error: {cameraError}</p>}
      {!EXTRACT_API_URL && <p className="banner-error">Set VITE_EXTRACT_API_URL in .env.local to your extract API URL.</p>}

      <ResultPanel result={lastResult} error={lastError} onAudioEnded={handleAudioEnded} />
    </div>
  );
}
