// 참가자 화면 묶음(ADR-0022): 게스트 노드(apps/guest-node site.Load)가 이 결과 폴더만 내보낸다.
// 서비스 워커·manifest·소스맵 없음: 참여자 응답을 기기에 남기지 않고, 방장 코드 흔적도 싣지 않는다.
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [vue()],
  build: {
    outDir: 'dist/guest',
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: { input: 'guest.html' },
  },
});
