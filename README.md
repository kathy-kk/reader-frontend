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
- **`src/lib/readinessState.test.ts`** — unit tests for `deriveReadinessState`, the pure function behind blurry/checking/unreliable/ready (see below); plus `READINESS_GUIDE_COLOR` pinned to the exact hex App.css uses for each `.status-hint--*`'s `color`, gives "blurry"/"unreliable" the same color as each other (matching `CaptureStatusHint`'s shared CSS class for both), and gives "checking"/"ready" each a distinct color.
- **`src/components/SendButton.test.tsx`** — confirms the button actually renders/doesn't render (not just disabled — genuinely absent from the DOM) for every combination of phase, focus state, and `hasAudioResult`, plus that tapping it fires `onSend`.
- **`src/components/ResultPanel.test.tsx`** — confirms `onAudioEnded` fires on the `<audio>` element's `ended` event, and confirms it does *not* fire on `play`/`pause` — only `ended` counts as "done reviewing" (see below for why).
- **`src/components/CaptureToggleButton.test.tsx`** — confirms "Start reading" shows before capturing, and that it's hidden for the rest of the session once capturing starts (no other label — see below).
- **`src/components/CaptureStatusHint.test.tsx`** — confirms the pill is hidden while idle, shows the spinner (no score) while processing, shows `score/threshold` for both the focused and blurry states, and shows "Capture paused — reviewing result" (taking priority over "Looks good") while `hasAudioResult` is true — but processing still wins over that if somehow both were true.
- **`src/components/ExitButton.test.tsx`** — confirms it's only rendered in the watching phase (hidden idle/processing) and that tapping it fires `onExit`.
- **`src/components/CameraView.test.tsx`** — pre-fills the canvas with a real pixel, toggles `active` to false, and confirms via `getImageData` that it's actually cleared (transparent alpha), not just that no error was thrown; same check for `blank` going true while still `active`.
- **`src/components/RecaptureButton.test.tsx`** — confirms it's absent when not staled, present when staled, and calls `onRecapture` when tapped.
- **`src/hooks/useReliabilityApi.test.ts`** — mocks `../lib/captureFrame` (same jsdom video-decoding limitation as elsewhere) and `fetch` to test the polling hook: doesn't poll while disabled, POSTs to `/api/v1/reliable` with the encoded frame as soon as enabled, reports the backend's `reliable` flag both ways plus the exact `lastCheckedFrame` bytes on success (`null` on a false/failed/network-error result), survives a failed/rejected request without throwing, and resets both `isReliable` and `lastCheckedFrame` when disabled again. One flakiness lesson worth keeping in mind for hooks like this: `isReliable` defaults to `false`, so `waitFor(() => isReliable === false)` can resolve trivially *before* the mocked fetch even settles — the error-path tests wait on the fetch mock's call count and `checking` flipping back off first, not on `isReliable` alone.
- **`src/App.test.tsx`** — mocks `useCamera`/`useFrameCapture`/`useReliabilityApi` (none of what they need — real getUserMedia, video decoding, or a live network poll — is available/desirable in a test) as `vi.fn()`s (not plain objects) so tests can also inspect what `enabled` App.tsx passed on the latest call, and mocks `fetch`, then drives the actual UI: Start reading → button hides itself, "Exit" (top-left) appears → Send → text renders, "Exit" still the only way back → press it → text is gone, back to "Start reading". Also covers: the preview stales (Recapture appears) as soon as a frame is ready; staling pauses both readiness hooks while keeping Send visible; Recapture resumes them and un-stales without sending or ending the session; Send un-stales too; capture disables and the canvas blanks (pre-filled with a real pixel first, same `getImageData` technique as `CameraView.test.tsx`) *the instant an audio result arrives* — no `play` event needed, since it's derived from `lastResult` — and stays that way through repeated `play`/`pause` firings, only clearing on `ended`; a text-only result (no `audioUrl`) never disables capture at all; and — the frame-drift fix — Send transmits `useReliabilityApi`'s `lastCheckedFrame` when available, falling back to whatever was staged via `captureNow()` at stale-time otherwise, never a fresh live re-capture. Caught two real bugs in this flow: `toggleCapture` only called `useReadingApi`'s `reset()` when audio happened to be playing (so text-only results lingered after ending the session), and Send re-capturing live at click-time instead of reusing the staged/verified frame (so a hand-shake during the staled window could silently ship a blurrier, unverified frame).

`src/test/loadFixtureImage.ts` is the shared helper the first two use to
decode the fixture onto a real canvas.

## How it works

- **`hooks/useCamera.ts`** — requests the back camera (`facingMode: environment`) via `getUserMedia`.
- **`components/CameraView.tsx`** — draws the live video onto a `<canvas>` every animation frame and overlays a focus guide box. Accepts a `frozen` prop that pauses copying new video frames in (leaving the last one on screen, greyed out via `.camera-canvas--frozen`'s `grayscale(1) brightness(0.7)` filter) whenever capture is actually paused — a request in flight, the preview staled, *or* an audio result hasn't finished playing (`App.tsx` passes `awaitingResult || staled || hasAudioResult`, matching the same conditions gating `useFrameCapture`/`useReliabilityApi`'s `enabled`, so the visual always tracks whether anything's actually being sampled). Also accepts a `blank` prop (`App.tsx` passes `hasAudioResult`) that goes a step further than `frozen` specifically for that case: rather than a dimmed freeze-frame, the canvas clears outright, since there's nothing meaningful left to show — same `clearRect` used for the `active`-goes-false/idle case, just triggered by a second condition now. It naturally repopulates on its own once `blank` (and `frozen`, which tracks it) clear again — the draw loop was already skipping frame-copies while frozen, so there's nothing extra to "resume." The guide box's color comes from **`lib/readinessState.ts`**'s `deriveReadinessState`/`READINESS_GUIDE_COLOR` — the same function `CaptureStatusHint` uses for its text, so the box and the pill can never show conflicting readiness (this used to be a real inconsistency: the box only ever looked at `isFocused`, so it could sit green while the pill said "Checking text clarity…" or "Text unclear"). `READINESS_GUIDE_COLOR`'s hex values are the pill's actual text color (App.css's `.status-hint--*` `color` property) — not the pill's translucent border/background rgb, which is a different, less-saturated shade of the same hue. That was a second, subtler version of the same bug: after the first fix the box and pill agreed on *which* state to show, but still rendered it in two slightly different colors, which was still visibly "not synced" side by side. App.css and readinessState.ts each carry a comment pointing at the other so the two hex lists get updated together.
- **`hooks/useFrameCapture.ts`** — every ~500ms, downscales a frame so its longer edge is 1200px (`lib/captureFrame.ts` — scales against `max(videoWidth, videoHeight)`, not just width, so portrait captures actually get downscaled) and scores it with a Laplacian-variance sharpness check (`lib/sharpness.ts`) to drive the live `isFocused` hint. Exposes `captureNow()`, which grabs + encodes whatever's on screen at the moment it's called.
- **`hooks/useReadingApi.ts`** — POSTs `{image}` to the backend's `/api/v1/extract` and awaits `{text, audioUrl}` (or `{error}`) in the same request/response. No persistent connection, no push-back plumbing, no per-message size limit to design around — a plain REST call, so `App.tsx` knows exactly when it starts and ends by just awaiting `sendFrame`.
- **`components/CaptureStatusHint.tsx`** — floating pill over the camera view: live focus hint ("Looks good — tap Send" / "Hold steady over the text", with the live sharpness shown as `score/threshold`, e.g. `(38/50)`, so the reader knows the actual trigger point, not just their current number) while watching, "Capture paused — reviewing result" while an audio result hasn't finished playing, or a spinner ("Reading…") once Send has been pressed and `App.tsx` is awaiting the response. Hidden entirely when not capturing. `hasAudioResult` is checked before the readiness states — without that, the pill could show "Looks good" (isFocused/isTextReliable read sticky-true from staling) while nothing is actually being sampled, since capture is paused for this too.
- **`components/SendButton.tsx`** — only actually rendered (not just disabled) when *all* of: watching phase, `ready` is true (both the sharpness *and* backend OCR-reliability checks below have passed), and no previous audio result is still unfinished. So the button itself is the hard gate — press it and the frame is, by construction, in focus, OCR-reliable, network-idle, and not stepping on the previous result.
- **`components/CaptureToggleButton.tsx`** — "Start reading" only, in the bottom `.controls` bar next to `SendButton`. Hides itself the moment capturing begins and stays hidden for the rest of the session — no "Back"/"Stop" state at all here anymore, precisely because that label used to sit right next to `SendButton`, the exact spot most likely to catch an accidental tap.
- **`components/ExitButton.tsx`** — a small arrow button fixed to the top-left of the screen, deliberately far from the bottom controls. This is the *only* way to end the session once capturing starts, calling the same `toggleCapture` handler as the old bottom-button click did.
- **`components/RecaptureButton.tsx`** — only rendered while `App.tsx`'s `staled` flag is true (see below). Sits in the `.controls` bar next to `SendButton` — a "not this one" escape hatch that drops the staled preview and returns to a live feed without sending anything or ending the session.
- **`components/ResultPanel.tsx`** — renders the extracted text and points an `<audio>` element straight at `result.audioUrl` (a presigned S3 URL — the backend synthesizes speech via Polly, uploads it to S3, and hands back a URL, so the browser fetches/streams it directly). Reports only the `ended` event back up via `onAudioEnded` — no `play`/`pause` (see below for why).

`App.tsx` tracks `awaitingResult` (set for the duration of the `sendFrame`
request) and derives `hasAudioResult = Boolean(lastResult?.audioUrl)`
straight from `useReadingApi`'s `lastResult` — not as separate state. Both
feed into whether `SendButton` renders, so it stays hidden through
processing *and* through an audio result being reviewed — not just while
the `fetch` is in flight. `hasAudioResult` also disables both
`useFrameCapture` and `useReliabilityApi` (their `enabled` flags gain a
`&& !hasAudioResult` clause) — there's nothing to capture while the reader
is reviewing the last result, so sampling frames and polling the
reliability endpoint would just waste battery/network for no reason.

### Why `hasAudioResult` isn't `playingAudio`

This used to be a `playingAudio` boolean, fed by `ResultPanel`'s
`onPlay`/`onPause`/`onEnded` handlers. It was flaky: gating capture and
button visibility on "is it *literally* playing right now" meant that
state — and everything downstream of it (CameraView's frozen/blank
canvas, the pill, Send) — could bounce on `pause` events that fire for
reasons other than an intentional stop (buffering, seeking), not just
when the reader actually paused to think.

`hasAudioResult` fixes this by not tracking playback state at all — it's
derived directly from `lastResult`, so it's `true` from the instant a
result with `audioUrl` arrives (no `play` event needs to fire first) and
stays `true` regardless of how many times `play`/`pause` fire, no matter
the reason. The *only* thing that clears it is `useReadingApi`'s `reset()`,
called from `handleAudioEnded` on the `<audio>` element's `ended` event —
the one unambiguous "actually done reviewing this" signal. A text-only
result (no `audioUrl`) never sets `hasAudioResult` at all — there's
nothing to wait out, so capture stays enabled and the reader can send the
next page immediately.

### Staling the preview, and Recapture

Historically the camera preview stayed live right up until the moment
Send was actually pressed — the frame that got sent was whatever happened
to be on screen at that instant, which the reader had no real chance to
confirm. `App.tsx` now tracks a `staled` flag: a `useEffect` watching
`isReadyToSend` sets it to `true` the moment a frame passes both readiness
checks, and `CameraView`'s `frozen` prop becomes `awaitingResult ||
staled` — so the preview freezes on that exact frame the instant it's
ready, giving the reader something concrete to react to instead of a
continuously-shifting live feed.

This is deliberately one-directional: `staled` only ever gets set to
`true` by that effect. It's cleared in exactly three places — pressing
**Recapture** (`RecaptureButton`, "not this one," back to a live feed),
pressing **Send** (committing to that frame, `awaitingResult` immediately
takes over freezing the preview through the request), or ending the
session via `ExitButton`/`CaptureToggleButton`. It is *not* cleared just
because `isFocused`/`isTextReliable` happen to flicker false afterward —
otherwise a moment's hand-shake right after staling would yank the frozen
preview away before the reader even had a chance to look at it.

Staling also pauses both readiness hooks (`!staled` added to
`useFrameCapture`'s and `useReliabilityApi`'s `enabled`) — fixing a real
bug where sampling and polling `/api/v1/reliable` kept running the entire
time the preview sat frozen, burning battery and network for no reason.
That introduced a trap worth calling out: `useReliabilityApi` explicitly
resets `isReliable` to `false` whenever it's disabled (correct when the
camera genuinely moves off-text, wrong here). So `isReadyToSend` isn't
`isFocused && isTextReliable` anymore — it's `staled || (isFocused &&
isTextReliable)`, and `CaptureStatusHint` gets `staled || isFocused` /
`staled || isTextReliable` rather than the raw hook outputs. A frame good
enough to stale stays *displayed* as ready — Send visible, "Looks good"
pill — even though the hooks feeding it are now paused (and, in
`useReliabilityApi`'s case, have reset their own internal state).

**What Send actually transmits** isn't a fresh capture either, for the same
reason: `handleSend` used to call `captureNow()` at click-time, reading
straight off the still-live `<video>` element. Since staling pauses the
checking loop (nothing left to warn the reader the camera has drifted), a
hand-shake during the staled window meant Send could silently ship a
blurrier, never-actually-verified frame — a real bug hit in practice.
Fixed by staging the frame once, the moment staling kicks in, into a ref
(`stagedFrameRef`), and having Send transmit *that*: an effect prefers
`useReliabilityApi`'s `lastCheckedFrame` (the literal bytes the backend
already confirmed reliable, now exposed by the hook alongside
`isReliable`) over a fresh `captureNow()`, so what's sent is exactly what
was verified, not an approximation captured a moment later. The staging
effect deliberately does *not* list `staled` itself as a dependency —
doing so would make it re-run the instant Recapture clears the flag
(`isReadyToSend` can still read true for a beat afterward) and immediately
re-stale, undoing the tap; a `staledRef` mirror lets it check "already
staled" without reacting to that flag's own transitions.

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
