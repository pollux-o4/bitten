import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { stageSteps } from '@bitten/ui';
import { expect } from 'vitest';
import { STAGE_ORDER, stageShape } from './lib/home-layout';

// JOB-002 홈 무대 모양 정본은 features/JOB-002.feature, 규칙 정본은 lib/home-layout.ts stageShape.
const feature = await loadFeature('apps/web/features/JOB-002.feature');
const cell = (c: { span: number; rows: number; ratio?: number }) =>
  `${c.span}x${c.rows}${c.ratio === undefined ? '' : `@${Math.round(c.ratio * 100) / 100}`}`;

const parse = (s: string) => {
  const [m, shape = ''] = s.split('·');
  return { split: m === '실행', shape };
};
const show = (s: { split: boolean; shape: string }) => `${s.split ? '실행' : '대기'}·${s.shape}`;

describeFeature(feature, ({ Scenario, ScenarioOutline }) => {
  let got = '';
  ScenarioOutline('칸 모양이 바뀌면 늘 대기 사각형을 거친다', ({ Given, When, Then }, ex) => {
    let from = parse('');
    Given('무대가 "<지금>"이다', () => {
      from = parse(ex.지금);
    });
    When('"<원함>"을 원하면', () => {
      got = stageSteps(from, parse(ex.원함)).map(show).join(' > ');
    });
    Then('단계는 "<단계>"이다', () => expect(got).toBe(ex.단계));
  });
  ScenarioOutline('그림 비율이 무대 모양 하나를 정한다', ({ When, Then }, ex) => {
    When('그림 비율이 <비율>이면', () => {
      const s = stageShape(ex.비율 === '없음' ? undefined : Number(ex.비율));
      got = [s.axis, cell(s.status), cell(s.result)].join('|');
    });
    Then('무대는 "<축>" 축으로 상태 "<상태>" · 결과 "<결과>" 칸이다', () =>
      expect(got).toBe([ex.축, ex.상태, ex.결과].join('|')),
    );
  });
  Scenario('상태가 결과보다 먼저 온다', ({ When, Then }) => {
    When('무대 칸 순서를 보면', () => {
      got = STAGE_ORDER.join(',');
    });
    Then('순서는 {string}이다', (_, want: string) => expect(got).toBe(want));
  });
});
