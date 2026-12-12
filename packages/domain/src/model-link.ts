// WF-002: 필요한 모델과 내 파일의 연결(정본은 엔진별 '원본 이름 → 내 파일' 표). 판정과 그래프 치환을 한곳에 둔다.
import type { ApiGraph, ApiNode } from './graph.ts';

/** 원본 모델 이름 → 사용자가 고른 내 파일 이름(같은 종류 폴더 기준). 엔진마다 하나. */
export type ModelLinks = Readonly<Record<string, string>>;

/** 자기 키만 본다: 'constructor' 같은 이름이 프로토타입 값으로 새지 않게. */
const linkOf = (links: ModelLinks, name: string) => (Object.hasOwn(links, name) ? links[name] : undefined);

/** 경로의 마지막 조각(파일명). ComfyUI는 하위 폴더 파일을 'moss/x.safetensors'처럼 '/' 또는 '\\'로 부른다. */
const baseOf = (path: string) => path.slice(Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')) + 1);

/**
 * 한 종류 폴더의 파일 목록 색인: 정확한 이름 O(1), 하위 폴더 같은 이름('moss/<이름>') O(1). 폴더당 한 번 O(파일 수)로 만든다.
 * 같은 이름이 여러 하위 폴더에 있으면 정렬 첫째(대개 같은 파일의 사본이고, 결과가 늘 같게).
 */
export interface ModelFiles {
  has(name: string): boolean;
  nested(name: string): string | undefined;
}
export function indexModelFiles(names: Iterable<string>): ModelFiles {
  const all = new Set(names);
  const byBase = new Map<string, string>();
  for (const f of all) {
    const b = baseOf(f);
    if (b === f) continue;
    const prev = byBase.get(b);
    if (prev === undefined || f < prev) byBase.set(b, f);
  }
  return { has: (n) => all.has(n), nested: (n) => byBase.get(n) };
}

/**
 * 모델 하나의 준비 상태.
 * present = 원본 이름 그대로 있음 · found = 하위 폴더에 같은 이름으로 있음(자동, 실행 때 그 경로로 바꾼다) · linked = 연결한 내 파일이 있음 · broken = 연결했지만 그 파일이 사라짐 · missing = 없음.
 */
export type ModelReadiness =
  | { readonly state: 'present' }
  | { readonly state: 'found'; readonly file: string }
  | { readonly state: 'linked'; readonly file: string }
  | { readonly state: 'broken'; readonly file: string }
  | { readonly state: 'missing' };

/** 우선순위: 원본 이름 그대로 > 사용자가 고른 연결 > 하위 폴더 같은 이름 > 끊긴 연결 > 없음. 사람이 고른 것이 자동 찾기보다 앞선다. O(1). */
export function readinessOf(name: string, files: ModelFiles, links: ModelLinks): ModelReadiness {
  if (files.has(name)) return { state: 'present' };
  const file = linkOf(links, name);
  if (file !== undefined && files.has(file)) return { state: 'linked', file };
  const nested = files.nested(name);
  if (nested !== undefined) return { state: 'found', file: nested };
  return file === undefined ? { state: 'missing' } : { state: 'broken', file };
}

export const isUsable = (r: ModelReadiness) => r.state === 'present' || r.state === 'found' || r.state === 'linked';

/** 입력 하나의 실제 파일. 바꿀 것이 없으면 undefined. */
function relinkValue(value: string, links: ModelLinks, options: readonly string[] | undefined): string | undefined {
  return (
    linkOf(links, value) ?? (options && !options.includes(value) ? indexModelFiles(options).nested(value) : undefined)
  );
}

/** 노드 하나의 바뀐 입력 사본. 바뀐 것이 없으면 undefined. */
function relinkInputs(
  id: string,
  node: ApiNode,
  links: ModelLinks,
  choices: Readonly<Record<string, readonly string[]>>,
): Record<string, unknown> | undefined {
  let inputs: Record<string, unknown> | undefined;
  for (const [key, value] of Object.entries(node.inputs)) {
    if (typeof value !== 'string') continue;
    const file = relinkValue(value, links, choices[`${id}.${key}`]);
    if (file === undefined) continue;
    inputs ??= { ...node.inputs };
    inputs[key] = file;
  }
  return inputs;
}

/**
 * 실행 직전 그래프의 모델 이름을 실제로 읽을 파일로 바꾼다(판정 readinessOf와 같은 규칙). 원본 워크플로는 건드리지 않는다.
 * 입력 하나마다: 연결이 있으면 그 파일, 아니면 선택지(choices, 키 '<노드>.<입력>')에 없는 이름이고 하위 폴더에 같은 이름이 있으면 그 경로.
 * 로더 노드 종류를 몰라도 된다: 모델 이름은 값 자체와 엔진의 선택지로 식별된다. 바꿀 것이 없으면 같은 객체를 돌려준다.
 * 시간 O(노드 · 입력 · 바꿀 후보의 선택지), 공간 O(바뀐 노드).
 */
export function relinkGraph(
  graph: ApiGraph,
  links: ModelLinks,
  choices: Readonly<Record<string, readonly string[]>> = {},
): ApiGraph {
  let out: Record<string, ApiNode> | undefined;
  for (const [id, node] of Object.entries(graph)) {
    const inputs = relinkInputs(id, node, links, choices);
    if (!inputs) continue;
    out ??= { ...graph };
    out[id] = { ...node, inputs };
  }
  return out ?? graph;
}
