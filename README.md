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
- **`components/CameraView.tsx`** — draws the live video onto a `<canvas>` every animation frame and overlays a focus guide.
- **`hooks/useFrameCapture.ts`** — every ~1.5s, downscales a frame to 800px wide, scores it with a Laplacian-variance sharpness check (`lib/sharpness.ts`), and only sends frames that are in focus — avoids burning Textract/Polly calls on blurry captures.
- **`hooks/useReadingSocket.ts`** — owns the WebSocket connection; sends `{action:"extractFrame", image}` and surfaces `{type:"result", text, audio}` / `{type:"error", message}` pushed back from the Lambda.
- **`components/ResultPanel.tsx`** — renders the extracted text and plays the base64 audio via a `Blob` object URL.

The sharpness threshold (`focusThreshold` in `useFrameCapture`) needs
tuning against real captures — log the score alongside whether Textract
actually found text and pick the cutoff from that data.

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
