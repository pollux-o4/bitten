// 참가자 화면 묶음(ADR-0022): 방장 셸이 섞이지 않은 참가자 입구만 묶는다(SHARE-003 5).
// 소스맵 없음: 참여자 응답을 기기에 남기지 않고, 방장 코드 흔적도 싣지 않는다.
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';
import { serviceWorker } from './pwa/plugin';

export default defineConfig({
  plugins: [vue(), serviceWorker()],
  build: {
    outDir: 'dist/guest',
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: { input: 'guest.html' },
  },
});
