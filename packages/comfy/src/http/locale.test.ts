import { describe, expect, it } from 'vitest';
import type { ComfyClient } from './client.ts';
import { createNodeLocale, toNodeLocale } from './locale.ts';

function fakeClient(routes: Record<string, Response | (() => Response | Promise<Response>)>): ComfyClient {
  const request = async (path: string): Promise<Response> => {
    const entry = routes[path];
    if (!entry) return new Response('not found', { status: 404 });
    return typeof entry === 'function' ? await entry() : entry;
  };
  return {
    base: 'http://fake',
    request,
    json: async <T>(path: string): Promise<T> => {
      const res = await request(path);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as T;
    },
    ok: async (path: string) => {
      const res = await request(path);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res;
    },
    post: async <T>(path: string): Promise<T> => {
      const res = await request(path);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as T;
    },
  };
}

describe('locale', () => {
  it('wf_002_locale_toNodeLocale converts fields and drops empty or non-string values', () => {
    const result = toNodeLocale({
      KSampler: {
        display_name: 'K 샘플러',
        description: '',
        inputs: {
          seed: { name: '시드', tooltip: '난수 시드' },
          empty: { name: '', tooltip: 123 },
        },
        outputs: {
          '0': { name: '잠재' },
          '1': { name: '' },
        },
      },
      EmptyNode: {
        display_name: '',
        description: null,
      },
    });
    expect(result).toEqual({
      KSampler: {
        name: 'K 샘플러',
        inputs: {
          seed: { name: '시드', hint: '난수 시드' },
        },
        outputs: {
          '0': '잠재',
        },
      },
    });
    expect(result.EmptyNode).toBeUndefined();
  });

  it('wf_002_locale_createNodeLocale merges /i18n over frontend chunks and caches', async () => {
    let htmlCalls = 0;
    const client = fakeClient({
      '/': () => {
        htmlCalls += 1;
        return new Response('<script type="module" src="/assets/index-ABC.js"></script>', { status: 200 });
      },
      // 앱 문구 i18n 청크가 먼저 나와도 노드 번역 목록이 든 청크를 찾는다.
      '/assets/index-ABC.js': new Response('import("./i18n-APP.js");import("./i18n-XYZ.js");', { status: 200 }),
      '/assets/i18n-APP.js': new Response('export const t = 1;', { status: 200 }),
      '/assets/i18n-XYZ.js': new Response(
        '{"./ko/main.json":()=>import("./main-KO1.js"),"./ko/nodeDefs.json":()=>import("./nodeDefs-KO1.js")}',
        { status: 200 },
      ),
      '/assets/nodeDefs-KO1.js': new Response(
        'var a={display_name:"원본 KSampler"},b={display_name:"VAE 디코드"};var d={KSampler:a,VAEDecode:b};export{d as default};',
        { status: 200 },
      ),
      '/assets/main-KO1.js': new Response('var m={dataTypes:{LATENT:"잠재 데이터"}};export{m as default};', {
        status: 200,
      }),
      '/i18n': new Response(
        JSON.stringify({
          ko: {
            nodeDefs: {
              KSampler: { display_name: '커스텀 KSampler' },
              CustomNode: { display_name: '커스텀 노드' },
            },
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    });

    const load = createNodeLocale(client);
    const first = await load('ko');
    expect(first).toEqual({
      nodes: {
        KSampler: { name: '커스텀 KSampler' },
        VAEDecode: { name: 'VAE 디코드' },
        CustomNode: { name: '커스텀 노드' },
      },
      types: { LATENT: '잠재 데이터' },
    });

    const second = await load('ko');
    expect(second).toBe(first);
    expect(htmlCalls).toBe(1);
  });

  it('wf_002_locale_createNodeLocale returns empty object on failure without throwing', async () => {
    const client = fakeClient({});
    const load = createNodeLocale(client);
    await expect(load('ko')).resolves.toEqual({ nodes: {}, types: {} });
  });

  it('wf_002_locale_createNodeLocale reloads when the engine screen generation changes', async () => {
    let name = '하나';
    let gen = 'g1';
    const client = fakeClient({ '/i18n': () => Response.json({ ko: { nodeDefs: { N: { display_name: name } } } }) });
    const load = createNodeLocale(client, async () => gen);
    expect((await load('ko')).nodes.N?.name).toBe('하나');
    // Given 번역 파일을 고쳤지만 판이 같음 Then 기억한 것을 쓴다
    name = '둘';
    expect((await load('ko')).nodes.N?.name).toBe('하나');
    // Given 판이 바뀜(엔진 재시작·확장 수정) Then 다시 읽는다
    gen = 'g2';
    expect((await load('ko')).nodes.N?.name).toBe('둘');
  });
});
