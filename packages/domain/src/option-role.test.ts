import { describe, expect, it } from 'vitest';
import { roleOf } from './option-role.ts';

const role = (over: Partial<Parameters<typeof roleOf>[0]>) =>
  roleOf({
    kind: 'text',
    type: 'T',
    input: 'x',
    value: '',
    combo: false,
    negative: false,
    feedsPrompt: false,
    ...over,
  });

describe('옵션 역할', () => {
  it.each([
    ['image', { kind: 'image', input: 'image' }],
    ['seed', { kind: 'number', input: 'noise_seed', type: 'KSampler' }],
    ['prompt', { input: 'positive', type: 'EfficientLoader' }],
    ['prompt', { input: 'value', type: 'PrimitiveStringMultiline', feedsPrompt: true }],
    ['etc', { input: 'value', type: 'PrimitiveStringMultiline' }],
    ['negative', { input: 'text', negative: true }],
    ['negative', { input: 'negative_prompt' }],
    ['model', { input: 'file', value: 'sub/a.gguf', negative: true }],
    ['model', { input: 'weight_dtype', type: 'UNETLoader', combo: true }],
    ['sampling', { input: 'steps', kind: 'number' }],
    ['size', { input: 'width', kind: 'number' }],
    ['etc', { input: 'text', combo: true }],
  ] as const)('wf_002_%s 역할을 가려낸다', (want, over) => {
    expect(role(over)).toBe(want);
  });
});
