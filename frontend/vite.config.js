import { createReadStream } from 'node:fs';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// In production, nginx offers the agent for download under this address.
const AGENT_FILE = /^\/agent\/(sentinel_agent\.py|requirements\.txt)$/;
const offerAgent = {
  name: 'offer-agent',
  configureServer({ middlewares }) {
    middlewares.use((req, res, next) => {
      const [, file] = req.url.match(AGENT_FILE) ?? [];
      if (!file) return next();
      return createReadStream(new URL(`../agent/${file}`, import.meta.url)).pipe(res);
    });
  }
};

export default defineConfig({
  plugins: [react(), tailwindcss(), offerAgent],
  server: {
    port: 5173,
    strictPort: true,
    // As in production, the pages and the API share one address.
    proxy: { '^/(api|auth|ingest|health|socket\\.io)(/|$)': { target: 'http://localhost:5001', ws: true } }
  }
});
