import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';
import { bootLoader } from './pwa/boot-loader.ts';
import { serviceWorker } from './pwa/plugin.ts';

export default defineConfig({
  plugins: [vue(), bootLoader(), serviceWorker()],
  build: {
    rolldownOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('motion-v') || id.includes('framer-motion') || id.includes('motion-dom')) {
              return 'vendor-motion';
            }
            if (id.includes('vue') || id.includes('@vue')) {
              return 'vendor-vue';
            }
            return 'vendor';
          }
          if (id.includes('/packages/ui/')) {
            return 'bitten-ui';
          }
        },
      },
    },
  },
  optimizeDeps: {
    exclude: ['@bitten/ui', '@bitten/contracts', '@bitten/domain'],
  },
  server: {
    // tailnet(`tailscale serve`)으로 폰에서 dev 화면 접속
    allowedHosts: ['.ts.net'],
    host: '127.0.0.1',
    port: Number(process.env.BITTEN_WEB_PORT ?? 5310),
    strictPort: true,
    proxy: { '/api': process.env.BITTEN_HOST_URL ?? 'http://127.0.0.1:7860' },
  },
});
