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
    // ADR-0011 1단계 커버리지 래칫: `pnpm test:coverage`(check·verify)에서만 잰다. 하한은 오르기만 한다(autoUpdate).
    coverage: {
      provider: 'v8',
      include: ['{apps,packages}/*/src/**/*.ts'],
      exclude: ['**/*.test.ts', '**/stories/**', '**/*.stories.ts', '**/*.d.ts'],
      reporter: ['text-summary'],
      thresholds: { autoUpdate: (n: number) => Math.floor(n), lines: 80, functions: 71, branches: 72, statements: 77 },
    },
  },
});
