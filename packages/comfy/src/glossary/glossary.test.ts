import { describe, expect, it } from 'vitest';
import { nodeDesc, nodeDescs } from './index.ts';

const descs = Object.entries(nodeDescs());

describe('노드 용어집', () => {
  it('glossary_known: 자주 쓰는 공식 노드가 들어 있다', () => {
    for (const t of ['CLIPTextEncode', 'KSampler', 'SaveImage', 'VAEDecode', 'LoadImage', 'CheckpointLoaderSimple'])
      expect(nodeDesc(t), t).toBeDefined();
  });

  it('glossary_style: 설명은 서술어미 없는 40자 이내', () => {
    const bad = descs.filter(
      ([, desc]) => !desc.trim() || desc.length > 40 || /(다|요|니다|음|함)\.?$/.test(desc) || /[.。]$/.test(desc),
    );
    expect(bad.map(([k, desc]) => `${k}: ${desc}`)).toEqual([]);
  });

  it('glossary_unknown: 모르는 노드는 undefined', () => {
    expect(nodeDesc('SomeCustomNode_xyz')).toBeUndefined();
  });
});
