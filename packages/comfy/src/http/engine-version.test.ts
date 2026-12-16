import { describe, expect, it } from 'vitest';
import type { ObjectInfo } from '../object-info.ts';
import type { ComfyClient } from './client.ts';
import { createEngineVersion, nodesVersion } from './engine-version.ts';

const info = (files: string[], type = 'INT'): ObjectInfo => ({
  A: { input: { required: { file: [files, {}], n: [type, {}] } }, output: [], output_name: [] },
});

it('wf_002_노드 정의의 판은 파일 목록이 늘어도 그대로고 입력 종류·확장이 바뀌면 달라진다', async () => {
  const base = await nodesVersion(info(['a.png']), []);
  expect(await nodesVersion(info(['a.png', 'b.png']), [])).toBe(base);
  expect(await nodesVersion(info(['a.png'], 'FLOAT'), [])).not.toBe(base);
  expect(await nodesVersion(info(['a.png']), [['ext.js']])).not.toBe(base);
});

/** 확장 파일 하나(etag)와 /i18n을 가진 가짜 엔진. 값을 바꿔 "파일을 고쳤다"를 흉내 낸다. */
function engine() {
  const state = { etag: '"a"', i18n: { ko: { nodeDefs: { N: { display_name: '하나' } } } }, heads: 0 };
  const request = async (path: string, init?: RequestInit): Promise<Response> => {
    if (path === '/extensions') return Response.json(['/extensions/X/x.js']);
    if (path === '/i18n') return Response.json(state.i18n);
    if (path === '/extensions/X/x.js' && init?.method === 'HEAD') {
      state.heads++;
      return new Response(null, { headers: { etag: state.etag } });
    }
    return new Response('nf', { status: 404 });
  };
  const client = {
    base: 'http://fake',
    request,
    json: async <T>(path: string) => (await (await request(path)).json()) as T,
  } as unknown as ComfyClient;
  return { client, state };
}

describe('generation', () => {
  it('wf_002_generation_changes_when_extension_file_or_locale_changes', async () => {
    const { client, state } = engine();
    let now = 0;
    const gen = createEngineVersion(client, { screenMs: 1000, now: () => now }).screen;
    const first = await gen();
    // Given 아무것도 안 바뀜 Then 같은 판
    now = 5000;
    expect(await gen()).toBe(first);
    // Given 확장 JS를 고침(etag) Then 다른 판
    state.etag = '"b"';
    now = 10_000;
    const second = await gen();
    expect(second).not.toBe(first);
    // Given 번역만 고침 Then 또 다른 판
    state.i18n = { ko: { nodeDefs: { N: { display_name: '둘' } } } };
    now = 15_000;
    expect(await gen()).not.toBe(second);
  });

  it('wf_002_generation_is_throttled_so_opening_workflows_stays_cheap', async () => {
    const { client, state } = engine();
    let now = 0;
    const gen = createEngineVersion(client, { screenMs: 1000, now: () => now }).screen;
    await Promise.all([gen(), gen()]);
    now = 500;
    await gen();
    expect(state.heads).toBe(1);
  });
});
