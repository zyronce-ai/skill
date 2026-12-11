import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    outDir: 'dist',
    target: 'es2020',
    chunkSizeWarningLimit: 1500,
  },
  test: {
    globals: true,
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    testTimeout: 30000,
    // Rules ke test EK HI Firestore emulator project par chalte hain aur
    // beech mein data clear karte hain. Parallel chalein to ek file doosri
    // ka data uda deti hai, isliye file-by-file chalana zaruri hai.
    fileParallelism: false,
  },
});
