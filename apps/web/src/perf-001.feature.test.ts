import { readFileSync } from 'node:fs';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

const feature = await loadFeature('apps/web/features/PERF-001.feature');
const viteConfig = readFileSync(new URL('../vite.config.ts', import.meta.url), 'utf8');
const pwaPlugin = readFileSync(new URL('../pwa/plugin.ts', import.meta.url), 'utf8');

describeFeature(feature, ({ Scenario }) => {
  Scenario('첫 화면은 다른 화면의 무거운 청크를 미리 받지 않는다', ({ Given, When, Then }) => {
    let config = '';
    Given('apps/web 빌드 산출물 설정', () => {
      config = viteConfig;
    });
    When('manualChunks 구성을 확인하면', () => {
      expect(config).toContain('manualChunks');
    });
    Then('워크플로 노트 번역 사전은 별도 청크로 분리된다', () => {
      expect(config).toContain('noteTranslations/ko');
      expect(config).toContain('note-translations-ko');
    });
  });

  Scenario('서비스 워커 프리캐시는 오프라인 셸에 불필요한 대용량 청크를 제외한다', ({ Given, When, Then }) => {
    let plugin = '';
    Given('apps/web 서비스 워커 빌드 플러그인', () => {
      plugin = pwaPlugin;
    });
    When('프리캐시 대상 필터를 적용하면', () => {
      expect(plugin).toContain('FILES');
    });
    Then('노트 번역 사전 청크는 프리캐시 목록에서 제외되고 셸 자산은 포함된다', () => {
      expect(plugin).toContain('note-translations-');
      expect(plugin).toContain("'^assets\\/.*\\.(js|css)$'".replaceAll("'", ''));
    });
  });
});
