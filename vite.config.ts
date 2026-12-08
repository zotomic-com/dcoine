import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      sourcemap: false,
      target: 'es2020',
      cssCodeSplit: true,
      chunkSizeWarningLimit: 900,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined;
            // Rolldown merges a "vendor-*" chunk for @noble into the ethers chunk,
            // which then leaks ethers into first paint. Keep this group unprefixed
            // so keccak/hash code stays a small standalone eager chunk.
            if (/[/\\]@noble[/\\]/.test(id)) return 'hashlib';
            if (id.includes('ethers')) return 'vendor-ethers';
            if (id.includes('@supabase')) return 'vendor-supabase';
            if (id.includes('lucide-react')) return 'vendor-icons';
            if (id.includes('canvas-confetti')) return 'vendor-effects';
            if (id.includes('motion')) return 'vendor-motion';
            if (id.includes('@google/genai')) return 'vendor-genai';
            if (id.includes('otpauth')) return 'vendor-otp';
            if (id.includes('qrcode')) return 'vendor-qr';
            if (id.includes('jsqr')) return 'vendor-jsqr';
            if (id.includes('react') || id.includes('scheduler')) return 'vendor-react';
            return 'vendor';
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify: file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
