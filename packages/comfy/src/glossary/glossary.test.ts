import { describe, expect, it } from 'vitest';
import { nodeDescs } from './index.ts';

const descs = Object.entries(nodeDescs());

describe('노드 용어집', () => {
  it('glossary_style: 설명은 서술어미 없는 40자 이내', () => {
    const bad = descs.filter(
      ([, desc]) => !desc.trim() || desc.length > 40 || /(다|요|니다|음|함)\.?$/.test(desc) || /[.。]$/.test(desc),
    );
    expect(bad.map(([k, desc]) => `${k}: ${desc}`)).toEqual([]);
  });
});
