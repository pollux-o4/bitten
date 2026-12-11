import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { AssistChatDto, createSseDecoder, normalizeLlmUrl, sseFrame } from './index.ts';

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

  it('assist_002_images: 사진은 사용자 말에만, 갤러리 id 또는 PNG·JPEG·WebP data URL, 한 요청 합계 4장', () => {
    const ok = (images: unknown[], role = 'user') =>
      v.safeParse(AssistChatDto, { messages: [{ role, content: '', images }] }).success;
    const data = { kind: 'data', url: 'data:image/webp;base64,AAAA' };
    expect(ok([data, { kind: 'asset', id: 'a1' }])).toBe(true);
    expect(ok([data], 'assistant')).toBe(false);
    expect(ok([{ kind: 'data', url: 'https://x/a.png' }])).toBe(false);
    expect(ok([{ kind: 'data', url: 'data:image/gif;base64,AAAA' }])).toBe(false);
    expect(ok(Array(5).fill(data))).toBe(false);
    const split = { role: 'user', content: '', images: [data, data, data] };
    expect(v.safeParse(AssistChatDto, { messages: [split, split] }).success).toBe(false);
  });
});
