import { createHash } from 'node:crypto';
import type { ComfyPort } from '@bitten/domain';
import type { Store } from './store.ts';

export type InputUploader = (bytes: Uint8Array, name: string) => Promise<string>;

/**
 * 같은 바이트(sha256)는 한 번만 업로드하고 결과 이름을 재사용한다.
 * store가 주어지면 엔진별 SQLite 기록을 확인하고 inputExists로 실제 존재 여부를 검증한다.
 */
export function createInputUploader(
  engine: Pick<ComfyPort, 'upload'> & Partial<Pick<ComfyPort, 'id' | 'inputExists'>>,
  store?: Pick<Store, 'inputUploads'>,
): InputUploader {
  const uploaded = new Map<string, Promise<string>>();
  return (bytes, name) => {
    const hash = createHash('sha256').update(bytes).digest('hex');
    const cached = uploaded.get(hash);
    if (cached !== undefined) return cached;
    const pending = resolveUpload(engine, store, hash, bytes, name).catch((err: unknown) => {
      uploaded.delete(hash);
      throw err;
    });
    uploaded.set(hash, pending);
    return pending;
  };
}

async function resolveUpload(
  engine: Pick<ComfyPort, 'upload'> & Partial<Pick<ComfyPort, 'id' | 'inputExists'>>,
  store: Pick<Store, 'inputUploads'> | undefined,
  hash: string,
  bytes: Uint8Array,
  name: string,
): Promise<string> {
  const key = engine.id ? `${engine.id}:${hash}` : undefined;
  if (key && store && engine.inputExists) {
    const prev = store.inputUploads.get(key);
    if (prev && (await engine.inputExists(prev.name))) {
      return prev.name;
    }
  }
  const uploadedName = await engine.upload(bytes, name);
  if (key && store) {
    store.inputUploads.save({ id: key, createdAt: Date.now(), name: uploadedName });
  }
  return uploadedName;
}
