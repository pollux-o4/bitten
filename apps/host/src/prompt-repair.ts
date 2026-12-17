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

interface PromptRepairStore {
  list(): AssetRecord[];
  bytes(id: string): Promise<Uint8Array | null>;
  put(record: AssetRecord): Promise<void>;
}

/** 엔진이 받은 그래프에서 요청 글: 사용자가 보낸 칸(keys)의 글이 먼저, 없으면 그래프 규칙. */
export function promptFromRun(graph: ApiGraph, keys: readonly string[]): string | undefined {
  for (const k of keys) {
    const v = inputAt(graph, k);
    if (typeof v === 'string' && v.trim() && !MODEL_FILE.test(v)) return v.trim();
  }
  return safePrompt(graph) || undefined;
}

/**
 * 시작할 때 한 번: 깨진 프롬프트만 고친다. 파일 속 그래프가 먼저, 없으면(bitten 결과는 그래프를 넣지 않음)
 * fromRun(엔진 실행 기록)으로. 고칠 수 없으면 그대로. 고친 자산 목록.
 */
export async function repairPrompts(
  assets: PromptRepairStore,
  fromRun: (a: AssetRecord) => Promise<string | undefined> = async () => undefined,
): Promise<AssetRecord[]> {
  const fixed: AssetRecord[] = [];
  for (const a of assets.list()) {
    if (a.media === 'audio' || !brokenPrompt(a.prompt)) continue;
    const bytes = await assets.bytes(a.id);
    const prompt = (bytes ? promptFromFile(bytes, a.sourceId ?? '') : undefined) ?? (await fromRun(a));
    if (!prompt || prompt === a.prompt) continue;
    const next = { ...a, prompt };
    await assets.put(next);
    fixed.push(next);
  }
  return fixed;
}
