import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const BIKE_OR_MOCK = process.env.VITE_BIKE_URL || 'http://127.0.0.1:8080';

export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/th/': BIKE_OR_MOCK,
      '/fonts/': BIKE_OR_MOCK,
      '/f/': BIKE_OR_MOCK,
      '/state': BIKE_OR_MOCK,
      '/live': BIKE_OR_MOCK,
      '/set': BIKE_OR_MOCK,
      '/colors': BIKE_OR_MOCK,
      '/bg': BIKE_OR_MOCK,
      '/mine': BIKE_OR_MOCK,
      '/report': BIKE_OR_MOCK,
      '/sys': BIKE_OR_MOCK,
    },
  },
  optimizeDeps: {
    exclude: ['zontes_wasm_engine'],
  },
});
