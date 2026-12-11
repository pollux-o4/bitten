import { isSafeRelativePath } from '@bitten/domain';

/** 워크플로 id `<engine>:<workflows/ 기준 경로>`를 나눈다. 모양이 어긋나거나 폴더를 벗어나는 경로면 null. */
export function splitWorkflowId(id: string): { engineId: string; path: string } | null {
  const sep = id.indexOf(':');
  if (sep <= 0 || id.length > 512) return null;
  const path = id.slice(sep + 1);
  return isSafeRelativePath(path) ? { engineId: id.slice(0, sep), path } : null;
}
