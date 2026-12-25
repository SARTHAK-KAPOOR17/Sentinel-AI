import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    // As in production, the pages and the API share one address.
    proxy: { '^/(api|auth|ingest|health|socket\\.io)(/|$)': { target: 'http://localhost:5001', ws: true } }
  }
});
