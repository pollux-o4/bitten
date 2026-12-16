import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { createFakeComfy } from '@bitten/comfy';
import type { WorkflowActResultDto } from '@bitten/contracts';
import type { ComfyPort, SurfaceEvent, SurfaceNode, SurfaceOutcome, WorkflowReading } from '@bitten/domain';
import { expect } from 'vitest';
import { allowed } from '../../../packages/comfy/src/frontend/chrome.ts';
import { createEngineRegistry } from './engine-registry.ts';
import { actOnWorkflow } from './workflow-act.ts';

// WF-004 사례의 정본은 features/WF-004.feature.
const feature = await loadFeature('apps/host/features/WF-004.feature');
const pairs = (s: string) => Object.fromEntries(s.split(',').map((p) => p.split('=') as [string, string]));

const WORKFLOW = {
  nodes: [{ id: 9, type: 'RemotePromptEnhancer', pos: [0, 0], size: [300, 160], mode: 0, widgets_values: ['', 'a'] }],
  links: [],
  groups: [],
};
const READING: WorkflowReading = {
  prompt: { '9': { class_type: 'RemotePromptEnhancer', inputs: { server_url: '', profile_id: 'a' } } },
  notes: [],
  shape: [],
  special: [],
  widgets: { '9': { widgets: [{ name: '프로필 새로고침', value: '프로필 새로고침', kind: 'action', action: '9#2' }] } },
};
const EMPTY = { values: {}, widgets: {}, combos: {}, layers: [], notices: [] };

/** 엔진 화면 대역: 누름·손을 기록하고 정해 둔 결과를 돌려준다. */
function engineWith(onAct: () => SurfaceOutcome, onEvent: (e: SurfaceEvent) => SurfaceOutcome) {
  const calls: { values?: Readonly<Record<string, unknown>>; action?: string; event?: SurfaceEvent }[] = [];
  const engine: ComfyPort = {
    ...createFakeComfy('a'),
    workflowFiles: async () => [{ path: 'x.json', size: 1, modified: 1 }],
    readWorkflow: async () => WORKFLOW,
    interpret: async () => READING,
    act: async (_wf, values, action) => (calls.push({ values, action }), onAct()),
    interact: async (event) => (calls.push({ event }), onEvent(event)),
  };
  return { calls, deps: { engines: createEngineRegistry([engine]) } };
}

describeFeature(feature, ({ Scenario, ScenarioOutline }) => {
  ScenarioOutline(
    'wf_004_policy 확장의 POST 조회는 지나가고 ComfyUI 본체 쓰기는 막힌다',
    ({ Given, When, Then }, row) => {
      let origin = '';
      let pass = false;
      Given('엔진 출처가 {string}이다', (_, o: string) => {
        origin = o;
      });
      When('"<방법>" "<주소>"로 요청하면', () => {
        pass = allowed(origin, row['방법'], new URL(row['주소'], origin).href);
      });
      Then('판정은 "<판정>"이다', () => expect(pass ? '허용' : '막힘').toBe(row['판정']));
    },
  );

  Scenario('wf_004_press 단추를 누르면 확장이 채운 목록과 바꾼 값이 상세에 반영된다', ({ Given, And, When, Then }) => {
    let rig: ReturnType<typeof engineWith>;
    let out: WorkflowActResultDto;
    Given('프롬프트 개선 노드 9에 "프로필 새로고침" 단추가 있는 워크플로가 있다', () => {});
    And('단추를 누르면 확장이 "9.profile_id" 목록을 "a,b"로 채우고 값을 "b"로 바꾼다', () => {
      const row = {
        name: '프로필 2개 · 새로고침',
        value: '프로필 2개 · 새로고침',
        kind: 'action' as const,
        action: '9#2',
      };
      rig = engineWith(
        () => ({
          ...EMPTY,
          values: { '9.profile_id': 'b' },
          widgets: { '9': { widgets: [row] } },
          combos: { '9.profile_id': ['a', 'b'] },
        }),
        () => EMPTY,
      );
    });
    When('이번 실행 값 {string}로 단추 {string}을 누르면', async (_, v: string) => {
      out = await actOnWorkflow(rig.deps, 'a:x.json', { values: pairs(v), action: '9#2' });
    });
    Then('엔진 화면은 실행 값 {string}을 얹고 단추를 부른다', (_, v: string) => {
      expect(rig.calls[0]).toEqual({ values: pairs(v), action: '9#2' });
    });
    And('결과 값은 {string}이다', (_, v: string) => expect(out.values).toEqual(pairs(v)));
    And('상세의 {string} 선택지는 {string}이다', (_, key: string, list: string) => {
      expect(out.detail.options.find((o) => o.key === key)?.choices).toEqual(list.split(','));
    });
    And('지도 노드 9의 단추 줄 이름은 {string}이다', (_, name: string) => {
      const node = out.detail.layout?.nodes.find((n) => n.id === '9');
      expect(node?.widgets?.find((w) => w.kind === 'action')?.name).toBe(name);
    });
  });

  Scenario('wf_004_surface 단추가 띄운 대화창을 비추고 입력을 되돌려 보낸다', ({ Given, When, Then, And }) => {
    const dialog: SurfaceNode = {
      id: 1,
      tag: 'div',
      attrs: { role: 'dialog' },
      kids: [
        { id: 2, tag: 'h2', kids: ['프로필 관리'] },
        { id: 3, tag: 'input', attrs: { type: 'text', value: '' } },
        { id: 4, tag: 'button', kids: ['저장'] },
      ],
    };
    const open = { ...EMPTY, layers: [dialog] };
    let rig: ReturnType<typeof engineWith>;
    let out: WorkflowActResultDto;
    const find = (n: SurfaceNode, tag: string): SurfaceNode[] =>
      [n.tag === tag ? [n] : [], ...(n.kids ?? []).map((k) => (typeof k === 'string' ? [] : find(k, tag)))].flat();
    Given('단추를 누르면 확장이 제목 "프로필 관리"와 이름 칸, "저장" 단추가 있는 대화창을 띄운다', () => {
      rig = engineWith(
        () => open,
        (e) => (e.type === 'click' ? EMPTY : open),
      );
    });
    When('단추를 누르면', async () => {
      out = await actOnWorkflow(rig.deps, 'a:x.json', { values: {}, action: '9#2' });
    });
    Then('결과의 대화창 제목은 "프로필 관리"이고 칸 하나와 단추 하나가 있다', () => {
      const [layer] = out.layers as SurfaceNode[];
      expect(layer && find(layer, 'h2')[0]?.kids).toEqual(['프로필 관리']);
      expect(layer && [find(layer, 'input').length, find(layer, 'button').length]).toEqual([1, 1]);
    });
    When('이름 칸에 "night"를 넣고 "저장"을 누르면', async () => {
      await actOnWorkflow(rig.deps, 'a:x.json', { values: {}, event: { id: 3, type: 'input', value: 'night' } });
      out = await actOnWorkflow(rig.deps, 'a:x.json', { values: {}, event: { id: 4, type: 'click' } });
    });
    Then('엔진 화면에 "input" 다음 "click"이 전해진다', () => {
      expect(rig.calls.flatMap((c) => (c.event ? [c.event.type] : []))).toEqual(['input', 'click']);
    });
    And('확장이 대화창을 닫으면 결과에 대화창이 없다', () => expect(out.layers).toEqual([]));
  });
});
