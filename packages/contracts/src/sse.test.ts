import { describe, expect, it } from 'vitest';
import { createSseDecoder, normalizeLlmUrl, sseFrame } from './index.ts';

describe('assist_001_contract', () => {
  it('assist_001_sse_decoder: 조각으로 와도 완성된 data만 순서대로 내놓고, 끝에서 남은 줄을 비운다', () => {
    const d = createSseDecoder();
    expect(d.push('data: {"a":1}\n\ndata: {"b"')).toEqual(['{"a":1}']);
    expect(d.push(':2}\r\n\r\n: ping\n\nevent: x\ndata: [DONE]')).toEqual(['{"b":2}']);
    expect(d.end()).toEqual(['[DONE]']);
    expect(createSseDecoder().push(sseFrame({ type: 'done' }))).toEqual(['{"type":"done"}']);
  });

  it('assist_001_llm_url: 스킴 없으면 http를 붙이고 끝 / 를 뗀다, 주소가 아니면 undefined', () => {
    expect(normalizeLlmUrl(' localhost:11434/ ')).toBe('http://localhost:11434');
    expect(normalizeLlmUrl('https://x.ts.net/v1')).toBe('https://x.ts.net/v1');
    expect(normalizeLlmUrl('ftp://x')).toBeUndefined();
    expect(normalizeLlmUrl('')).toBeUndefined();
  });
});
