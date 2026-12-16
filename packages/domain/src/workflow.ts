import { type ApiGraph, type ApiNode, isLink, optionPath } from './graph.ts';
import { negativeNodes, type OptionRole, promptFeeders, roleOf } from './option-role.ts';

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

export function checkGraph(raw: unknown): { graph: ApiGraph } | { error: string } {
  if (!isRecord(raw)) return { error: 'API 그래프(JSON 객체)가 아니다' };
  const entries = Object.entries(raw);
  if (!entries.length) return { error: '노드가 없다' };
  for (const [id, n] of entries)
    if (!isRecord(n) || typeof n.class_type !== 'string' || !isRecord(n.inputs))
      return { error: `노드 ${id}: class_type·inputs가 필요하다(ComfyUI "API 형식으로 저장")` };
  return { graph: raw as ApiGraph };
}

function kindOf(
  node: ApiNode,
  input: string,
  key: string,
  value: unknown,
  uploads: ReadonlySet<string>,
): OptionKind | undefined {
  if (uploads.size > 0 ? uploads.has(key) : node.class_type === 'LoadImage' && input === 'image') return 'image';
  if (typeof value === 'string') return 'text';
  if (typeof value === 'number') return 'number';
  if (typeof value === 'boolean') return 'boolean';
  return undefined;
}

const byId = (a: string, b: string) => Number(a) - Number(b) || a.localeCompare(b);

const encodeSegment = (s: string) => s.replace(/~/g, '~0').replace(/\//g, '~1');
function* leaves(value: unknown, path: readonly string[] = []): Generator<[path: readonly string[], value: unknown]> {
  if (typeof value !== 'object' || value === null) yield [path, value];
  else for (const [k, v] of Object.entries(value)) yield* leaves(v, [...path, k]);
}
const readable = (input: string, path: readonly string[]) =>
  [
    input,
    ...path.flatMap((p, i) => (/^\d+$/.test(p) ? [String(Number(p) + 1)] : i === path.length - 1 ? [p] : [])),
  ].join(' ');

// last_incoming 등 거울 입력은 수정 시 ComfyUI가 위쪽 값 변경으로 오인하므로 제외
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
  readonly uploads: ReadonlySet<string>;
  readonly negatives: ReadonlySet<string>;
  readonly feeders: ReadonlySet<string>;
}

function* inputOptions(n: ApiNode, node: string, input: string, value: unknown, s: Scan): Generator<WorkflowOption> {
  const key = `${node}.${input}`;
  for (const [path, leaf] of leaves(value)) {
    if (!path.length && s.skip.has(key)) continue;
    const kind = kindOf(n, input, key, leaf, s.uploads);
    if (!kind) continue;
    const at = path.length ? `${key}#/${path.map(encodeSegment).join('/')}` : key;
    const role = roleOf({
      kind,
      type: n.class_type,
      input: path.at(-1) ?? input,
      value: leaf,
      combo: at in s.combos,
      negative: s.negatives.has(node),
      feedsPrompt: s.feeders.has(node),
    });
    yield { key: at, node, input: path.length ? readable(input, path) : input, kind, value: leaf, role };
  }
}

export function optionsOf(
  graph: ApiGraph,
  {
    combos = {},
    except = [],
    uploads = [],
  }: {
    combos?: Readonly<Record<string, unknown>> | undefined;
    except?: readonly string[];
    uploads?: readonly string[] | undefined;
  } = {},
): WorkflowOption[] {
  const scan: Scan = {
    combos,
    skip: new Set(except),
    uploads: new Set(uploads),
    negatives: negativeNodes(graph),
    feeders: promptFeeders(graph),
  };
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
