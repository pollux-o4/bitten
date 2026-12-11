import type { WorkflowOptionDto } from '@bitten/contracts';
import { describe, expect, it } from 'vitest';
import { editableIds, nodeIndex } from './nodeIndex';

const opt = (node: string, input: string, type = 'KSampler') =>
  ({ key: `${node}.${input}`, node, input, type, kind: 'number', value: 0 }) as unknown as WorkflowOptionDto;
const node = (id: string, type: string, extra: object = {}) => ({
  id,
  type,
  title: type,
  x: 0,
  y: 0,
  w: 1,
  h: 1,
  mode: 0,
  ...extra,
});

describe('wf_002 노드 색인', () => {
  const options = [opt('3', 'seed'), opt('57:27', 'text', 'CLIPTextEncode'), opt('99', 'steps')];
  const index = nodeIndex({
    terms: { KSampler: { name: '이미지 생성 샘플러', desc: '노이즈를 걷어 내 이미지 생성' } },
    options,
    layout: {
      nodes: [
        node('3', 'KSampler'),
        node('57', 'box', {
          title: 'Text to Image',
          widgets: [{ name: 'text', value: 'a', from: '57:27', label: 'negative' }],
        }),
      ],
      links: [],
      groups: [],
      subgraphs: { '57': { name: 'Text to Image', nodes: [node('57:27', 'CLIPTextEncode')], links: [], groups: [] } },
    },
  });
  it('wf_002_node_index: 이름·설명·값을 한 번에, 상자는 끌어올린 값도 갖는다', () => {
    expect(index.get('3')).toMatchObject({ label: '이미지 생성 샘플러', desc: '노이즈를 걷어 내 이미지 생성' });
    expect(index.get('57')?.options.map((o) => o.key)).toEqual(['57:27.text']);
    expect(index.get('57:27')?.options.map((o) => o.key)).toEqual(['57:27.text']);
  });
  it('wf_002_node_index_label: 상자에서 고를 때는 서브그래프 입력 이름, 안쪽 노드에서는 원래 이름', () => {
    expect(index.get('57')?.labels?.get('57:27.text')).toBe('negative');
    expect(index.get('57:27')?.labels?.get('57:27.text')).toBeUndefined();
  });
  it('wf_002_node_index_orphan: 지도에 없는 노드의 값도 잃지 않는다', () => {
    expect(index.get('99')).toMatchObject({ label: 'KSampler' });
    expect([...editableIds(index)].sort()).toEqual(['3', '57', '57:27', '99']);
  });
});
