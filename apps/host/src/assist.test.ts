// ASSIST-001 · AI 도우미 설정·probe·SSE 채팅 테스트(가짜 fetch 주입, 네트워크·GPU 불필요).

import type { AddressInfo } from 'node:net';
import { API, type AssistEvent } from '@bitten/contracts';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from './app.ts';
import { createEngineRegistry } from './engine-registry.ts';
import { createMemoryStore } from './store.ts';

interface TestHost {
  baseUrl: string;
  close: () => Promise<void>;
}

async function startHost(assistFetch: typeof fetch): Promise<TestHost> {
  const store = createMemoryStore();
  const server = createApp({
    engines: createEngineRegistry([]),
    store,
    assistFetch,
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      store.close();
    },
  };
}

function parseSse(raw: string): AssistEvent[] {
  return raw
    .split('\n\n')
    .map((block) => block.trim())
    .filter((block) => block.startsWith('data:'))
    .map((block) => JSON.parse(block.slice(5).trim()) as AssistEvent);
}

describe('assist_001', () => {
  const closers: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (closers.length > 0) {
      await closers.pop()?.();
    }
  });

  async function mount(assistFetch: typeof fetch): Promise<string> {
    const host = await startHost(assistFetch);
    closers.push(host.close);
    return host.baseUrl;
  }

  it('assist_001 기본값은 꺼짐·주소 없음이며 키는 절대 노출하지 않는다', async () => {
    const fakeFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ data: [{ id: 'llama3' }] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    const base = await mount(fakeFetch);

    const initial = await fetch(`${base}${API.assist}`).then((r) => r.json());
    expect(initial).toEqual({ enabled: false, hasKey: false });
    expect('url' in initial).toBe(false);
    expect('key' in initial).toBe(false);

    const saved = await fetch(`${base}${API.assist}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url: 'http://llm.local:11434/', key: 'sk-secret-123', model: 'llama3', enabled: true }),
    }).then((r) => r.json());

    expect(saved).toEqual({
      enabled: true,
      url: 'http://llm.local:11434',
      model: 'llama3',
      hasKey: true,
    });
    expect(JSON.stringify(saved)).not.toContain('sk-secret-123');

    const loaded = await fetch(`${base}${API.assist}`).then((r) => r.json());
    expect(loaded).toEqual(saved);
    expect(JSON.stringify(loaded)).not.toContain('sk-secret-123');

    // url=null이면 enabled=false
    const cleared = await fetch(`${base}${API.assist}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url: null }),
    }).then((r) => r.json());
    expect(cleared).toEqual({ enabled: false, model: 'llama3', hasKey: true });
  });

  it('assist_001 probe 성공 시 모델 목록 반환, 저장된 키를 재사용한다', async () => {
    const seenAuth: Array<string | null> = [];
    const fakeFetch: typeof fetch = async (_input, init) => {
      const headers = new Headers(init?.headers);
      seenAuth.push(headers.get('authorization'));
      return new Response(JSON.stringify({ data: [{ id: 'm1' }, { id: 'm2' }] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    };
    const base = await mount(fakeFetch);

    // 먼저 키만 저장(꺼진 상태)
    await fetch(`${base}${API.assist}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ key: 'saved-key' }),
    });

    const res = await fetch(`${base}${API.assistProbe}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url: 'http://llm.local:8080/' }),
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ models: ['m1', 'm2'] });
    expect(seenAuth).toEqual(['Bearer saved-key']);
  });

  it('assist_001 probe 실패 시 409 assist.unreachable을 반환한다', async () => {
    const fakeFetch: typeof fetch = async () => {
      throw new Error('ECONNREFUSED');
    };
    const base = await mount(fakeFetch);

    const res = await fetch(`${base}${API.assistProbe}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url: 'http://llm.local:8080' }),
    });
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ code: 'assist.unreachable' });
  });

  it('assist_001 연결 확인 실패 시 enabled=true 저장을 거부하고 기존 설정을 유지한다', async () => {
    const fakeFetch: typeof fetch = async () => new Response('down', { status: 503 });
    const base = await mount(fakeFetch);

    const res = await fetch(`${base}${API.assist}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url: 'http://bad.local:11434', enabled: true }),
    });
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ code: 'assist.unreachable' });

    const after = await fetch(`${base}${API.assist}`).then((r) => r.json());
    expect(after).toEqual({ enabled: false, hasKey: false });
  });

  it('assist_001 꺼져 있을 때 chat은 409 assist.disabled를 반환한다', async () => {
    const base = await mount(async () => new Response('', { status: 500 }));
    const res = await fetch(`${base}${API.assistChat}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: '안녕' }] }),
    });
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ code: 'assist.disabled' });
  });

  it('assist_001 SSE 분할 청크를 delta·thinking·done 이벤트로 조립한다', async () => {
    let capturedBody: Record<string, unknown> | undefined;
    const fakeFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      if (url.endsWith('/v1/models')) {
        return new Response(JSON.stringify({ data: [{ id: 'qwen' }] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      capturedBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      const encoder = new TextEncoder();
      const chunks = [
        'data: {"choices":[{"delta":{"reasoning_con',
        'tent":"생각중"}}]}\n\n',
        'data: {"choices":[{"delta":{"reasoning":" 더 생각"}}]}\n\n',
        'data: {"choices":[{"delta":{"content":"안녕"}}]}\n\n',
        'data: {"choices":[{"delta":{"content":"하세요"}}]}\n\n',
        'data: [DONE]\n\n',
      ];
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          for (const c of chunks) controller.enqueue(encoder.encode(c));
          controller.close();
        },
      });
      return new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream' } });
    };
    const base = await mount(fakeFetch);

    await fetch(`${base}${API.assist}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url: 'http://llm.local:11434', model: 'qwen', enabled: true }),
    });

    const res = await fetch(`${base}${API.assistChat}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: '프롬프트 도와줘' }] }),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/event-stream');

    const events = parseSse(await res.text());
    expect(events).toEqual([
      { type: 'thinking', text: '생각중' },
      { type: 'thinking', text: ' 더 생각' },
      { type: 'delta', text: '안녕' },
      { type: 'delta', text: '하세요' },
      { type: 'done' },
    ]);
    expect(capturedBody?.model).toBe('qwen');
    expect(capturedBody?.stream).toBe(true);
    expect(capturedBody?.temperature).toBe(0.7);
    const msgs = capturedBody?.messages as Array<{ role: string; content: string }>;
    expect(msgs[0]?.role).toBe('system');
    expect(msgs[1]).toEqual({ role: 'user', content: '프롬프트 도와줘' });
  });

  it('assist_001 스트림을 무시하고 JSON을 주는 서버도 호환한다', async () => {
    const fakeFetch: typeof fetch = async (input) => {
      if (String(input).endsWith('/v1/models')) {
        return new Response(JSON.stringify({ data: [] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      return new Response(
        JSON.stringify({
          choices: [{ message: { reasoning_content: '추론', content: '결과 텍스트' } }],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    };
    const base = await mount(fakeFetch);

    await fetch(`${base}${API.assist}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url: 'http://llm.local:11434', enabled: true }),
    });

    const res = await fetch(`${base}${API.assistChat}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: '테스트' }] }),
    });
    expect(res.status).toBe(200);
    expect(parseSse(await res.text())).toEqual([
      { type: 'thinking', text: '추론' },
      { type: 'delta', text: '결과 텍스트' },
      { type: 'done' },
    ]);
  });

  it('assist_001 클라이언트가 연결을 끊으면 LLM 요청을 abort한다', async () => {
    let llmAborted!: () => void;
    const abortedPromise = new Promise<void>((resolve) => {
      llmAborted = resolve;
    });
    let llmStarted!: () => void;
    const startedPromise = new Promise<void>((resolve) => {
      llmStarted = resolve;
    });

    const fakeFetch: typeof fetch = async (input, init) => {
      if (String(input).endsWith('/v1/models')) {
        return new Response(JSON.stringify({ data: [] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      llmStarted();
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          llmAborted();
          reject(new DOMException('Aborted', 'AbortError'));
        });
      });
    };
    const base = await mount(fakeFetch);

    await fetch(`${base}${API.assist}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url: 'http://llm.local:11434', enabled: true }),
    });

    const clientAc = new AbortController();
    const reqPromise = fetch(`${base}${API.assistChat}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: '긴 요청' }] }),
      signal: clientAc.signal,
    }).catch(() => undefined);

    await startedPromise;
    clientAc.abort();
    await abortedPromise;
    await reqPromise;
  });
});
