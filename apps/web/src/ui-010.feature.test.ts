import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { appManifest } from '@bitten/contracts';
import { type CopyKey, tKey } from '@bitten/ui';
import { brand } from '@bitten/ui/tokens';
import { expect } from 'vitest';
import { fitsSafeZone, ICONS, iconManifest, markSvg } from '../scripts/app-icons.ts';
import { navOf } from './lib/surfaces';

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
      manifest = appManifest('bitten');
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
      icons = appManifest('bitten').icons;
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

  Scenario('탭 화면은 탭 이름을 큰 제목으로 되풀이하지 않는다', ({ Given, When, Then }) => {
    let labels = new Set<string>();
    let repeated: string[] = [];
    Given('방장·참여자 탭 이름들', () => {
      labels = new Set([...navOf('owner'), ...navOf('member')].map((n) => n.label));
    });
    When('화면 파일의 큰 제목(h1)을 훑으면', () => {
      const dir = join(import.meta.dirname, 'views');
      repeated = readdirSync(dir)
        .filter((f) => f.endsWith('.vue'))
        .flatMap((f) =>
          [...readFileSync(join(dir, f), 'utf8').matchAll(/<h1([^>]*)>\{\{ t\('([\w.]+)'\) \}\}/g)]
            .filter(([, attrs, key]) => labels.has(tKey(key as CopyKey)) && !attrs?.includes('b-tab-title'))
            .map(([, , key]) => `${f}:${key}`),
        );
    });
    Then('탭 이름과 같은 제목은 모두 눈에 보이지 않는 제목(b-tab-title)이다', () => expect(repeated).toEqual([]));
  });
});
