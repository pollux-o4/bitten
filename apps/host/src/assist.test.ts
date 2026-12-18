// ASSIST-001·003 · 경계 계약만: HTTP 연결 · 스트림 조립 · 끊김 · 사진. 가짜 fetch가 실제 어댑터를 구동한다(네트워크 없음). 연결 규칙 사례는 ASSIST-003.feature.

import type { AddressInfo } from 'node:net';
import { API, type AssistEvent, apiPath, createSseDecoder } from '@bitten/contracts';
import { assistChatWire, PROTOBUF_TYPE } from '@bitten/contracts/wire';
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
    fetch(`${base}${path}`, {
      method,
      ...(body instanceof Uint8Array
        ? { headers: { 'content-type': PROTOBUF_TYPE }, body: Buffer.from(body) }
        : body
          ? { body: JSON.stringify(body) }
          : {}),
    });
}

describe('assist_001', () => {
  it('assist_003_routes: 연결 추가 → 켜기 → 지우기가 HTTP로 이어진다(규칙 사례는 ASSIST-003.feature)', async () => {
    const call = await host(async () => json({ data: [{ id: 'qwen' }] }));
    expect(
      (await call(API.assistChat, 'POST', assistChatWire.encode({ messages: [{ role: 'user', content: 'hi' }] })))
        .status,
    ).toBe(409);
    const link = await (await call(API.assistLinks, 'POST', { url: 'localhost:1/' })).json();
    expect(await (await call(API.assist, 'PUT', { enabled: true })).json()).toMatchObject({
      enabled: true,
      activeId: link.id,
    });
    expect((await call(apiPath(API.assistLink, { id: link.id }), 'DELETE')).status).toBe(204);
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
    await call(API.assistLinks, 'POST', { url: 'http://llm' });
    await call(API.assist, 'PUT', { enabled: true });
    const raw = await (
      await call(API.assistChat, 'POST', assistChatWire.encode({ messages: [{ role: 'user', content: 'hi' }] }))
    ).text();
    expect(
      createSseDecoder()
        .push(raw)
        .map((p) => JSON.parse(p)),
    ).toEqual([{ type: 'thinking', text: '음' }, { type: 'delta', text: '안녕' }, { type: 'done' }]);
  });

  it('assist_001_probe: 연결 확인 실패를 원인별 코드로 나눈다 — 닿지 않음·키 거절·호환 아님', async () => {
    const cases: [typeof fetch, string][] = [
      [
        async () => {
          throw new TypeError('fetch failed');
        },
        'assist.unreachable',
      ],
      [async () => new Response('no', { status: 401 }), 'assist.keyRejected'],
      [async () => new Response('no', { status: 403 }), 'assist.keyRejected'],
      [async () => new Response('<html>'), 'assist.notCompatible'],
      [async () => json({ ok: true }), 'assist.notCompatible'],
    ];
    for (const [fetchFn, code] of cases) {
      const call = await host(fetchFn);
      const res = await call(API.assistLinks, 'POST', { url: 'http://llm' });
      expect(res.status).toBe(409);
      expect((await res.json()).code).toBe(code);
    }
  });

  it('assist_001_stream_key: 대화 중 키가 거절되면 키 거절 오류로 끝낸다', async () => {
    const port = openAiCompatible({ url: 'http://llm' }, async () => new Response('no', { status: 401 }));
    expect(await collect(port.chat([], new AbortController().signal))).toEqual([
      { type: 'error', code: 'assist.keyRejected' },
    ]);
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
      memberAllowed: () => false,
      llm: (conn) =>
        openAiCompatible(conn, async (_i, init) => {
          bodies.push(JSON.parse(String(init?.body)));
          return json({ choices: [{ message: { content: '네' } }] });
        }),
    });
    const small = await png(10, 20);
    const run = await service.chat({
      messages: [
        {
          role: 'user',
          content: '뭐야?',
          images: [
            { kind: 'asset', id: 'a1' },
            { kind: 'data', type: 'image/png', bytes: small },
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
      memberAllowed: () => false,
      llm: () => ({
        models: async () => [],
        chat: () => {
          called = true;
          return (async function* () {})();
        },
      }),
    });
    for (const image of [
      { kind: 'data', type: 'image/png', bytes: new Uint8Array([0, 0, 0]) },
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
