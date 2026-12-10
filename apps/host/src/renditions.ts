import type { AssetFileSize } from '@bitten/contracts';
import sharp from 'sharp';

/** GAL-001: 격자용 썸네일. 짧은 변 기준 이 크기(레티나 2x 타일 ≈ 200pt). */
export const THUMB_EDGE = 400;
const THUMB_QUALITY = 78;

/** 원본 한 장에서 응답 한 벌을 만드는 규칙(Strategy). 크기가 늘면 표(createRenditions)에 한 줄 더한다. */
export interface Rendition {
  /** 원본 ETag에서 이 표현의 ETag를 만든다. 표현마다 달라야 브라우저가 서로의 캐시를 재사용하지 않는다. */
  etag(original: string): string;
  /** read는 원본을 처음 부를 때만 읽는다(캐시 적중이면 디스크를 건드리지 않는다). */
  render(read: () => Promise<Uint8Array>, etag: string): Promise<{ bytes: Uint8Array; type: string }>;
}

const PNG = 'image/png';

const original: Rendition = {
  etag: (tag) => tag,
  render: async (read) => ({ bytes: await read(), type: PNG }),
};

/** 줄인 WebP. 줄이지 못하는 파일(브라우저는 읽지만 libvips가 거부)은 원본으로 대신한다: 칸이 비는 것보다 느린 게 낫다. */
function resized(cache: ThumbCache, edge: number): Rendition {
  return {
    etag: (tag) => `${tag.slice(0, -1)}-t${edge}"`,
    render: async (read, etag) => {
      const thumb = await cache.get(etag, async () => makeThumb(await read(), edge)).catch(() => undefined);
      return thumb ? { bytes: thumb, type: 'image/webp' } : { bytes: await read(), type: PNG };
    },
  };
}

/** 크기 이름(contracts의 AssetFileSize) → 규칙. 타입이 표의 빈칸을 막는다. */
export function createRenditions(cache: ThumbCache = createThumbCache()): Record<AssetFileSize, Rendition> {
  return { original, thumb: resized(cache, THUMB_EDGE) };
}

export interface ThumbCache {
  /** key의 결과를 기억한다. 같은 key 동시 요청은 한 번만 만든다(single-flight). 실패는 기억하지 않는다. */
  get(key: string, make: () => Promise<Uint8Array>): Promise<Uint8Array>;
}

/**
 * 바이트 예산 LRU(Map 삽입 순서 = 사용 순서, 조회·삽입 O(1), 내보내기는 내보낸 수만큼).
 * 디스크에 쓰지 않는다: 비밀 폴더 사진의 썸네일이 평문으로 남지 않고, 지울 때 따로 정리할 것도 없다.
 */
export function createThumbCache({ maxBytes = 64 * 1024 * 1024 } = {}): ThumbCache {
  const done = new Map<string, Uint8Array>();
  const pending = new Map<string, Promise<Uint8Array>>();
  let total = 0;

  const remember = (key: string, bytes: Uint8Array) => {
    done.set(key, bytes);
    total += bytes.length;
    for (const [k, v] of done) {
      if (total <= maxBytes) break;
      done.delete(k);
      total -= v.length;
    }
  };

  return {
    get(key, make) {
      const hit = done.get(key);
      if (hit) {
        done.delete(key);
        done.set(key, hit);
        return Promise.resolve(hit);
      }
      const running = pending.get(key);
      if (running) return running;
      const job = make()
        .then((bytes) => {
          remember(key, bytes);
          return bytes;
        })
        .finally(() => pending.delete(key));
      pending.set(key, job);
      return job;
    },
  };
}

export async function makeThumb(bytes: Uint8Array, edge = THUMB_EDGE): Promise<Uint8Array> {
  const out = await sharp(bytes)
    .rotate()
    .resize(edge, edge, { fit: 'outside', withoutEnlargement: true })
    .webp({ quality: THUMB_QUALITY })
    .toBuffer();
  return new Uint8Array(out);
}
