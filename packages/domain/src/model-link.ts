// WF-002: 필요한 모델과 내 파일의 연결(정본은 엔진별 '원본 이름 → 내 파일' 표). 판정과 그래프 치환을 한곳에 둔다.
import type { ApiGraph, ApiNode } from './workflow.ts';

/** 원본 모델 이름 → 사용자가 고른 내 파일 이름(같은 종류 폴더 기준). 엔진마다 하나. */
export type ModelLinks = Readonly<Record<string, string>>;

/** 자기 키만 본다: 'constructor' 같은 이름이 프로토타입 값으로 새지 않게. */
const linkOf = (links: ModelLinks, name: string) => (Object.hasOwn(links, name) ? links[name] : undefined);

/**
 * 모델 하나의 준비 상태.
 * present = 원본 이름 그대로 있음 · linked = 연결한 내 파일이 있음 · broken = 연결했지만 그 파일이 사라짐 · missing = 없음.
 */
export type ModelReadiness =
  | { readonly state: 'present' }
  | { readonly state: 'linked'; readonly file: string }
  | { readonly state: 'broken'; readonly file: string }
  | { readonly state: 'missing' };

/** 원본 이름이 있으면 연결보다 먼저 쓴다(연결은 원본이 없을 때의 대체). O(1). */
export function readinessOf(name: string, files: ReadonlySet<string>, links: ModelLinks): ModelReadiness {
  if (files.has(name)) return { state: 'present' };
  const file = linkOf(links, name);
  if (file === undefined) return { state: 'missing' };
  return files.has(file) ? { state: 'linked', file } : { state: 'broken', file };
}

export const isUsable = (r: ModelReadiness) => r.state === 'present' || r.state === 'linked';

/**
 * 실행 그래프의 문자열 입력 중 연결된 원본 이름을 내 파일로 바꾼다. 원본 파일은 건드리지 않는다.
 * 로더 노드 종류를 몰라도 된다: 모델 이름은 그 값 자체로 식별된다. 바꿀 것이 없으면 같은 객체를 돌려준다.
 * 시간 O(노드 · 입력), 공간 O(바뀐 노드).
 */
export function relinkGraph(graph: ApiGraph, links: ModelLinks): ApiGraph {
  if (Object.keys(links).length === 0) return graph;
  let out: Record<string, ApiNode> | undefined;
  for (const [id, node] of Object.entries(graph)) {
    let inputs: Record<string, unknown> | undefined;
    for (const [key, value] of Object.entries(node.inputs)) {
      if (typeof value !== 'string') continue;
      const file = linkOf(links, value);
      if (file === undefined) continue;
      inputs ??= { ...node.inputs };
      inputs[key] = file;
    }
    if (!inputs) continue;
    out ??= { ...graph };
    out[id] = { ...node, inputs };
  }
  return out ?? graph;
}
