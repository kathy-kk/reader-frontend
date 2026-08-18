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

## How it works

- **`hooks/useCamera.ts`** — requests the back camera (`facingMode: environment`) via `getUserMedia`.
- **`components/CameraView.tsx`** — draws the live video onto a `<canvas>` every animation frame and overlays a focus guide box. Accepts a `frozen` prop that pauses copying new video frames in (leaving the last one on screen, dimmed) while a request is in flight.
- **`hooks/useFrameCapture.ts`** — every ~1.5s, downscales a frame so its longer edge is 1200px (`lib/captureFrame.ts` — scales against `max(videoWidth, videoHeight)`, not just width, so portrait captures actually get downscaled), scores it with a Laplacian-variance sharpness check (`lib/sharpness.ts`), and only sends frames that are in focus — avoids burning Textract/Polly calls on blurry captures.
- **`hooks/useReadingApi.ts`** — POSTs `{image}` to the backend's `/api/v1/extract` and awaits `{text, audioUrl}` (or `{error}`) in the same request/response. No persistent connection, no push-back plumbing, no per-message size limit to design around — a plain REST call, so `App.tsx` knows exactly when it starts and ends by just awaiting `sendFrame`.
- **`components/CaptureStatusHint.tsx`** — floating pill over the camera view: focus state ("In focus — capturing" / "Hold steady over the text") while watching for a frame, or a spinner ("Reading…") once a frame's been sent and `App.tsx` is awaiting the response. Hidden entirely when not capturing.
- **`components/ResultPanel.tsx`** — renders the extracted text and points an `<audio>` element straight at `result.audioUrl`. That's a presigned S3 URL, not inline audio bytes — the backend synthesizes speech via Polly, uploads it to S3, and hands back a URL, so the browser fetches/streams it directly.

`App.tsx` tracks an `awaitingResult` flag: set right before `await sendFrame(...)`,
cleared right after it resolves. That flag drives three things at once —
`CameraView`'s `frozen` prop (stale the preview), `CaptureStatusHint`'s
`processing` phase (show the spinner), and `useFrameCapture`'s `enabled`
gate (don't fire off another capture while one's still in flight).

The sharpness threshold (`focusThreshold` in `useFrameCapture`, default
`150`) still needs tuning against real captures — `CaptureStatusHint` shows
the live score in the pill (e.g. `Hold steady over the text (86)`), so
point the camera at text you can and can't actually read, note what the
number reads for each, and set `focusThreshold` from that rather than
guessing.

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
