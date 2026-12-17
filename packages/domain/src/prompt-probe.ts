import type { ApiGraph } from './graph.ts';
import { incomingIndex, negativeNodesFromIndex, promptLinksFromIndex } from './option-role.ts';

/**
 * GEN-001 실제 프롬프트: 긍정 프롬프트 입력이 계산된 글(잇기·스위치·LLM 다듬기)을 받으면
 * 그 선에 ComfyUI 기본 PreviewAny를 하나 더 달아, 실행 뒤 기록에서 실제 들어간 글을 읽는다.
 * 글 상자에서 바로 오거나 위젯에 직접 쓴 글은 보낸 값 그대로라 달지 않는다.
 */
export const PROBE_NODE = 'PreviewAny';
export const PROBE_PREFIX = 'bitten_prompt_';

export function withPromptProbes(graph: ApiGraph): ApiGraph {
  const index = incomingIndex(graph);
  const negatives = negativeNodesFromIndex(index, Object.keys(graph));
  const probes: Record<string, ApiGraph[string]> = {};
  const seen = new Set<string>();
  for (const { to, from } of promptLinksFromIndex(index)) {
    const sig = from.join(':');
    if (negatives.has(to) || !index.has(from[0]) || seen.has(sig)) continue;
    seen.add(sig);
    probes[`${PROBE_PREFIX}${seen.size - 1}`] = { class_type: PROBE_NODE, inputs: { source: [...from] } };
  }
  return seen.size ? { ...graph, ...probes } : graph;
}

/** 실제 들어간 글: 겹치지 않는 비어 있지 않은 글들. 보낸 요청과 같으면 없음(차이가 없으면 하나만 보인다). */
export function usedPromptOf(texts: readonly string[], requested: string): string | undefined {
  const distinct = [...new Set(texts.map((t) => t.trim()).filter(Boolean))];
  const used = distinct.join('\n\n');
  return used && used !== requested.trim() ? used : undefined;
}

/**
 * 탐침 없이 돈 옛 실행: 긍정 프롬프트 선의 출발 노드가 글을 남겼으면(워크플로에 원래 있던 PreviewAny 등) 그 글.
 * nodeTexts는 엔진 기록의 노드별 글 출력.
 */
export function runTextsOnPrompt(graph: ApiGraph, nodeTexts: Readonly<Record<string, readonly string[]>>): string[] {
  const index = incomingIndex(graph);
  const negatives = negativeNodesFromIndex(index, Object.keys(graph));
  return [...promptLinksFromIndex(index)]
    .filter(({ to }) => !negatives.has(to))
    .flatMap(({ from }) => nodeTexts[String(from[0])] ?? []);
}
