import { type ApiGraph, isLink } from './graph.ts';
import { negativeNodes, PROMPT_INPUTS } from './option-role.ts';

/**
 * GEN-001 실제 프롬프트: 긍정 프롬프트 입력이 계산된 글(잇기·스위치·LLM 다듬기)을 받으면
 * 그 선에 ComfyUI 기본 PreviewAny를 하나 더 달아, 실행 뒤 기록에서 실제 들어간 글을 읽는다.
 * 글 상자에서 바로 오거나 위젯에 직접 쓴 글은 보낸 값 그대로라 달지 않는다.
 */
export const PROBE_NODE = 'PreviewAny';
export const PROBE_PREFIX = 'bitten_prompt_';

const isSource = (g: ApiGraph, id: string) => !Object.values(g[id]?.inputs ?? {}).some(isLink);

export function withPromptProbes(graph: ApiGraph): ApiGraph {
  const negatives = negativeNodes(graph);
  const seen = new Set<string>();
  const probes: Record<string, ApiGraph[string]> = {};
  for (const [id, n] of Object.entries(graph)) {
    if (negatives.has(id)) continue;
    for (const [input, v] of Object.entries(n.inputs)) {
      if (!isLink(v) || !PROMPT_INPUTS.includes(input) || isSource(graph, String(v[0]))) continue;
      const sig = `${v[0]}:${v[1]}`;
      if (seen.has(sig)) continue;
      seen.add(sig);
      probes[`${PROBE_PREFIX}${seen.size - 1}`] = { class_type: PROBE_NODE, inputs: { source: [v[0], v[1]] } };
    }
  }
  return Object.keys(probes).length ? { ...graph, ...probes } : graph;
}

/** 실제 들어간 글: 겹치지 않는 비어 있지 않은 글들. 보낸 요청과 같으면 없음(차이가 없으면 하나만 보인다). */
export function usedPromptOf(texts: readonly string[], requested: string): string | undefined {
  const distinct = [...new Set(texts.map((t) => t.trim()).filter(Boolean))];
  const used = distinct.join('\n\n');
  return used && used !== requested.trim() ? used : undefined;
}
