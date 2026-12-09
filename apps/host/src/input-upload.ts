import { createHash } from 'node:crypto';
import type { ComfyPort } from '@bitten/domain';

export type InputUploader = (bytes: Uint8Array, name: string) => Promise<string>;

/** 한 요청 범위에서 같은 바이트(sha256)는 한 번만 업로드하고 결과 이름을 재사용한다. */
export function createInputUploader(engine: Pick<ComfyPort, 'upload'>): InputUploader {
  const uploaded = new Map<string, Promise<string>>();
  return (bytes, name) => {
    const hash = createHash('sha256').update(bytes).digest('hex');
    const cached = uploaded.get(hash);
    if (cached !== undefined) return cached;
    // 실패한 업로드는 캐시에서 빼서 다음 시도가 다시 올리게 한다.
    const pending = engine.upload(bytes, name).catch((err: unknown) => {
      uploaded.delete(hash);
      throw err;
    });
    uploaded.set(hash, pending);
    return pending;
  };
}
