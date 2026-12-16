import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import type { WorkflowLayoutDto } from '@bitten/contracts';
import { expect } from 'vitest';
import { ref } from 'vue';
import { useLayoutDraft } from './lib/layoutDraft';
import { resized } from './lib/layoutGrab';
import { entersOnPress, nodeAccess } from './lib/mapLook';

const feature = await loadFeature('apps/web/features/WF-003-sub.feature');
const node = (id: string, x = 0, y = 0) => ({ id, type: 'T', title: id, x, y, w: 100, h: 50, mode: 0 });
const box = { title: 'G', x: 0, y: 0, w: 300, h: 300 };
const layout = (): WorkflowLayoutDto => ({
  nodes: [{ ...node('29'), subgraph: true }],
  links: [],
  groups: [box],
  subgraphs: { '29': { name: 'S', nodes: [node('29:5')], links: [], groups: [box] } },
});

describeFeature(feature, ({ Scenario }) => {
  Scenario(
    'wf_003_sub_enter_edit 편집 중에도 상자는 들어갈 수 있고, 본문을 누르면 고르기다',
    ({ Given, Then, And }) => {
      const ctx = { editable: new Set<string>(), enterable: layout().subgraphs ?? {}, editing: false };
      Given('상자 {string}가 있는 워크플로를 편집 중이다', () => {
        ctx.editing = true;
      });
      Then('상자 {string}는 들어갈 수 있다', (_, id: string) => {
        expect(nodeAccess(id, ctx)).toMatchObject({ enter: true, pick: true });
      });
      And('상자 본문을 누르면 들어가지 않고, 아래 띠를 누르면 들어간다', () => {
        const can = nodeAccess('29', ctx);
        expect(entersOnPress(can, false, true)).toBe(false);
        expect(entersOnPress(can, true, true)).toBe(true);
      });
    },
  );

  Scenario(
    'wf_003_sub_move 상자 안에서 옮긴 노드와 묶음 칸은 그 상자 경로로 저장된다',
    ({ Given, When, Then, And }) => {
      const scope = ref('');
      const d = useLayoutDraft(ref(layout()), scope);
      Given('상자 {string} 안을 보고 있다', (_, id: string) => {
        scope.value = id;
      });
      When('안쪽 노드 {string}를 (40, 50)으로, 첫 묶음 칸을 (1, 2)로 옮기면', (_, id: string) => {
        d.move({ nodes: [[id, 40, 50]], groups: [[0, 1, 2]] });
      });
      Then('화면의 {string}는 (40, 50)에 있다', (_, id: string) => {
        expect(d.view.value?.nodes.find((n) => n.id === id)).toMatchObject({ x: 40, y: 50 });
      });
      And(
        '저장할 배치에 {string}는 (40, 50), 상자 {string}의 첫 묶음 칸은 (1, 2)로 담긴다',
        (_, id: string, sub: string) => {
          const p = d.placement();
          expect(p.nodes[id]).toEqual([40, 50]);
          expect(p.subgroups?.[sub]?.[0]).toEqual([1, 2, 300, 300]);
        },
      );
      And('최상위 묶음 칸은 그대로다', () => {
        expect(d.placement().groups[0]).toEqual([0, 0, 300, 300]);
      });
    },
  );

  Scenario(
    'wf_003_node_resize 편집 중 노드 오른쪽 아래 모서리를 끌면 크기가 바뀌고 저장된다',
    ({ Given, When, Then, And }) => {
      const scope = ref('');
      const d = useLayoutDraft(ref(layout()), scope);
      Given('상자 {string} 안을 보고 있다', (_, id: string) => {
        scope.value = id;
      });
      When('안쪽 노드 {string}의 모서리를 (300, 250)만큼 끌면', (_, id: string) => {
        d.move({ sizes: [[id, ...resized([100, 50], 300, 250)]] });
      });
      Then('화면의 {string}는 400×300이다', (_, id: string) => {
        expect(d.view.value?.nodes.find((n) => n.id === id)).toMatchObject({ w: 400, h: 300 });
      });
      And('저장할 배치에 {string} 크기 400×300이 담긴다', (_, id: string) => {
        expect(d.placement().sizes?.[id]).toEqual([400, 300]);
      });
      And('너무 작게 줄여도 120×40 아래로는 줄지 않는다', () => {
        expect(resized([100, 50], -500, -500)).toEqual([120, 40]);
      });
    },
  );
});
