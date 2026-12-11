// WF-002 · CUS-001: ComfyUI API 그래프의 옵션 추출과 값 적용. 그래프는 원본 그대로 두고 복사본에 값을 쓴다.

import { type ApiGraph, type ApiNode, isLink, splitKey } from './graph.ts';
import { negativeNodes, type OptionRole, roleOf } from './option-role.ts';

export type OptionKind = 'text' | 'number' | 'boolean' | 'image';
export interface WorkflowOption {
  readonly key: string;
  readonly node: string;
  readonly input: string;
  readonly kind: OptionKind;
  readonly value: unknown;
  readonly role: OptionRole;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** API 그래프인지 확인한다. 아니면 이유를 돌려준다. */
export function checkGraph(raw: unknown): { graph: ApiGraph } | { error: string } {
  if (!isRecord(raw)) return { error: 'API 그래프(JSON 객체)가 아니다' };
  const entries = Object.entries(raw);
  if (!entries.length) return { error: '노드가 없다' };
  for (const [id, n] of entries)
    if (!isRecord(n) || typeof n.class_type !== 'string' || !isRecord(n.inputs))
      return { error: `노드 ${id}: class_type·inputs가 필요하다(ComfyUI "API 형식으로 저장")` };
  return { graph: raw as ApiGraph };
}

function kindOf(node: ApiNode, input: string, value: unknown): OptionKind | undefined {
  if (node.class_type === 'LoadImage' && input === 'image') return 'image';
  if (typeof value === 'string') return 'text';
  if (typeof value === 'number') return 'number';
  if (typeof value === 'boolean') return 'boolean';
  return undefined;
}

const byId = (a: string, b: string) => Number(a) - Number(b) || a.localeCompare(b);

/**
 * 링크가 아닌 입력값마다 옵션 하나(키 `<노드>.<입력>`). 노드 id 순.
 * combos: 목록에서 고르는 칸, except: 여기서 고칠 수 없는 칸(ComfyUI 전용).
 */
export function optionsOf(
  graph: ApiGraph,
  {
    combos = {},
    except = [],
  }: { combos?: Readonly<Record<string, unknown>> | undefined; except?: readonly string[] } = {},
): WorkflowOption[] {
  const out: WorkflowOption[] = [];
  const negatives = negativeNodes(graph);
  const skip = new Set(except);
  for (const node of Object.keys(graph).sort(byId)) {
    const n = graph[node] as ApiNode;
    for (const [input, value] of Object.entries(n.inputs)) {
      const key = `${node}.${input}`;
      if (isLink(value) || skip.has(key)) continue;
      const kind = kindOf(n, input, value);
      if (!kind) continue;
      const role = roleOf({
        kind,
        type: n.class_type,
        input,
        value,
        combo: key in combos,
        negative: negatives.has(node),
      });
      out.push({ key, node, input, kind, value, role });
    }
  }
  return out;
}

export interface SpecialInput {
  readonly key: string;
  readonly node: string;
  readonly input: string;
  readonly type: string;
}

/** ComfyUI 전용 편집 칸: 화면이 알려 준 칸(marked) + 글·숫자·참거짓이 아닌 값(좌표 목록 등). */
export function specialsOf(graph: ApiGraph, marked: readonly string[]): SpecialInput[] {
  const known = new Set(marked);
  return Object.entries(graph).flatMap(([node, n]) =>
    Object.entries(n.inputs).flatMap(([input, value]) => {
      const key = `${node}.${input}`;
      if (isLink(value)) return [];
      return known.has(key) || (typeof value === 'object' && value !== null)
        ? [{ key, node, input, type: n.class_type }]
        : [];
    }),
  );
}

/** 값을 덮어쓴 새 그래프. 없는 키는 이름을 담아 던진다. */
export function applyValues(graph: ApiGraph, values: Readonly<Record<string, unknown>>): ApiGraph {
  const next: Record<string, ApiNode> = {};
  for (const [id, n] of Object.entries(graph)) next[id] = { class_type: n.class_type, inputs: { ...n.inputs } };
  for (const [key, value] of Object.entries(values)) {
    const [id, input] = splitKey(key);
    const node = next[id];
    if (!node || !(input in node.inputs) || isLink(node.inputs[input])) throw new Error(`unknown option: ${key}`);
    (node.inputs as Record<string, unknown>)[input] = value;
  }
  return next;
}
