import type { AddressInfo } from 'node:net';
import { createFakeComfy } from '@bitten/comfy';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { createApp } from './app.ts';
import { createAssetService } from './assets.ts';
import { createMemoryBlobStore } from './blob-store.ts';
import { createEngineRegistry } from './engine-registry.ts';
import { createRenditions, createThumbCache, makeThumb, THUMB_EDGE } from './renditions.ts';
import { createMemoryStore } from './store.ts';

const png = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: { r: 200, g: 80, b: 40 } } })
    .png()
    .toBuffer()
    .then((b) => new Uint8Array(b));

const asset = (id: string) => ({
  id,
  jobId: `j-${id}`,
  prompt: 'p',
  model: 'm',
  width: 1024,
  height: 1024,
  seed: 1,
  createdAt: 1,
  favorite: false,
  location: 'library' as const,
});

describe('GAL-001 격자 썸네일', () => {
  it('gal_001_thumb_shrinks_short_edge_to_webp', async () => {
    const meta = await sharp(await makeThumb(await png(1344, 768))).metadata();
    expect(meta.format).toBe('webp');
    expect(Math.min(meta.width ?? 0, meta.height ?? 0)).toBe(THUMB_EDGE);
    expect(meta.width).toBe(700); // 비율 유지(1344:768)
  });

  it('gal_001_thumb_never_enlarges_small_images', async () => {
    const meta = await sharp(await makeThumb(await png(200, 120))).metadata();
    expect([meta.width, meta.height]).toEqual([200, 120]);
  });

  it('gal_001_thumb_cache_builds_once_per_key', async () => {
    const cache = createThumbCache();
    const src = await png(800, 800);
    let reads = 0;
    const original = async () => {
      reads++;
      return src;
    };
    const [a, b] = await Promise.all([cache.get('k', original), cache.get('k', original)]);
    await cache.get('k', original);
    expect(reads).toBe(1);
    expect(a).toBe(b);
  });

  it('gal_001_thumb_cache_evicts_oldest_over_budget', async () => {
    const cache = createThumbCache({ maxBytes: 1 }); // 한 장도 못 담는 예산 = 매번 새로 만든다
    const src = await png(600, 600);
    let reads = 0;
    const original = async () => {
      reads++;
      return src;
    };
    await cache.get('a', original);
    await cache.get('a', original);
    expect(reads).toBe(2);
  });

  it('gal_001_thumb_route_serves_webp_with_own_etag', async () => {
    const store = createMemoryStore();
    await store.assets.put(asset('a1'), await png(1024, 1024));
    await store.assets.put(asset('bad'), Uint8Array.from([1, 2, 3]));
    const app = createApp({ engines: createEngineRegistry([createFakeComfy('amd')]), store }).listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => app.once('listening', resolve));
    const url = (p: string) => `http://127.0.0.1:${(app.address() as AddressInfo).port}${p}`;
    try {
      const thumb = await fetch(url('/api/assets/a1/file?size=thumb'));
      expect(thumb.status).toBe(200);
      expect(thumb.headers.get('content-type')).toBe('image/webp');
      const meta = await sharp(new Uint8Array(await thumb.arrayBuffer())).metadata();
      expect(meta.width).toBe(THUMB_EDGE);

      // 원본과 다른 ETag(같으면 브라우저가 썸네일을 원본 자리에 재사용한다), 같은 ETag면 304.
      const tag = thumb.headers.get('etag') ?? '';
      const orig = await fetch(url('/api/assets/a1/file'));
      expect(orig.headers.get('content-type')).toBe('image/png');
      expect(tag).toMatch(/^"[a-f0-9]{64}-t\d+q\d+"$/);
      expect(tag).not.toBe(orig.headers.get('etag'));
      expect((await fetch(url('/api/assets/a1/file?size=thumb'), { headers: { 'if-none-match': tag } })).status).toBe(
        304,
      );

      // 뷰어 판: 원본 해상도 그대로 WebP(바이트는 PNG보다 작게), 썸네일·원본과 다른 ETag.
      const view = await fetch(url('/api/assets/a1/file?size=view'));
      expect(view.headers.get('content-type')).toBe('image/webp');
      expect((await sharp(new Uint8Array(await view.arrayBuffer())).metadata()).width).toBe(1024);
      expect(view.headers.get('etag')).not.toBe(tag);

      // libvips가 못 읽는 파일은 원본으로 대신한다(격자가 비지 않게).
      const broken = await fetch(url('/api/assets/bad/file?size=thumb'));
      expect(broken.status).toBe(200);
      expect(broken.headers.get('content-type')).toBe('image/png');
      expect([...new Uint8Array(await broken.arrayBuffer())]).toEqual([1, 2, 3]);

      expect((await fetch(url('/api/assets/a1/file?size=huge'))).status).toBe(400);
      expect((await fetch(url('/api/assets/nope/file?size=thumb'))).status).toBe(404);
    } finally {
      app.close();
      store.close();
    }
  });

  it('gal_001_thumb_cache_hit_does_not_read_original', async () => {
    const { thumb } = createRenditions();
    const src = await png(800, 800);
    let reads = 0;
    const read = async () => {
      reads++;
      return src;
    };
    const first = await thumb.render(read, thumb.etag('"abc"'));
    const again = await thumb.render(read, thumb.etag('"abc"'));
    expect(reads).toBe(1);
    expect(again.bytes).toBe(first.bytes);
  });

  it('gal_001_open_persists_legacy_hash_and_reads_lazily', async () => {
    const store = createMemoryStore();
    // 옛 자산: 행에 sha256 없이 저장(바이트는 저장소에만). 저장소 읽기 횟수를 센다.
    await store.assets.put(asset('old'));
    await store.assets.put({ ...asset('new'), sha256: 'f'.repeat(64) });
    const blobs = createMemoryBlobStore();
    await blobs.put('old', await png(64, 64));
    await blobs.put('new', await png(64, 64));
    let reads = 0;
    const library = {
      ...blobs,
      get: (id: string) => {
        reads++;
        return blobs.get(id);
      },
    };
    const svc = createAssetService({ store, stores: { library } });

    const a = await svc.open('old');
    const b = await svc.open('old');
    expect(a.etag).toBe(b.etag);
    expect(reads).toBe(1); // 첫 open이 계산한 해시를 DB에 남겨, 두 번째는 읽지 않는다
    expect(store.assets.get('old')?.sha256).toMatch(/^[a-f0-9]{64}$/);

    const fresh = await svc.open('new');
    expect(fresh.etag).toBe(`"${'f'.repeat(64)}"`);
    expect(reads).toBe(1); // 기록된 sha면 ETag만으로 끝(304 경로는 디스크를 읽지 않는다)
    await fresh.read();
    expect(reads).toBe(2);
    store.close();
  });
});
