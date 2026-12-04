import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// PDF.js sizes pages with the CSS round() function, which only exists in
// Chrome 125+. On older Chrome the declaration becomes invalid at computed
// value time, so pages collapse to height 0. Use calc() instead.
function pdfjsRoundFallback() {
  const replacements = [
    [
      'round(down, var(--total-scale-factor) * ${pageWidth}px, var(--scale-round-x))',
      'calc(var(--total-scale-factor) * ${pageWidth}px)'
    ],
    [
      'round(down, var(--total-scale-factor) * ${pageHeight}px, var(--scale-round-y))',
      'calc(var(--total-scale-factor) * ${pageHeight}px)'
    ]
  ];
  return {
    name: 'pdfjs-round-fallback',
    enforce: 'pre',
    transform(code, id) {
      if (!id.replace(/\\/g, '/').includes('pdfjs-dist/legacy/build/pdf.mjs')) {
        return null;
      }
      let patched = code;
      for (const [from, to] of replacements) {
        patched = patched.split(from).join(to);
      }
      return patched === code ? null : { code: patched, map: null };
    }
  };
}

export default defineConfig({
  plugins: [pdfjsRoundFallback(), react(), tailwindcss()],
  optimizeDeps: {
    exclude: ['pdfjs-dist']
  },
  resolve: {
    alias: {
      '@shared': path.resolve(__dirname, '../src/shared')
    }
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:8787',
        changeOrigin: true,
        ws: true
      }
    }
  }
});
