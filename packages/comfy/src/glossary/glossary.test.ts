import { describe, expect, it } from 'vitest';
import { nodeTerm, nodeTerms } from './index.ts';

const terms = Object.entries(nodeTerms());

describe('노드 용어집', () => {
  it('glossary_known: 자주 쓰는 공식 노드가 들어 있다', () => {
    for (const t of ['CLIPTextEncode', 'KSampler', 'SaveImage', 'VAEDecode', 'LoadImage', 'CheckpointLoaderSimple'])
      expect(nodeTerm(t), t).toBeDefined();
  });

  it('glossary_style: 이름은 짧은 명사구, 설명은 서술어미 없는 40자 이내', () => {
    const bad = terms.filter(
      ([, v]) =>
        !v.name.trim() ||
        v.name.length > 24 ||
        !v.desc.trim() ||
        v.desc.length > 40 ||
        /(다|요|니다|음|함)\.?$/.test(v.desc) ||
        /[.。]$/.test(v.desc),
    );
    expect(bad.map(([k, v]) => `${k}: ${v.name} / ${v.desc}`)).toEqual([]);
  });

  it('glossary_unknown: 모르는 노드는 undefined', () => {
    expect(nodeTerm('SomeCustomNode_xyz')).toBeUndefined();
  });
});
