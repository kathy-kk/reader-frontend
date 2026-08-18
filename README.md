# reading-frontend

Mobile web client for the [reading](../reading) app: points the device
camera at text, streams frames to the backend's `TextExtractStack`
WebSocket API, and plays back the extracted text + synthesized audio it
pushes back.

The actual npm package lives in [`frontend/`](frontend/).

## Setup

```sh
cd frontend
npm install
cp .env.example .env.local   # set VITE_WS_URL to your deployed WebSocketApiUrl
npm run dev
```

`getUserMedia` (camera access) requires a secure context — `localhost` is
fine for dev, but testing on a real phone over LAN needs HTTPS.

## How it works

- **`hooks/useCamera.ts`** — requests the back camera (`facingMode: environment`) via `getUserMedia`.
- **`components/CameraView.tsx`** — draws the live video onto a `<canvas>` every animation frame and overlays a focus guide box. Accepts a `frozen` prop that pauses copying new video frames in (leaving the last one on screen, dimmed) while a request is in flight.
- **`hooks/useFrameCapture.ts`** — every ~1.5s, downscales a frame so its longer edge is 800px (`lib/captureFrame.ts` — scales against `max(videoWidth, videoHeight)`, not just width, so portrait captures actually get downscaled), scores it with a Laplacian-variance sharpness check (`lib/sharpness.ts`), and only sends frames that are in focus — avoids burning Textract/Polly calls on blurry captures.
- **`hooks/useReadingSocket.ts`** — owns the WebSocket connection; sends `{action:"extractFrame", image}` and surfaces `{type:"result", text, audioUrl}` / `{type:"error", message}` pushed back from the Lambda. `audioUrl` is a presigned S3 URL, not inline audio bytes — a paragraph of synthesized speech routinely exceeds API Gateway WebSocket's 32KB-per-frame limit, so the backend uploads it to S3 (PollyStack's `audioBucket`) and sends back a URL instead.

`lib/captureFrame.ts` exports `MAX_FRAME_PAYLOAD_BYTES` (30KB) — API Gateway
WebSocket APIs hard-cap incoming messages at **32KB per frame**, confirmed
live (a ~93KB payload got the connection closed with code 1009, "Max frame
length of 32768 has been exceeded"). Their docs lead with a 128KB *total
message* limit, but that only applies if a client fragments a send across
multiple WS frames — browsers and Node's WebSocket alike send a single
`.send()` call as one frame, so 32KB is the real ceiling. Not adjustable,
and anything over it is silently rejected *before* the Lambda ever runs.
`frameToJpegBase64` steps both JPEG quality (80% → 10%) *and* resolution
(800px → 240px long edge) down until the encoded payload fits under that
budget — quality alone doesn't always converge, since a detailed photo of
text compresses far worse than a smooth photo and can still blow the
budget at every quality step while held at 800px. `useReadingSocket.sendFrame`
re-checks the same budget as a belt-and-suspenders guard (should be
unreachable in practice) and refuses to send with a visible error instead
of letting it vanish.
- **`components/CaptureStatusHint.tsx`** — floating pill over the camera view: focus state ("In focus — capturing" / "Hold steady over the text") while watching for a frame, or a spinner ("Reading…") once a frame's been sent and `App.tsx` is waiting on a result. Hidden entirely when not capturing.
- **`components/ResultPanel.tsx`** — renders the extracted text and points an `<audio>` element straight at `result.audioUrl`.

`App.tsx` tracks an `awaitingResult` flag: set the moment a frame is
successfully sent, cleared the moment `lastResult` or `lastError` next
changes. That flag drives three things at once — `CameraView`'s `frozen`
prop (stale the preview), `CaptureStatusHint`'s `processing` phase (show
the spinner), and `useFrameCapture`'s `enabled` gate (don't fire off
another capture while one's still in flight).

The sharpness threshold (`focusThreshold` in `useFrameCapture`, default
`150`) still needs tuning against real captures — `CaptureStatusHint` shows
the live score in the pill (e.g. `Hold steady over the text (86)`), so
point the camera at text you can and can't actually read, note what the
number reads for each, and set `focusThreshold` from that rather than
guessing. `150` replaced an earlier untested default of `40`, which was
letting visibly blurry frames (e.g. a curved page's edges) through.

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
cp frontend/.env.example frontend/.env.local   # set VITE_WS_URL once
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
reading. `VITE_WS_URL` is baked into the JS bundle at `npm run build` time
(from `frontend/.env.local`), not read at runtime — if the backend's
WebSocket URL ever changes, update `.env.local` and run `npm run deploy`
again.
