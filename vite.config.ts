import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Pages serves the site from /<repo-name>/; CI sets VITE_BASE accordingly.
export default defineConfig({
  base: process.env.VITE_BASE ?? '/',
  plugins: [react()],
});
