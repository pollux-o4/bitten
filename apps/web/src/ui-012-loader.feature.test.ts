import { readFileSync } from 'node:fs';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { markSvg } from '@bitten/ui';
import { markShape as m } from '@bitten/ui/tokens';
import { expect } from 'vitest';
import { biteLoaderSvg, biteSteps } from '../../../packages/ui/src/structure/bite-loader.ts';
import { withBootLoader } from '../pwa/boot-loader.ts';

// UI-012 기다림 그림 사례의 정본은 features/UI-012-loader.feature.
const feature = await loadFeature('apps/web/features/UI-012-loader.feature');
const css = readFileSync(new URL('../../../packages/ui/src/structure/bite-loader.css', import.meta.url), 'utf8');

describeFeature(feature, ({ Scenario }) => {
  Scenario('ui_012_loader_boot 앱 코드가 오기 전 첫 화면에 기다림 그림이 있다', ({ Given, When, Then }) => {
    const shell = '<html><head></head><body><div id="app"></div></body></html>';
    let html = '';
    Given('빈 앱 자리를 둔 index.html', () => {});
    When('첫 HTML을 만들면', () => {
      html = withBootLoader(shell);
    });
    Then('앱 자리에 화면을 덮는 기다림 그림이 있고 그 움직임·토큰이 함께 실린다', () => {
      expect(html).toContain('<div id="app"><div class="b-loader" data-screen role="status"');
      expect(html).toMatch(/<style>.*--tint.*@keyframes bl-b2.*<\/style>/s);
    });
  });

  Scenario(
    'ui_012_loader_mark 기다림 그림은 브랜드 마크에서 시작해 가장자리를 베어 먹는다',
    ({ Given, When, Then }) => {
      let svg = '';
      const rim = Math.hypot(m.bite.cx - m.body.cx, m.bite.cy - m.body.cy);
      Given('브랜드 마크 기하', () => {});
      When('기다림 그림을 그리면', () => {
        svg = biteLoaderSvg('x');
      });
      Then('마크와 같은 그림 위에 더 베는 입이 몸통 가장자리에, 마크 안쪽 크기로 놓인다', () => {
        const body = markSvg({ id: 'x' }).split('\n')[2];
        expect(svg).toContain(body);
        for (const b of biteSteps) {
          expect(Math.hypot(b.cx - m.body.cx, b.cy - m.body.cy)).toBeCloseTo(rim, 0);
          expect(b.r).toBeLessThan(m.bite.r);
        }
      });
    },
  );

  Scenario('ui_012_loader_reduced_motion 동작 줄이기면 베어 물기를 멈춘다', ({ Given, When, Then }) => {
    let rule = '';
    Given('기다림 그림의 움직임', () => {});
    When('동작 줄이기를 켜면', () => {
      rule = css.slice(css.indexOf('prefers-reduced-motion: reduce'));
    });
    Then('입·부스러기·몸통의 움직임이 모두 멈춘다', () => {
      expect(rule).toMatch(/\.bl-svg \.mark-body,\s*\.bl-bite,\s*\.bl-crumb\s*\{\s*animation: none/);
    });
  });
});
