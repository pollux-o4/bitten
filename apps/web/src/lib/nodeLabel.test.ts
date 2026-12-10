import { describe, expect, it } from 'vitest';
import { nodeDesc, nodeLabel } from './nodeLabel';

const terms = { KSampler: { name: '이미지 생성 샘플러', desc: '노이즈를 걷어 내 이미지 생성' } };

describe('wf_002 노드 이름', () => {
  it('wf_002_node_label: 작성자 제목 → 용어집 이름 → 원래 이름 순', () => {
    expect(nodeLabel({ type: 'KSampler', title: 'KSampler' }, terms)).toBe('이미지 생성 샘플러');
    expect(nodeLabel({ type: 'KSampler', title: '1단계 생성' }, terms)).toBe('1단계 생성');
    expect(nodeLabel({ type: 'MyCustom', title: 'MyCustom' }, terms)).toBe('MyCustom');
    expect(nodeLabel({ type: 'KSampler' }, undefined)).toBe('KSampler');
    expect(nodeDesc('KSampler', terms)).toBe('노이즈를 걷어 내 이미지 생성');
  });
});
