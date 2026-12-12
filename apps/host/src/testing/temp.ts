import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach } from 'vitest';

/**
 * 테스트 임시 폴더 수명 관리(SSoT). 열린 핸들(SQLite 등)을 먼저 닫고 지운다.
 * Windows는 열린 파일이 있는 폴더 삭제를 EPERM으로 거부하므로 닫기 → 재시도 삭제 순서를 지킨다.
 */
export function useTempDirs(prefix: string) {
  const dirs: string[] = [];
  const closers: Array<() => void> = [];
  afterEach(() => {
    for (const close of closers.splice(0).reverse()) close();
    for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  });
  return {
    make(): string {
      const dir = mkdtempSync(join(tmpdir(), `bitten-${prefix}-`));
      dirs.push(dir);
      return dir;
    },
    /** 만든 자원을 정리 대상에 올리고 그대로 돌려준다. */
    own<T extends { close(): void }>(resource: T): T {
      closers.push(() => resource.close());
      return resource;
    },
  };
}
