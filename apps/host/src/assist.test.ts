// ASSIST-001 · 핵심 계약만: 켜기 관문 · 키 비노출 · 스트림 조립 · 끊김. 가짜 fetch가 실제 어댑터를 구동한다(네트워크 없음).

import type { AddressInfo } from 'node:net';
import { API, type AssistEvent, createSseDecoder } from '@bitten/contracts';
import sharp from 'sharp';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from './app.ts';
import { createAssistService } from './assist.ts';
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
  close = () => {
    server.close();
    store.close();
  };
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

describe('assist_002', () => {
  const png = (w: number, h: number) =>
    sharp({ create: { width: w, height: h, channels: 3, background: '#c84' } })
      .png()
      .toBuffer();

  it('assist_002_images: 갤러리 id·data URL을 긴 변 1024 JPEG로 맞춰(llama.cpp는 WebP를 못 읽음) 글 뒤에 image_url로 보낸다', async () => {
    const bodies: { messages: { content: unknown }[] }[] = [];
    const store = createMemoryStore();
    store.assist.save({ id: 'default', createdAt: 0, enabled: true, url: 'http://llm' });
    const big = await png(3000, 1000);
    const service = createAssistService({
      store,
      now: () => 0,
      readAsset: async (id) => (id === 'a1' ? new Uint8Array(big) : undefined),
      llm: (conn) =>
        openAiCompatible(conn, async (_i, init) => {
          bodies.push(JSON.parse(String(init?.body)));
          return json({ choices: [{ message: { content: '네' } }] });
        }),
    });
    const small = `data:image/png;base64,${(await png(10, 20)).toString('base64')}`;
    const run = await service.chat({
      messages: [
        {
          role: 'user',
          content: '뭐야?',
          images: [
            { kind: 'asset', id: 'a1' },
            { kind: 'data', url: small },
          ],
        },
      ],
    });
    await collect(run(new AbortController().signal));
    const parts = bodies[0]?.messages.at(-1)?.content as { type: string; text?: string; image_url?: { url: string } }[];
    expect(parts.map((p) => p.type)).toEqual(['text', 'image_url', 'image_url']);
    const meta = await sharp(Buffer.from(parts[1]?.image_url?.url.split(',')[1] ?? '', 'base64')).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(['jpeg', 1024, 341]);
    store.close();
  });

  it('assist_002_bad_image: 그림이 아니거나 없는 id면 LLM을 부르지 않고 400 assist.image', async () => {
    const store = createMemoryStore();
    store.assist.save({ id: 'default', createdAt: 0, enabled: true, url: 'http://llm' });
    let called = false;
    const service = createAssistService({
      store,
      now: () => 0,
      readAsset: async () => undefined,
      llm: () => ({
        models: async () => [],
        chat: () => {
          called = true;
          return (async function* () {})();
        },
      }),
    });
    for (const image of [
      { kind: 'data', url: 'data:image/png;base64,AAAA' },
      { kind: 'asset', id: 'gone' },
    ] as const)
      await expect(service.chat({ messages: [{ role: 'user', content: '', images: [image] }] })).rejects.toMatchObject({
        status: 400,
        code: 'assist.image',
      });
    expect(called).toBe(false);
    store.close();
  });
});
