import { existsSync, readFileSync } from 'node:fs';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { brand } from '@bitten/ui/tokens';
import { expect } from 'vitest';
import { fitsSafeZone, ICONS, iconManifest, markSvg } from '../scripts/app-icons.ts';

// UI-010 동작 사례의 정본은 features/UI-010.feature.
const feature = await loadFeature('apps/web/features/UI-010.feature');
const pub = (f: string) => new URL(`../public/${f}`, import.meta.url);
const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

describeFeature(feature, ({ Scenario }) => {
  Scenario('아이콘과 브라우저 색은 브랜드 토큰 하나에서 나온다', ({ Given, When, Then }) => {
    let favicon = '';
    let manifest: { theme_color: string; background_color: string };
    let html = '';
    Given('브랜드 토큰과 마크 기하', () => {});
    When('저장된 파비콘·manifest·index.html을 읽으면', () => {
      favicon = read('public/icons/favicon.svg');
      manifest = JSON.parse(read('public/manifest.webmanifest'));
      html = read('index.html');
    });
    Then('파비콘은 마크를 그대로 그린 것이고 색은 모두 브랜드 토큰과 같다', () => {
      expect(favicon, 'ui_010_favicon').toBe(markSvg());
      expect([manifest.theme_color, manifest.background_color]).toEqual([brand.chrome, brand.splash]);
      expect(html).toContain(`<meta name="theme-color" content="${brand.chrome}">`);
    });
  });

  Scenario('설치 아이콘은 아이콘 표를 그대로 싣는다', ({ Given, When, Then }) => {
    let icons: unknown;
    Given('아이콘 표', () => {});
    When('manifest를 읽으면', () => {
      icons = JSON.parse(read('public/manifest.webmanifest')).icons;
    });
    Then('설치용 아이콘이 표 순서·용도 그대로 있고 파일도 모두 있다', () => {
      expect(icons).toEqual(iconManifest());
      for (const i of ICONS) expect(existsSync(pub(`icons/${i.file}`)), i.file).toBe(true);
    });
  });

  Scenario('플랫폼이 모양을 잘라도 마크는 남는다', ({ Given, When, Then }) => {
    const plated = ICONS.filter((i) => i.scale !== undefined);
    Given('판 위에 마크를 얹는 아이콘들', () => expect(plated.length).toBeGreaterThan(0));
    When('마크가 판에서 차지하는 크기를 재면', () => {});
    Then('마크는 안전 영역(지름 80%) 안에 들어간다', () => {
      for (const i of plated) expect(fitsSafeZone(i.scale ?? 1), i.file).toBe(true);
    });
  });
});
