import { describe, expect, it } from 'vitest';
import type { ComfyClient } from './client.ts';
import { createNodeLocale, localeChunk, parseNodeDefs, toNodeLocale } from './locale.ts';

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
  it('wf_002_locale_parseNodeDefs evaluates ES module chunk default export', () => {
    const src =
      'var a={display_name:`KSampler`,description:`Sample`},b={display_name:`VAE 디코드`};var q_={KSampler:a,VAEDecode:b};export{a as K,q_ as default,b as V};';
    const parsed = parseNodeDefs(src);
    expect((parsed.VAEDecode as { display_name?: string }).display_name).toBe('VAE 디코드');
    expect(parseNodeDefs('not valid js {{{')).toEqual({});
    expect(parseNodeDefs('var x = 1;')).toEqual({});
  });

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

  it('wf_002_locale_localeChunk finds nodeDefs chunk filename for language', () => {
    const i18nJs = `
      const map = {
        "./en/nodeDefs.json": () => __vitePreload(() => import("./nodeDefs-EN123.js"), true),
        './ko/nodeDefs.json': () => __vitePreload(() => import(\`./nodeDefs-KO456.js\`), true)
      };
    `;
    expect(localeChunk(i18nJs, 'ko')).toBe('nodeDefs-KO456.js');
    expect(localeChunk(i18nJs, 'en')).toBe('nodeDefs-EN123.js');
    expect(localeChunk(i18nJs, 'ja')).toBeUndefined();
  });

  it('wf_002_locale_createNodeLocale merges /i18n over frontend chunk and caches', async () => {
    let htmlCalls = 0;
    const client = fakeClient({
      '/': () => {
        htmlCalls += 1;
        return new Response('<script type="module" src="/assets/index-ABC.js"></script>', { status: 200 });
      },
      '/assets/index-ABC.js': new Response('import("./i18n-XYZ.js");', { status: 200 }),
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
});
