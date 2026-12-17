// GAL-005 · GEN-001: 프롬프트 칸이 그래프 원문(가져온 결과)이거나 구분자(옛 분류 오류)인 결과를 파일 속 그래프로 고친다.
import { type ApiGraph, inputAt, isApiGraph, MODEL_FILE, readWorkflowFile, requestedPrompt } from '@bitten/domain';
import type { AssetRecord } from './store.ts';

const LETTER = /[\p{L}\p{N}]/u;
const graphText = (p: string) => {
  if (!p.startsWith('{')) return false;
  try {
    return isApiGraph(JSON.parse(p));
  } catch {
    return false;
  }
};
/** 글자·숫자가 하나도 없는 짧은 글(예: "$")이나 그래프 원문 */
const brokenPrompt = (p: string) => (p.trim().length > 0 && !LETTER.test(p)) || graphText(p);

/** 입력 칸이 빠진 이상한 그래프도 실패 대신 빈 글 */
export const safePrompt = (g: ApiGraph) => {
  try {
    return requestedPrompt(g);
  } catch {
    return '';
  }
};

/** 파일 바이트에 든 ComfyUI 그래프에서 요청 글. 못 읽으면 undefined. */
function promptFromFile(bytes: Uint8Array, name = ''): string | undefined {
  for (const n of [name, 'x.png', 'x.webp']) {
    const prompt = n ? readWorkflowFile(n, bytes)?.prompt : undefined;
    if (isApiGraph(prompt)) return safePrompt(prompt) || undefined;
  }
  return undefined;
}

export type PromptRepairStore = {
  list(): AssetRecord[];
  bytes(id: string): Promise<Uint8Array | null>;
  put(record: AssetRecord): Promise<void>;
};

/** 자산 하나의 깨진 프롬프트를 파일 또는 실행 기록으로 고친다. 바꿀 필요가 없으면 undefined. */
export async function repairOnePrompt(
  a: AssetRecord,
  bytesOf: (id: string) => Promise<Uint8Array | null>,
  fromRun: (a: AssetRecord) => Promise<string | undefined>,
): Promise<AssetRecord | undefined> {
  if (a.media === 'audio' || !brokenPrompt(a.prompt)) return undefined;
  const bytes = await bytesOf(a.id);
  const prompt = (bytes ? promptFromFile(bytes, a.sourceId ?? '') : undefined) ?? (await fromRun(a));
  if (!prompt || prompt === a.prompt) return undefined;
  return { ...a, prompt };
}

/** 엔진이 받은 그래프에서 요청 글: 사용자가 보낸 칸(keys)의 글이 먼저, 없으면 그래프 규칙. */
export function promptFromRun(graph: ApiGraph, keys: readonly string[]): string | undefined {
  for (const k of keys) {
    const v = inputAt(graph, k);
    if (typeof v === 'string' && v.trim() && !MODEL_FILE.test(v)) return v.trim();
  }
  return safePrompt(graph) || undefined;
}
