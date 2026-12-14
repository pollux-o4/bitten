// WF-002 · CUS-001: ComfyUI API 그래프의 옵션 추출과 값 적용. 그래프는 원본 그대로 두고 복사본에 값을 쓴다.

import { type ApiGraph, type ApiNode, isLink, optionPath } from './graph.ts';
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
 * 객체·배열 값 안의 칸(키 `<노드>.<입력>#/<경로>`, 경로는 JSON Pointer). 박스 편집처럼 ComfyUI 화면이 객체로 들고 있는 값도
 * 글·숫자·참거짓 하나하나가 칸이 된다. 깊이 우선 한 번 — O(값 크기).
 */
const encodeSegment = (s: string) => s.replace(/~/g, '~0').replace(/\//g, '~1');
function* leaves(value: unknown, path: readonly string[] = []): Generator<[path: readonly string[], value: unknown]> {
  if (typeof value !== 'object' || value === null) yield [path, value];
  else for (const [k, v] of Object.entries(value)) yield* leaves(v, [...path, k]);
}
/** 화면 이름: 입력 · 순번(1부터) · 끝 이름. 감싸는 키(`__value__`·`metadata` 등)는 뺀다. */
const readable = (input: string, path: readonly string[]) =>
  [
    input,
    ...path.flatMap((p, i) => (/^\d+$/.test(p) ? [String(Number(p) + 1)] : i === path.length - 1 ? [p] : [])),
  ].join(' ');

/**
 * 거울 입력: 같은 노드에서 앞 입력과 같은 객체 값을 든 입력(박스 편집의 last_incoming 등 화면 내부 상태).
 * 칸은 앞 입력(원본)에만 만든다. 값을 넣을 때 거울은 그대로 둔다: last_incoming은 '마지막으로 받은 위쪽 값'이라
 * 고친 값으로 맞추면 ComfyUI가 위쪽 값이 바뀐 줄 알고 고친 박스를 버린다. 거울 → 원본. O(노드 값 크기).
 */
function mirrorsOf(node: ApiNode): ReadonlyMap<string, string> {
  const seen = new Map<string, string>();
  const out = new Map<string, string>();
  for (const [input, value] of Object.entries(node.inputs)) {
    if (typeof value !== 'object' || value === null || isLink(value)) continue;
    const sig = JSON.stringify(value);
    const first = seen.get(sig);
    if (first === undefined) seen.set(sig, input);
    else out.set(input, first);
  }
  return out;
}

interface Scan {
  readonly combos: Readonly<Record<string, unknown>>;
  readonly skip: ReadonlySet<string>;
  readonly negatives: ReadonlySet<string>;
}

/** 입력 하나 → 칸들. 객체면 안의 글·숫자·참거짓마다. ComfyUI 전용 칸 자체는 빼되 그 안의 칸은 남긴다. */
function* inputOptions(n: ApiNode, node: string, input: string, value: unknown, s: Scan): Generator<WorkflowOption> {
  const key = `${node}.${input}`;
  for (const [path, leaf] of leaves(value)) {
    if (!path.length && s.skip.has(key)) continue;
    const kind = kindOf(n, input, leaf);
    if (!kind) continue;
    const at = path.length ? `${key}#/${path.map(encodeSegment).join('/')}` : key;
    const role = roleOf({
      kind,
      type: n.class_type,
      input: path.at(-1) ?? input,
      value: leaf,
      combo: at in s.combos,
      negative: s.negatives.has(node),
    });
    yield { key: at, node, input: path.length ? readable(input, path) : input, kind, value: leaf, role };
  }
}

/**
 * 링크가 아닌 입력값마다 옵션(키 `<노드>.<입력>`, 객체 안은 `#/<경로>`). 노드 id 순.
 * combos: 목록에서 고르는 칸, except: 여기서 고칠 수 없는 칸(ComfyUI 전용). O(그래프 값 크기).
 */
export function optionsOf(
  graph: ApiGraph,
  {
    combos = {},
    except = [],
  }: { combos?: Readonly<Record<string, unknown>> | undefined; except?: readonly string[] } = {},
): WorkflowOption[] {
  const scan: Scan = { combos, skip: new Set(except), negatives: negativeNodes(graph) };
  return Object.keys(graph)
    .sort(byId)
    .flatMap((node) => {
      const n = graph[node] as ApiNode;
      const mirrors = mirrorsOf(n);
      return Object.entries(n.inputs).flatMap(([input, value]) =>
        isLink(value) || mirrors.has(input) ? [] : [...inputOptions(n, node, input, value, scan)],
      );
    });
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

/** 경로 자리에 값을 넣은 사본(경로 위의 객체만 복사 — 나머지는 공유). 없는 경로는 undefined. O(경로 깊이 × 형제 수). */
function setAt(root: unknown, path: readonly string[], value: unknown): unknown {
  if (!path.length) return value;
  const [head = '', ...rest] = path;
  if (typeof root !== 'object' || root === null || !(head in root)) return undefined;
  const child = setAt((root as Record<string, unknown>)[head], rest, value);
  if (child === undefined) return undefined;
  return Array.isArray(root) ? root.map((v, i) => (String(i) === head ? child : v)) : { ...root, [head]: child };
}

/** 값을 덮어쓴 새 그래프. 없는 키는 이름을 담아 던진다. 원본은 건드리지 않는다. */
export function applyValues(graph: ApiGraph, values: Readonly<Record<string, unknown>>): ApiGraph {
  const next: Record<string, ApiNode> = {};
  for (const [id, n] of Object.entries(graph)) next[id] = { class_type: n.class_type, inputs: { ...n.inputs } };
  for (const [key, value] of Object.entries(values)) {
    const [id, input, path] = optionPath(key);
    const inputs = next[id]?.inputs as Record<string, unknown> | undefined;
    if (!inputs || !(input in inputs) || isLink(inputs[input])) throw new Error(`unknown option: ${key}`);
    const put = setAt(inputs[input], path, value);
    if (put === undefined) throw new Error(`unknown option: ${key}`);
    inputs[input] = put;
  }
  return next;
}

/**
 * WF-002 사용자 프롬프트가 정본: 주 프롬프트를 새 글로 바꾸면, 그 실행에서 건드리지 않은 객체 입력 속 프롬프트 글
 * (예: 박스 편집의 예시 레이아웃 글)은 예시라서 비운다. 예시를 남기면 사용자 글 위에 워크플로 저자의 그림이 겹친다.
 * 같은 입력 속 칸을 하나라도 보냈으면 그 입력은 사용자가 정한 것이라 둔다. 배열이면 [], 아니면 손대지 않는다. O(n).
 */
export function clearExamples(
  graph: ApiGraph,
  options: readonly Pick<WorkflowOption, 'key' | 'role' | 'value'>[],
  values: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  const rewrote = options.some(
    (o) => o.role === 'prompt' && !o.key.includes('#') && o.key in values && values[o.key] !== o.value,
  );
  if (!rewrote) return { ...values };
  const owner = (key: string) => key.slice(0, key.indexOf('#'));
  const touched = new Set(
    Object.keys(values)
      .filter((k) => k.includes('#'))
      .map(owner),
  );
  const out: Record<string, unknown> = { ...values };
  for (const o of options) {
    if (o.role !== 'prompt' || !o.key.includes('#') || touched.has(owner(o.key))) continue;
    // 원소 목록 자리 = 첫 순번 앞까지의 경로(`25.s#/__value__/0/text` → `25.s#/__value__`).
    const [, , path] = optionPath(o.key);
    const at = path.findIndex((p) => /^\d+$/.test(p));
    if (at < 0) continue;
    out[at === 0 ? owner(o.key) : `${owner(o.key)}#/${path.slice(0, at).join('/')}`] = [];
  }
  return out;
}
