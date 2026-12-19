import { cloudflare } from '@cloudflare/vite-plugin';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig(({ mode }) => ({
  plugins: mode === 'test' ? [] : [react(), tailwindcss(), cloudflare()],
  test: { include: ['src/**/*.test.ts', 'worker/**/*.test.ts'] },
}));
