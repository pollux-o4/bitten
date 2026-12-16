import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import type { OfficialWorkflowDto } from '@bitten/contracts';
import { expect } from 'vitest';
import { autoOpensAfterGet, type SheetPlan, sheetPlan } from './lib/officialTemplates';

const feature = await loadFeature('apps/web/features/WF-002-sheet.feature');

const MODELS: Record<string, OfficialWorkflowDto['models']> = {
  없음: [],
  있음: [{ name: 'm', url: 'https://x/m', directory: 'vae', present: true }],
  받을수있음: [{ name: 'm', url: 'https://x/m', directory: 'vae' }],
  주소없음: [{ name: 'm' }],
};

describeFeature(feature, ({ ScenarioOutline }) => {
  ScenarioOutline(
    'wf_002_sheet_plan 빠진 모델이 있으면 모델 받기가 주 버튼, 여는 단추는 그 사실을 말한다',
    ({ Given, When, Then }, ex) => {
      let item = {} as OfficialWorkflowDto;
      let plan = {} as SheetPlan;
      Given('템플릿 상태가 {string}이고 모델이 {string}이다', () => {
        const state = ex['상태'] as OfficialWorkflowDto['state'];
        item = { path: 'x.json', title: 'x', state, models: MODELS[ex['모델'] ?? ''] ?? [] };
      });
      When('시트 단추를 정하면', () => {
        plan = sheetPlan(item);
      });
      Then('주 버튼은 {string}, 여는 단추는 {string}이다', () => {
        expect(plan.models.length ? `모델${plan.models.length}개` : '없음').toBe(ex['주']);
        expect(plan.template).toBe(ex['열기']);
      });
    },
  );

  ScenarioOutline(
    'wf_002_sheet_auto_open 템플릿을 받은 뒤 자동으로 여는 건 사용자가 다른 일을 시작하지 않았을 때만',
    ({ Given, Then }, ex) => {
      let opens = false;
      Given('받기가 {string}로 끝났고 그 사이 연결 화면이 {string}이다', () => {
        opens = autoOpensAfterGet(ex['결과'] === '성공', ex['연결'] === '열림');
      });
      Then('워크플로로 넘어가는지는 {string}이다', () => {
        expect(opens).toBe(ex['넘어감'] === '예');
      });
    },
  );
});
