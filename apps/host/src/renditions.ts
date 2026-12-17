import type { AssetDto, AssetFileSize } from '@bitten/contracts';
import { soundArt } from '@bitten/contracts';
import sharp from 'sharp';

export const THUMB_EDGE = 400;
const THUMB_QUALITY = 78;
/** 뷰어용: 원본 해상도 그대로 WebP q90(PNG의 약 15% 바이트, 눈으로 구분 어려움). 내려받기는 원본 */
const VIEW_EDGE = 8192;
const VIEW_QUALITY = 90;

export interface Rendition {
  etag(original: string): string;
  render(read: () => Promise<Uint8Array>, etag: string): Promise<{ bytes: Uint8Array; type: string }>;
}

const PNG = 'image/png';

const original: Rendition = {
  etag: (tag) => tag,
  render: async (read) => ({ bytes: await read(), type: PNG }),
};

/** 줄인 WebP. 줄이지 못하는 파일(브라우저는 읽지만 libvips가 거부)은 원본으로 대신한다: 칸이 비는 것보다 느린 게 낫다. */
function resized(cache: ThumbCache, edge: number, quality = THUMB_QUALITY): Rendition {
  return {
    etag: (tag) => `${tag.slice(0, -1)}-t${edge}q${quality}"`,
    render: async (read, etag) => {
      const thumb = await cache.get(etag, async () => makeThumb(await read(), edge, quality)).catch(() => undefined);
      return thumb ? { bytes: thumb, type: 'image/webp' } : { bytes: await read(), type: PNG };
    },
  };
}

function soundRenditions(asset: Pick<AssetDto, 'id' | 'mime' | 'duration'>): Record<AssetFileSize, Rendition> {
  const art = new TextEncoder().encode(soundArt(asset.id, asset.duration));
  return {
    original: {
      etag: (tag) => tag,
      render: async (read) => ({ bytes: await read(), type: asset.mime ?? 'application/octet-stream' }),
    },
    view: {
      etag: (tag) => tag,
      render: async (read) => ({ bytes: await read(), type: asset.mime ?? 'application/octet-stream' }),
    },
    thumb: { etag: (tag) => `${tag.slice(0, -1)}-art2"`, render: async () => ({ bytes: art, type: 'image/svg+xml' }) },
  };
}

export function createRenditions(cache: ThumbCache = createThumbCache()): Record<AssetFileSize, Rendition> {
  return { original, view: resized(cache, VIEW_EDGE, VIEW_QUALITY), thumb: resized(cache, THUMB_EDGE) };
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

export async function makeThumb(bytes: Uint8Array, edge = THUMB_EDGE, quality = THUMB_QUALITY): Promise<Uint8Array> {
  const out = await sharp(bytes)
    .rotate()
    .resize(edge, edge, { fit: 'outside', withoutEnlargement: true })
    .webp({ quality })
    .toBuffer();
  return new Uint8Array(out);
}

/** GAL-001 7 자산 종류별 내려받기(Strategy): 소리는 원본을 제 MIME으로·썸네일은 소리 그림, 그 밖은 그림 변환. */
export const renditionsFor = (
  asset: Pick<AssetDto, 'id' | 'media' | 'mime' | 'duration'>,
  images: Record<AssetFileSize, Rendition>,
): Record<AssetFileSize, Rendition> => (asset.media === 'audio' ? soundRenditions(asset) : images);
