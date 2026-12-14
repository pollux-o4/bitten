import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import type { WorkflowLayoutDto } from '@bitten/contracts';
import { expect } from 'vitest';
import { wiresOf } from './lib/mapLook';
import { type FaceKind, faceOf, socketAt } from './lib/nodeFace';

const feature = await loadFeature('apps/web/features/WF-002.feature');
type Node = WorkflowLayoutDto['nodes'][number];
const base: Node = { id: '1', type: 'T', title: 'T', x: 0, y: 0, w: 300, h: 400, mode: 0 };

/** "name:kind=value" 목록(값 끝 ~ = 선 꽂힘, \n = 줄바꿈). 종류가 없으면 값 모양으로 정한다. */
const widgetsFrom = (spec: string): NonNullable<Node['widgets']> =>
  spec.split(',').map((item) => {
    const [head = '', raw = ''] = item.split('=');
    const [name = '', kind] = head.split(':');
    const linked = raw.endsWith('~');
    const text = raw.replace(/~$/, '').replace(/\\n/g, '\n');
    const value = text === 'true' ? true : text !== '' && !Number.isNaN(Number(text)) ? Number(text) : text;
    return { name, value, ...(kind ? { kind: kind as FaceKind } : {}), ...(linked ? { linked: true as const } : {}) };
  });

describeFeature(feature, ({ Scenario, ScenarioOutline }) => {
  ScenarioOutline('위젯 종류마다 ComfyUI와 같은 칸으로 펼친다', ({ Given, When, Then }, ex) => {
    let node = base;
    let kinds: string[] = [];
    Given('노드 위젯이 {string}이다', () => {
      node = { ...base, widgets: widgetsFrom(ex['위젯']) };
    });
    When('노드 본문을 펼치면', () => {
      kinds = faceOf(node).widgets.map((w) => w.kind);
    });
    Then('칸 종류는 {string}이다', () => expect(kinds.join(',')).toBe(ex['종류']));
  });

  Scenario(
    '선 꽂힌 위젯은 값 칸 대신 입력 소켓 줄이 되고 선은 같은 타입 소켓에 붙는다',
    ({ Given, When, Then, And }) => {
      let node = base;
      let face = faceOf(base);
      Given('입력 소켓 "ref:IMAGE", 출력 "IMAGE:IMAGE", 선 꽂힌 위젯 "width"인 노드', () => {
        node = {
          ...base,
          inputs: [{ name: 'ref', type: 'IMAGE' }],
          outputs: [{ name: 'IMAGE', type: 'IMAGE', linked: true }],
          widgets: widgetsFrom('width:number=1024~,steps:number=12'),
        };
      });
      When('노드 본문을 펼치면', () => {
        face = faceOf(node);
      });
      Then('입력 소켓은 "ref,width", 출력 소켓은 "IMAGE"이다', () => {
        const names = (side: string) =>
          face.sockets
            .filter((s) => s.side === side)
            .map((s) => s.name)
            .join(',');
        expect([names('in'), names('out'), face.widgets.map((w) => w.name).join(',')]).toEqual([
          'ref,width',
          'IMAGE',
          'steps',
        ]);
      });
      And('IMAGE 선의 끝은 출력 소켓 높이다', () => {
        const next = { ...base, id: '2', x: 600 };
        const [wire] = wiresOf(
          [{ from: '1', to: '2', type: 'IMAGE' }],
          new Map([
            ['1', node],
            ['2', next],
          ]),
          new Map([['1', face]]),
        );
        expect(wire?.d.startsWith(`M300 ${socketAt(face, 'out', 'IMAGE')?.y}`)).toBe(true);
      });
    },
  );

  Scenario('같은 타입 입력이 둘이면 선은 칸 번호대로 붙는다', ({ Given, When, Then }) => {
    let node = base;
    let d = '';
    Given('입력 소켓 "positive:CONDITIONING", "negative:CONDITIONING"인 노드', () => {
      node = {
        ...base,
        id: '2',
        x: 600,
        inputs: [
          { name: 'positive', type: 'CONDITIONING' },
          { name: 'negative', type: 'CONDITIONING', linked: true },
        ],
      };
    });
    When('두 번째 칸으로 CONDITIONING 선이 들어오면', () => {
      const [wire] = wiresOf(
        [{ from: '1', to: '2', type: 'CONDITIONING', fromSlot: 0, toSlot: 1 }],
        new Map([
          ['1', base],
          ['2', node],
        ]),
        new Map([['2', faceOf(node)]]),
      );
      d = wire?.d ?? '';
    });
    Then('선의 끝은 negative 소켓 높이다', () => {
      const y = faceOf(node).sockets.find((s) => s.name === 'negative')?.y;
      expect(d.endsWith(`600 ${y}`)).toBe(true);
    });
  });
});
