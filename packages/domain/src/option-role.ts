import { type ApiGraph, isLink } from './graph.ts';

export type OptionRole = 'image' | 'prompt' | 'seed' | 'negative' | 'model' | 'sampling' | 'size' | 'etc';

interface RoleSubject {
  readonly kind: 'text' | 'number' | 'boolean' | 'image';
  readonly type: string;
  readonly input: string;
  readonly value: unknown;
  readonly combo: boolean;
  readonly negative: boolean;
  readonly feedsPrompt: boolean;
}

// ComfyUI folder_paths.supported_pt_extensions + GGUF
export const MODEL_FILE = /\.(safetensors|sft|ckpt|pt|pt2|pth|bin|pkl|gguf)$/i;

const named =
  (...names: string[]) =>
  (s: RoleSubject) =>
    names.includes(s.input);
const PROMPT_INPUTS = ['text', 'prompt', 'positive'];
const isPrompt = named(...PROMPT_INPUTS);
const isSampling = named('steps', 'cfg', 'guidance', 'sampler_name', 'scheduler', 'denoise', 'sigmas');
const isSize = named('width', 'height', 'megapixels', 'aspect_ratio', 'resolution');
const isSeed = named('seed', 'noise_seed');
const isModelFile = (s: RoleSubject) => typeof s.value === 'string' && MODEL_FILE.test(s.value);
const freeText = (s: RoleSubject) => s.kind === 'text' && !s.combo;

const RULES: readonly (readonly [OptionRole, (s: RoleSubject) => boolean])[] = [
  ['image', (s) => s.kind === 'image'],
  ['seed', (s) => s.kind === 'number' && isSeed(s)],
  ['negative', (s) => freeText(s) && (s.input.startsWith('negative') || (s.negative && !isModelFile(s)))],
  ['prompt', (s) => freeText(s) && (isPrompt(s) || s.feedsPrompt)],
  ['model', (s) => /loader/i.test(s.type) || isModelFile(s)],
  ['sampling', (s) => isSampling(s) || /sampler|scheduler|guid|noise/i.test(s.type)],
  ['size', isSize],
];
export const roleOf = (s: RoleSubject): OptionRole => RULES.find(([, matches]) => matches(s))?.[0] ?? 'etc';

type IncomingLink = { readonly input: string; readonly from: readonly [string, number] };
export type IncomingIndex = ReadonlyMap<string, readonly IncomingLink[]>;

/** 그래프의 노드별 들어오는 선 역색인(SSoT). O(V+E). */
export function incomingIndex(graph: ApiGraph): IncomingIndex {
  const index = new Map<string, IncomingLink[]>();
  for (const [to, n] of Object.entries(graph)) {
    const links: IncomingLink[] = [];
    for (const [input, v] of Object.entries(n.inputs ?? {})) {
      if (isLink(v)) links.push({ input, from: [String(v[0]), Number(v[1])] });
    }
    if (links.length > 0) index.set(to, links);
  }
  return index;
}

/** 노드로 들어오는 선. */
export const linksInto = (graph: ApiGraph, id: string) => Object.values(graph[id]?.inputs ?? {}).filter(isLink);

export function* promptLinksFromIndex(
  index: IncomingIndex,
): Generator<{ to: string; from: readonly [string, number] }> {
  for (const [to, links] of index)
    for (const { input, from } of links) if (PROMPT_INPUTS.includes(input)) yield { to, from };
}

function collectFeeders(index: IncomingIndex, allowInput?: (input: string) => boolean): ReadonlySet<string> {
  const stack = [...promptLinksFromIndex(index)].map((l) => l.from[0]);
  const seen = new Set<string>();
  for (let id = stack.pop(); id !== undefined; id = stack.pop()) {
    if (seen.has(id)) continue;
    seen.add(id);
    for (const { input, from } of index.get(id) ?? []) {
      if (!allowInput || allowInput(input)) stack.push(from[0]);
    }
  }
  return new Set([...seen].filter((id) => !index.has(id)));
}

/**
 * 프롬프트 입력으로 흘러드는 글의 출처 노드: 선을 거슬러 올라가 닿는 출처. O(V+E).
 * 글을 잇거나 고르는 중간 노드(StringConcatenate·스위치·LLM)의 자체 글 칸은 구분자·설정이라 빠진다.
 */
export const promptFeeders = (graph: ApiGraph): ReadonlySet<string> => collectFeeders(incomingIndex(graph));

export function negativeNodesFromIndex(index: IncomingIndex, nodeIds: Iterable<string>): ReadonlySet<string> {
  const uses = new Map<string, { to: string; input: string }[]>();
  for (const [to, links] of index)
    for (const { input, from } of links) {
      const list = uses.get(from[0]);
      if (list) list.push({ to, input });
      else uses.set(from[0], [{ to, input }]);
    }
  const known = new Map<string, boolean>();
  const only = (id: string): boolean => {
    const hit = known.get(id);
    if (hit !== undefined) return hit;
    known.set(id, false); // 고리면 부정이 아닌 것으로 둔다.
    const yes = uses.get(id)?.every((u) => u.input.startsWith('negative') || only(u.to)) ?? false;
    known.set(id, yes);
    return yes;
  };
  const result = new Set<string>();
  for (const id of nodeIds) if (only(id)) result.add(id);
  return result;
}

export const negativeNodes = (graph: ApiGraph): ReadonlySet<string> =>
  negativeNodesFromIndex(incomingIndex(graph), Object.keys(graph));

/**
 * 그래프에서 사용자가 보낸 요청 프롬프트(GAL-005·GEN-001): 긍정 프롬프트로 흘러드는 출처 노드의 글,
 * 그리고 프롬프트 입력에 직접 쓴 글 중 가장 긴 것. 부정 쪽·잇기 노드의 구분자·모델 파일 이름은 빠진다. O(V+E).
 * 엔진 기록·파일에 남은 그래프만으로 정하므로 어떤 워크플로에도 같다.
 */
/** 요청이 아닌 글 칸: 부정·LLM 지시문·틀 */
const NOT_REQUEST = /^negative|system|instruction|template/i;
export function requestedPrompt(graph: ApiGraph): string {
  const index = incomingIndex(graph);
  const feeders = collectFeeders(index, (input) => !NOT_REQUEST.test(input));
  const negative = negativeNodesFromIndex(index, Object.keys(graph));
  const asked = (id: string, input: string, v: unknown): v is string =>
    typeof v === 'string' &&
    !MODEL_FILE.test(v) &&
    !NOT_REQUEST.test(input) &&
    (feeders.has(id) || PROMPT_INPUTS.includes(input));
  let best = '';
  for (const [id, n] of Object.entries(graph)) {
    if (negative.has(id)) continue;
    for (const [input, v] of Object.entries(n.inputs ?? {})) {
      const text = asked(id, input, v) ? v.trim() : '';
      if (text.length > best.length) best = text;
    }
  }
  return best;
}
