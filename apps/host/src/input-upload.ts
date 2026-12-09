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
    const pending = engine.upload(bytes, name);
    uploaded.set(hash, pending);
    return pending;
  };
}
