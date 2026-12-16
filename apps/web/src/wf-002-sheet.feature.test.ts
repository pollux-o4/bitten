import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import type { OfficialWorkflowDto } from '@bitten/contracts';
import { expect, vi } from 'vitest';
import { effectScope, ref } from 'vue';
import {
  autoOpensAfterGet,
  type FitState,
  type SheetPlan,
  sheetChecks,
  sheetPlan,
  useOfficialTemplates,
} from './lib/officialTemplates';

const TE = { name: 'te.safetensors', directory: 'text_encoders' };
const host = vi.hoisted(() => ({ downloads: [] as unknown[] }));
vi.mock('./lib/api', () => ({
  api: { officialList: async () => [], modelDownloads: async () => host.downloads },
}));

const feature = await loadFeature('apps/web/features/WF-002-sheet.feature');

const MODELS: Record<string, OfficialWorkflowDto['models']> = {
  없음: [],
  있음: [{ name: 'm', url: 'https://x/m', directory: 'vae', present: true }],
  받을수있음: [{ name: 'm', url: 'https://x/m', directory: 'vae' }],
  주소없음: [{ name: 'm' }],
};

describeFeature(feature, ({ Scenario, ScenarioOutline }) => {
  ScenarioOutline(
    'wf_002_sheet_checks 실행 판정과 모델 준비는 따로 결론 내고, 각자 자기 상태로만 색을 정한다',
    ({ Given, When, Then }, ex) => {
      let state = 'unknown' as FitState;
      let models: OfficialWorkflowDto['models'] = [];
      let checks = {} as ReturnType<typeof sheetChecks>;
      Given('구동 판정이 {string}이고 모델 준비가 {string}이다', () => {
        state = ex['판정'] as FitState;
        const [ready, total] = String(ex['준비']).split('/').map(Number);
        models = Array.from({ length: total ?? 0 }, (_, i) => ({ name: `m${i}`, present: i < (ready ?? 0) }));
      });
      When('시트 요약을 만들면', () => {
        checks = sheetChecks(models, state);
      });
      Then('판정 표식은 {string}, 모델 표식은 {string}, 모델 요약은 {string}이다', () => {
        expect(checks.fit.tone).toBe(ex['판정색']);
        expect(checks.models.tone).toBe(ex['모델색']);
        expect(`${checks.models.ready}/${checks.models.total}`).toBe(ex['요약']);
      });
    },
  );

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

  Scenario(
    'wf_002_download_resume_after_reload 화면을 새로 열어도 host가 받는 중인 모델은 진행 중으로 보인다',
    ({ Given, When, Then }) => {
      const scope = effectScope();
      let t: ReturnType<typeof useOfficialTemplates> | undefined;
      Given('host가 모델 하나를 받는 중이다', () => {
        host.downloads = [{ engine: 'e', ...TE, received: 5, total: 10, status: 'running' }];
      });
      When('템플릿 화면을 새로 열면', () => {
        t = scope.run(() => useOfficialTemplates(ref('e'), async () => undefined));
      });
      Then('그 모델은 받는 중으로 보인다', async () => {
        await vi.waitFor(() => expect(t?.downloadOf(TE)?.status).toBe('running'));
        scope.stop();
      });
    },
  );
});
