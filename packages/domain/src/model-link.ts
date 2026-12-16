import type { ApiGraph, ApiNode } from './graph.ts';

export type ModelLinks = Readonly<Record<string, string>>;

// Object.hasOwn으로 프로토타입 키('constructor' 등) 오염 방지
const linkOf = (links: ModelLinks, name: string) => (Object.hasOwn(links, name) ? links[name] : undefined);

const baseOf = (path: string) => path.slice(Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')) + 1);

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

export type ModelReadiness =
  | { readonly state: 'present' }
  | { readonly state: 'found'; readonly file: string }
  | { readonly state: 'linked'; readonly file: string }
  | { readonly state: 'broken'; readonly file: string }
  | { readonly state: 'missing' };

// 우선순위: 원본 > 사용자 연결 > 하위 폴더 자동 탐색 > 끊긴 연결 > 없음
export function readinessOf(name: string, files: ModelFiles, links: ModelLinks): ModelReadiness {
  if (files.has(name)) return { state: 'present' };
  const file = linkOf(links, name);
  if (file !== undefined && files.has(file)) return { state: 'linked', file };
  const nested = files.nested(name);
  if (nested !== undefined) return { state: 'found', file: nested };
  return file === undefined ? { state: 'missing' } : { state: 'broken', file };
}

export const isUsable = (r: ModelReadiness) => r.state === 'present' || r.state === 'found' || r.state === 'linked';

function relinkValue(value: string, links: ModelLinks, options: readonly string[] | undefined): string | undefined {
  return (
    linkOf(links, value) ?? (options && !options.includes(value) ? indexModelFiles(options).nested(value) : undefined)
  );
}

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
