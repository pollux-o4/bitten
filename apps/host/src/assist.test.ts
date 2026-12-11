// ASSIST-001 · 핵심 계약만: 켜기 관문 · 키 비노출 · 스트림 조립 · 끊김. 가짜 fetch가 실제 어댑터를 구동한다(네트워크 없음).

import type { AddressInfo } from 'node:net';
import { API, type AssistEvent, createSseDecoder } from '@bitten/contracts';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from './app.ts';
import { openAiCompatible } from './assist-llm.ts';
import { createEngineRegistry } from './engine-registry.ts';
import { createMemoryStore } from './store.ts';

const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });
/** 조각을 일부러 줄 중간에서 끊어 보내는 스트림. */
const sse = (...parts: string[]) =>
  new Response(new Blob(parts).stream().pipeThrough(new TransformStream()), {
    headers: { 'content-type': 'text/event-stream' },
  });
const collect = async (it: AsyncIterable<AssistEvent>) => {
  const out: AssistEvent[] = [];
  for await (const e of it) out.push(e);
  return out;
};

let close: (() => void) | undefined;
afterEach(() => {
  close?.();
  close = undefined;
});

async function host(fetchFn: typeof fetch) {
  const store = createMemoryStore();
  const server = createApp({
    engines: createEngineRegistry([]),
    store,
    assistLlm: (conn) => openAiCompatible(conn, fetchFn),
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  close = () => (server.close(), store.close());
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return (path: string, method = 'GET', body?: unknown) =>
    fetch(`${base}${path}`, { method, ...(body ? { body: JSON.stringify(body) } : {}) });
}

describe('assist_001', () => {
  it('assist_001_enable_gate: 꺼짐에서 시작, 확인 실패면 켜기 거부, 성공하면 켜지고 키는 hasKey로만 보인다', async () => {
    let up = false;
    const call = await host(async () => (up ? json({ data: [{ id: 'qwen' }] }) : new Response('', { status: 502 })));
    expect(await (await call(API.assist)).json()).toEqual({ enabled: false, hasKey: false });
    expect((await call(API.assistChat, 'POST', { messages: [{ role: 'user', content: 'hi' }] })).status).toBe(409);

    const denied = await call(API.assist, 'PUT', { url: 'localhost:1', key: 'sk-secret', enabled: true });
    expect([denied.status, (await denied.json()).code]).toEqual([409, 'assist.unreachable']);

    up = true;
    const res = await (await call(API.assist, 'PUT', { url: 'localhost:1/', key: 'sk-secret', enabled: true })).text();
    expect(JSON.parse(res)).toEqual({ enabled: true, url: 'http://localhost:1', hasKey: true });
    expect(res).not.toContain('sk-secret');
  });

  it('assist_001_stream: 줄 중간에서 끊긴 SSE를 생각·답·끝으로 조립해 web에 흘린다', async () => {
    const call = await host(async (input) =>
      String(input).endsWith('/v1/models')
        ? json({ data: [] })
        : sse(
            'data: {"choices":[{"delta":{"reasoning_content":"음"}}]}\n\nda',
            'ta: {"choices":[{"delta":{"content":"안녕"}}]}\n\ndata: [DONE]\n\n',
          ),
    );
    await call(API.assist, 'PUT', { url: 'http://llm', enabled: true });
    const raw = await (await call(API.assistChat, 'POST', { messages: [{ role: 'user', content: 'hi' }] })).text();
    expect(
      createSseDecoder()
        .push(raw)
        .map((p) => JSON.parse(p)),
    ).toEqual([{ type: 'thinking', text: '음' }, { type: 'delta', text: '안녕' }, { type: 'done' }]);
  });

  it('assist_001_adapter: 스트림을 무시한 JSON도 받고, 끊긴 요청은 오류 없이 멈춘다', async () => {
    const port = openAiCompatible({ url: 'http://llm' }, async () =>
      json({ choices: [{ message: { content: '네' } }] }),
    );
    const ac = new AbortController();
    expect(await collect(port.chat([], ac.signal))).toEqual([{ type: 'delta', text: '네' }, { type: 'done' }]);

    ac.abort();
    const aborted = openAiCompatible({ url: 'http://llm' }, async (_i, init) => {
      throw init?.signal?.reason ?? new Error('aborted');
    });
    expect(await collect(aborted.chat([], ac.signal))).toEqual([]);
  });
});
