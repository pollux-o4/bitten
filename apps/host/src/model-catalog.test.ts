import type { ModelFileDto } from '@bitten/contracts';
import { parseModelFileQuery as parseFileQuery } from '@bitten/contracts';
import { describe, expect, it } from 'vitest';
import { createCatalogCache, kindsOf, pageOf, summarize, toCatalog } from './model-catalog.ts';
import type { StorageScan } from './storage.ts';

const file = (kind: string, name: string, bytes?: number): ModelFileDto => ({
  kind,
  name,
  ...(bytes === undefined ? {} : { bytes }),
  engines: ['e'],
});
const scan = (models: ModelFileDto[]): StorageScan => ({
  disks: [],
  roots: [],
  models,
  unreadable: [],
  truncated: false,
});
const catalog = toCatalog(
  scan([
    file('vae', 'v.safetensors', 5),
    file('loras', 'b.safetensors', 30),
    file('loras', 'a.safetensors'),
    file('loras', 'flux/c.safetensors', 10),
  ]),
);

describe('HOST-003 모델 카탈로그', () => {
  it('host_003_summary: 목록 없이 수·합·모르는 크기만', () => {
    expect(summarize(catalog)).toMatchObject({ files: 4, bytes: 45, unknown: 1 });
    expect(summarize(catalog)).not.toHaveProperty('models');
  });

  it('host_003_kinds: 종류별 합, 큰 순', () => {
    expect(kindsOf(catalog)).toEqual([
      { kind: 'loras', files: 3, bytes: 40, unknown: 1 },
      { kind: 'vae', files: 1, bytes: 5, unknown: 0 },
    ]);
  });

  it('host_003_page: 종류·검색어로 거르고 크기 큰 순으로 쪽을 나눈다(모르는 크기는 뒤)', () => {
    const all = pageOf(catalog, { kind: 'loras', sort: 'size', offset: 0, limit: 2 });
    expect(all.items.map((m) => m.name)).toEqual(['b.safetensors', 'flux/c.safetensors']);
    expect(all.total).toBe(3);
    expect(pageOf(catalog, { kind: 'loras', sort: 'size', offset: 2, limit: 2 }).items.map((m) => m.name)).toEqual([
      'a.safetensors',
    ]);
    expect(pageOf(catalog, { q: 'FLUX', sort: 'size', offset: 0, limit: 50 }).items.map((m) => m.name)).toEqual([
      'flux/c.safetensors',
    ]);
    expect(pageOf(catalog, { q: 'vae', sort: 'size', offset: 0, limit: 50 }).total).toBe(1); // 종류 이름으로도 찾는다
  });

  it('host_003_dirs: 하위 폴더별 합은 폴더 필터 전 결과로 세고, dir로 거르고, name은 파일 이름 자연 순', () => {
    const c = toCatalog(
      scan([
        file('loras', 'flux/b10.safetensors', 1),
        file('loras', 'flux/sub/b2.safetensors', 9),
        file('loras', 'top.safetensors', 5),
        file('vae', 'flux/x.safetensors', 7),
      ]),
    );
    const all = pageOf(c, { kind: 'loras', sort: 'size', offset: 0, limit: 50 });
    expect(all.dirs).toEqual([
      { dir: 'flux', files: 2, bytes: 10 },
      { dir: '.', files: 1, bytes: 5 },
    ]);
    const flux = pageOf(c, { kind: 'loras', dir: 'flux', sort: 'name', offset: 0, limit: 50 });
    expect(flux.items.map((m) => m.name)).toEqual(['flux/sub/b2.safetensors', 'flux/b10.safetensors']);
    expect(flux.total).toBe(2);
    expect(flux.dirs).toEqual(all.dirs);
    expect(pageOf(c, { kind: 'loras', dir: '.', sort: 'size', offset: 0, limit: 50 }).total).toBe(1);
  });

  it('host_003_query: 잘못된 쿼리는 기본값, limit은 1~200', () => {
    expect(parseFileQuery(new URLSearchParams('limit=0&offset=x'))).toEqual({ sort: 'size', offset: 0, limit: 1 });
    expect(parseFileQuery(new URLSearchParams('limit=5000&kind=%20loras%20&q=a'))).toEqual({
      kind: 'loras',
      q: 'a',
      sort: 'size',
      offset: 0,
      limit: 200,
    });
    expect(parseFileQuery(new URLSearchParams(''))).toEqual({ sort: 'size', offset: 0, limit: 50 });
    expect(parseFileQuery(new URLSearchParams('sort=name&dir=flux'))).toMatchObject({ sort: 'name', dir: 'flux' });
    expect(parseFileQuery(new URLSearchParams('sort=bogus')).sort).toBe('size');
  });

  it('host_003_cache: TTL 동안 한 번 읽고, 동시 요청은 같은 읽기, 엔진이 바뀌거나 실패하면 다시 읽는다', async () => {
    let reads = 0;
    let t = 0;
    let key = 'a';
    let fail = false;
    const get = createCatalogCache(
      async () => {
        reads++;
        if (fail) throw new Error('down');
        return scan([]);
      },
      () => key,
      () => t,
      1000,
    );
    await Promise.all([get(), get()]);
    expect(reads).toBe(1);
    t = 999;
    await get();
    expect(reads).toBe(1);
    key = 'b';
    await get();
    expect(reads).toBe(2);
    t = 5000;
    fail = true;
    await expect(get()).rejects.toThrow('down');
    fail = false;
    await get();
    expect(reads).toBe(4);
  });
});
