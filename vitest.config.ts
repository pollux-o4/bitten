import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vitest/config';

// 단위 테스트는 GPU·네트워크·운영 데이터 없이 돈다(가짜 ComfyPort).
export default defineConfig({
  plugins: [vue()],
  test: {
    include: ['{apps,packages}/*/src/**/*.test.ts', 'scripts/**/*.test.ts'],
    environment: 'node',
    restoreMocks: true,
    testTimeout: 5_000, // TEST-001
  },
});
