# reading-frontend

Mobile web client for the [reading](../reading) app: points the device
camera at text, POSTs frames to the backend's `TextExtractStack` REST API,
and plays back the extracted text + synthesized audio it returns.

The actual npm package lives in [`frontend/`](frontend/).

## Setup

```sh
cd frontend
npm install
cp .env.example .env.local   # set VITE_EXTRACT_API_URL to your deployed ExtractApiUrl
npm run dev
```

`getUserMedia` (camera access) requires a secure context — `localhost` is
fine for dev, but testing on a real phone over LAN needs HTTPS.

## Testing

```sh
npm test          # vitest run — single pass, CI-friendly
npm run test:watch
```

Vitest + jsdom, with the `canvas` npm package (node-canvas) installed so
`HTMLCanvasElement.getContext('2d')`/`drawImage`/`toDataURL` do *real*
pixel rendering in tests, not a stub. Two jsdom quirks worth knowing if you
add more tests like these:
- jsdom never fires `Image.onload`/`onerror` at all — even for inline
  `data:` URIs — unless `resources: 'usable'` is set (see
  `vite.config.ts`'s `test.environmentOptions.jsdom`); without it,
  anything awaiting an image load just hangs until the test times out.
- jsdom doesn't implement real media playback — `HTMLMediaElement.play()`
  returns `undefined` instead of a Promise (real browsers always return
  one), which breaks any code calling `.catch()` on it. Stubbed in
  `src/test/setup.ts`.

There's no way to simulate an actual `<video>` camera feed outside a real
browser — jsdom doesn't decode video — so the tests exercise what *can* be
faithfully tested with real data instead:

- **`src/lib/captureFrame.test.ts`** — draws a real photo (`src/test/fixtures/book-page.jpg`) onto a canvas and confirms `frameToJpegBase64` produces valid JPEG bytes, and `laplacianVariance` scores it well above the app's focus threshold.
- **`src/hooks/useReadingApi.test.ts`** — takes that same real, canvas-encoded photo and feeds it through `useReadingApi().sendFrame()` with a mocked `fetch`, asserting the extract API actually gets POSTed with that exact image data, plus the error and missing-URL paths.
- **`src/lib/capturePhase.test.ts`** — unit tests for `deriveCapturePhase`, the pure function behind idle/watching/processing: watching only when `capturing && ready && !awaitingResult`, idle before the camera's up, processing while a request's in flight.
- **`src/components/SendButton.test.tsx`** — confirms the button actually renders/doesn't render (not just disabled — genuinely absent from the DOM) for every combination of phase, focus state, and audio-playing, plus that tapping it fires `onSend`.
- **`src/components/ResultPanel.test.tsx`** — fires `play`/`pause`/`ended` on the `<audio>` element and confirms `onAudioPlayingChange` reports the right boolean each time.
- **`src/components/CaptureToggleButton.test.tsx`** — confirms "Start reading" shows before capturing, and that it's hidden for the rest of the session once capturing starts (no other label — see below).
- **`src/components/CaptureStatusHint.test.tsx`** — confirms the pill is hidden while idle, shows the spinner (no score) while processing, and shows `score/threshold` for both the focused and blurry states.
- **`src/components/ExitButton.test.tsx`** — confirms it's only rendered in the watching phase (hidden idle/processing) and that tapping it fires `onExit`.
- **`src/components/CameraView.test.tsx`** — pre-fills the canvas with a real pixel, toggles `active` to false, and confirms via `getImageData` that it's actually cleared (transparent alpha), not just that no error was thrown.
- **`src/hooks/useReliabilityApi.test.ts`** — mocks `../lib/captureFrame` (same jsdom video-decoding limitation as elsewhere) and `fetch` to test the polling hook: doesn't poll while disabled, POSTs to `/api/v1/reliable` with the encoded frame as soon as enabled, reports the backend's `reliable` flag both ways, survives a failed/rejected request without throwing, and resets to not-reliable when disabled again. One flakiness lesson worth keeping in mind for hooks like this: `isReliable` defaults to `false`, so `waitFor(() => isReliable === false)` can resolve trivially *before* the mocked fetch even settles — the error-path tests wait on the fetch mock's call count and `checking` flipping back off first, not on `isReliable` alone.
- **`src/App.test.tsx`** — mocks `useCamera`/`useFrameCapture`/`useReliabilityApi` (none of what they need — real getUserMedia, video decoding, or a live network poll — is available/desirable in a test) and mocks `fetch`, then drives the actual UI: Start reading → button hides itself, "Exit" (top-left) appears → Send → text renders, "Exit" still the only way back → press it → text is gone, back to "Start reading". Caught a real bug earlier in this flow: `toggleCapture` only called `useReadingApi`'s `reset()` when audio happened to be playing, so text-only results lingered on screen after ending the session.

`src/test/loadFixtureImage.ts` is the shared helper the first two use to
decode the fixture onto a real canvas.

## How it works

- **`hooks/useCamera.ts`** — requests the back camera (`facingMode: environment`) via `getUserMedia`.
- **`components/CameraView.tsx`** — draws the live video onto a `<canvas>` every animation frame and overlays a focus guide box. Accepts a `frozen` prop that pauses copying new video frames in (leaving the last one on screen, dimmed) while a request is in flight. When `active` goes false (session ended), clears the canvas outright — otherwise it'd sit on a freeze-frame of the last thing seen instead of looking like idle.
- **`hooks/useFrameCapture.ts`** — every ~500ms, downscales a frame so its longer edge is 1200px (`lib/captureFrame.ts` — scales against `max(videoWidth, videoHeight)`, not just width, so portrait captures actually get downscaled) and scores it with a Laplacian-variance sharpness check (`lib/sharpness.ts`) to drive the live `isFocused` hint. Exposes `captureNow()`, which grabs + encodes whatever's on screen at the moment it's called.
- **`hooks/useReadingApi.ts`** — POSTs `{image}` to the backend's `/api/v1/extract` and awaits `{text, audioUrl}` (or `{error}`) in the same request/response. No persistent connection, no push-back plumbing, no per-message size limit to design around — a plain REST call, so `App.tsx` knows exactly when it starts and ends by just awaiting `sendFrame`.
- **`components/CaptureStatusHint.tsx`** — floating pill over the camera view: live focus hint ("Looks good — tap Send" / "Hold steady over the text", with the live sharpness shown as `score/threshold`, e.g. `(38/50)`, so the reader knows the actual trigger point, not just their current number) while watching, or a spinner ("Reading…") once Send has been pressed and `App.tsx` is awaiting the response. Hidden entirely when not capturing.
- **`components/SendButton.tsx`** — only actually rendered (not just disabled) when *all* of: watching phase, `ready` is true (both the sharpness *and* backend OCR-reliability checks below have passed), and no previous result's audio is still playing. So the button itself is the hard gate — press it and the frame is, by construction, in focus, OCR-reliable, network-idle, and not stepping on playback.
- **`components/CaptureToggleButton.tsx`** — "Start reading" only, in the bottom `.controls` bar next to `SendButton`. Hides itself the moment capturing begins and stays hidden for the rest of the session — no "Back"/"Stop" state at all here anymore, precisely because that label used to sit right next to `SendButton`, the exact spot most likely to catch an accidental tap.
- **`components/ExitButton.tsx`** — a small arrow button fixed to the top-left of the screen, deliberately far from the bottom controls. This is the *only* way to end the session once capturing starts, calling the same `toggleCapture` handler as the old bottom-button click did.
- **`components/ResultPanel.tsx`** — renders the extracted text and points an `<audio>` element straight at `result.audioUrl` (a presigned S3 URL — the backend synthesizes speech via Polly, uploads it to S3, and hands back a URL, so the browser fetches/streams it directly). Reports play/pause/ended back up via `onAudioPlayingChange`.

`App.tsx` tracks two flags around `handleSend` (which calls `captureNow()`
then `sendFrame`): `awaitingResult` (set for the duration of the request)
and `playingAudio` (driven by `ResultPanel`'s `onAudioPlayingChange`, so it
spans the *entire* playback, not just the network round trip). Both feed
into whether `SendButton` renders, so it stays hidden through processing
*and* through the audio actually being read aloud — not just while the
`fetch` is in flight.

`CaptureToggleButton` and `ExitButton` both call the same `toggleCapture`
handler and always perform the same action while capturing: fully end the
session (stop the camera, `useReadingApi`'s `reset()`, back to idle) —
unconditionally, not just when audio happened to be playing. `reset()`
clears `lastResult`, which both wipes the stale text (`App.test.tsx`
covers this — it used to linger after ending the session whenever there
was no audio in flight to trigger it) and unmounts `ResultPanel`'s
`<audio>` element, which is what actually stops playback if it was still
going, rather than just hiding a still-playing element.

The sharpness threshold (`useFrameCapture`'s `DEFAULT_FOCUS_THRESHOLD`,
currently 50) is a real gate — `SendButton` won't even render below it.
The hint pill shows the live score *against* that threshold, e.g. `Hold
steady over the text (38/50)`, not just the bare score — so it's explicit
what number actually needs to be reached, not just where things stand now.
`DEFAULT_FOCUS_THRESHOLD` is exported from `useFrameCapture.ts` specifically
so `App.tsx` can pass the same value to both the hook and
`CaptureStatusHint` without duplicating the number. Tune it against real
device readings if it feels wrong: point the camera at text you can and
can't actually read, watch the live score in the pill, and adjust from
that rather than guessing.

### Two-stage readiness: sharpness, then backend OCR reliability

Sharpness alone isn't a reliable proxy for "will Textract actually read
this" — a frame can look sharp per Laplacian variance while still OCRing
poorly (low contrast, odd lighting, a non-text subject in frame). Once
sharpness passes, `App.tsx` enables a second check via
**`hooks/useReliabilityApi.ts`**, which polls the backend's
`POST /api/v1/reliable` — a dedicated Lambda
(`reading` repo's `src/lambda/textReliableHandler.ts`) that runs the *same*
Textract `DetectDocumentText` call `textExtractHandler` uses for the real
extraction, but only to read its per-word `Confidence` field — no second
OCR engine, no Polly call, no S3 upload. It's reliable when average
confidence is above 70 *and* fewer than 30% of individual words are below
60 confidence; the word-ratio half matters on its own — a page with one
bold, easy heading (95%) and a paragraph of genuinely blurry body text
(40%) can still average above 70, and the ratio check is what catches
that case the average alone would miss.

This replaced an earlier version that ran the same check with
[tesseract.js](https://github.com/naptha/tesseract.js) **client-side**,
reverted for being too slow on real phone hardware — real OCR is
CPU-heavy work, and a phone's CPU is a lot weaker than a laptop's. Moving
the OCR itself to the backend (Textract, not Tesseract) trades that for
network round-trip time instead, which in practice is the better trade:
Textract typically responds in well under a second, this endpoint does no
Polly/S3 work to add latency, and the phone's own CPU/battery stay
untouched.

`App.tsx` combines both into `isReadyToSend = isFocused && isTextReliable`,
which is what actually drives `SendButton` (its prop is named `ready`, not
`isFocused`, to reflect that it's the combined signal) and the hint pill's
four watching-phase states: blurry (`Hold steady... (38/50)`) → sharp but
still checking (`Checking text clarity…`) → sharp but the backend came
back unreliable (`Text unclear — try repositioning`) → both checks passed
(`Looks good — tap Send (62/50)`).

`useReliabilityApi` mirrors `useFrameCapture`'s "never overlap" guard (an
in-flight ref skips a tick entirely if the previous check hasn't resolved
yet) and is gated on `isFocused`, same as before — no point polling a
frame already known to be blurry. Checked every ~2s, much slower than the
~500ms sharpness sampling, since this one's a real network request.

### Why REST instead of WebSocket

This app used to hold a persistent WebSocket connection to the backend,
sending frames and having results pushed back asynchronously. That
architecture ran into API Gateway WebSocket's hard, non-adjustable 32KB
**per-frame** limit — confirmed live in testing — on both directions: the
camera frame going in, and later the synthesized-audio response coming
back out (fixed at the time by moving audio delivery to a presigned S3 URL
instead of inline bytes). Switching to a plain REST POST sidesteps the
whole problem: API Gateway (HTTP API) + Lambda's synchronous payload limit
is ~6MB, comfortably larger than anything a camera-captured JPEG needs to
be, and the request/response model matches this app's actual usage
pattern (one frame in, one result out) more directly than a persistent
connection ever did.

## Deploying (CDK)

The repo root is a *separate* CDK app from `frontend/` — it just hosts the
already-built static site. Layout:

```
reading-frontend/
├── frontend/                          # Vite app — builds to frontend/dist
├── src/lambda/staticSiteHandler.ts    # serves frontend/dist out of its own Lambda package
├── iac/frontendHostingStack.ts        # HTTP API Gateway + Lambda
├── bin/main.ts
├── cdk.json
└── package.json                       # CDK deps only — unrelated to frontend/package.json
```

`FrontendHostingStack` serves the site through **API Gateway (HTTP API) +
Lambda** rather than S3 + CloudFront — no CloudFront distribution involved.
The `afterBundling` hook on the Lambda copies `frontend/dist` straight into
the function's deployment package alongside `staticSiteHandler.ts`, which
serves files from there at request time (with a SPA fallback to
`index.html` for unknown paths). This still gets you the HTTPS
`getUserMedia` (camera access) needs — API Gateway's `execute-api` domain
is TLS-terminated by AWS by default — without CloudFront, which some AWS
accounts need a support-ticket verification to use (see the "Access
denied ... Your account must be verified" error). No CDN/edge caching this
way, but for a small single-bundle app that's a non-issue; swap back to
S3 + CloudFront later if that ever matters (see git history for that
version).

```sh
npm install
cp frontend/.env.example frontend/.env.local   # set VITE_EXTRACT_API_URL once
npm run deploy   # = npm run build:frontend && cdk deploy
```

`npm run build:frontend` alone (re)builds `frontend/dist`; `cdk deploy`
alone re-deploys whatever is currently sitting in `frontend/dist`, without
rebuilding — use `npm run deploy` when you've changed the app. Same
`AWS_ACCOUNT` / `AWS_REGION` env vars as the backend (`reading`) repo, set
independently — this stack has no dependency on anything in that repo.
Every deploy replaces the Lambda's code, so there's no stale-cache issue to
worry about.

Open the `SiteUrl` output on your phone, allow camera access, and start
reading. `VITE_EXTRACT_API_URL` is baked into the JS bundle at `npm run
build` time (from `frontend/.env.local`), not read at runtime — if the
backend's API URL ever changes, update `.env.local` and run `npm run
deploy` again.
