/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // getUserMedia requires a secure context; `vite --host` over LAN needs
    // HTTPS to test on a real phone. Point VITE at a cert via server.https
    // if you're testing off a device instead of localhost.
    host: true,
  },
  test: {
    // jsdom + the `canvas` npm package (node-canvas) gives real 2D canvas
    // rendering in tests — HTMLCanvasElement.getContext('2d') actually
    // works, not just a stub. jsdom auto-detects `canvas` if it's
    // installed, no extra wiring needed.
    environment: 'jsdom',
    environmentOptions: {
      // Without this, jsdom never fires Image onload/onerror at all — even
      // for inline data: URIs — so canvas.drawImage(img,...) has nothing
      // decoded to draw from.
      jsdom: { resources: 'usable' },
    },
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
  },
});
