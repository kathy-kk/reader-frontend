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
});
