import { readFileSync } from 'node:fs';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import config from '../../playwright.config.ts';
import { E2E_GROUPS, type Job, PIPELINE, renderWorkflow } from './pipeline.ts';

// TEST-002 사례의 정본은 features/TEST-002.feature.
const feature = await loadFeature('scripts/ci/features/TEST-002.feature');
const byId = (id: Job['id']) => PIPELINE.find((j) => j.id === id) as Job;

describeFeature(feature, ({ Scenario }) => {
  Scenario('워크플로 파일은 작업 정의에서 생성한다', ({ Given, When, Then }) => {
    let rendered = '';
    Given('작업 정의', () => {});
    When('워크플로를 생성하면', () => {
      rendered = renderWorkflow();
    });
    Then('저장된 ci.yml과 같다', () => {
      expect(readFileSync('.github/workflows/ci.yml', 'utf8'), '`pnpm ci:render`로 다시 생성하세요').toBe(rendered);
    });
  });

  Scenario('비싼 작업은 정적 검사가 통과해야 시작한다', ({ Given, When, Then }) => {
    let needs: Record<string, string[]> = {};
    Given('작업 정의', () => {});
    When('작업 사이 선후 관계를 보면', () => {
      needs = Object.fromEntries(PIPELINE.map((j) => [j.id, j.needs]));
    });
    Then('static은 앞선 작업이 없고 나머지는 모두 static을 기다린다', () => {
      expect(needs).toEqual({ static: [], unit: ['static'], desktop: ['static'], e2e: ['static'] });
    });
  });

  Scenario('단위 테스트는 세 OS에서 돈다', ({ Given, When, Then }) => {
    let os: string[] = [];
    Given('작업 정의', () => {});
    When('unit 작업의 OS 목록을 보면', () => {
      os = (byId('unit').matrix ?? []).map((m) => m.os);
    });
    Then('ubuntu·windows·macos가 모두 있다', () => {
      expect(os.sort()).toEqual(['macos-latest', 'ubuntu-latest', 'windows-latest']);
    });
  });

  Scenario('모든 작업은 짧은 시간 상한과 잠금 파일 캐시를 가진다', ({ Given, When, Then }) => {
    let seen: { timeout: number; key?: string }[] = [];
    Given('작업 정의', () => {});
    When('작업마다 시간 상한과 캐시 키를 보면', () => {
      seen = PIPELINE.map((j) => ({
        timeout: j.timeout,
        key: j.steps.find((s) => s.uses?.startsWith('actions/cache'))?.with?.key,
      }));
    });
    Then('상한은 15분 이하이고 캐시 키는 OS와 잠금 파일 해시를 담는다', () => {
      for (const s of seen) {
        expect(s.timeout).toBeLessThanOrEqual(15);
        expect(s.key).toMatch(/runner\.os.*hashFiles\('pnpm-lock\.yaml'\)/);
      }
    });
  });

  Scenario('e2e는 프로젝트를 빠짐없이 한 번씩 나눠 돌리고 실패 증거를 남긴다', ({ Given, When, Then }) => {
    let grouped: string[] = [];
    Given('작업 정의와 Playwright 프로젝트 목록', () => {});
    When('e2e 작업의 프로젝트 묶음을 모으면', () => {
      grouped = Object.values(E2E_GROUPS).flat();
    });
    Then('모든 프로젝트가 정확히 한 묶음에 있고 실패 시 결과를 올린다', () => {
      expect(grouped.sort()).toEqual((config.projects ?? []).map((p) => p.name).sort());
      // 묶음 밖 프로젝트를 끌어오면 묶음이 겹친다: 의존은 같은 묶음 안에서만.
      for (const p of config.projects ?? [])
        for (const d of p.dependencies ?? [])
          expect(Object.values(E2E_GROUPS).some((g) => g.includes(d) && g.includes(p.name as string))).toBe(true);
      expect(byId('e2e').steps.some((s) => s.if === 'failure()' && s.uses?.startsWith('actions/upload-artifact'))).toBe(
        true,
      );
    });
  });
});
