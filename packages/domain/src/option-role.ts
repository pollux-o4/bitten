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

/** 노드로 들어오는 선. */
export const linksInto = (graph: ApiGraph, id: string) => Object.values(graph[id]?.inputs ?? {}).filter(isLink);
/** 들어오는 선이 없는 노드(글 상자 등 값의 출처). */
export const isSource = (graph: ApiGraph, id: string) => linksInto(graph, id).length === 0;

/** 프롬프트 입력(`text`·`prompt`·`positive`)에 꽂힌 선: 받는 노드와 보내는 [노드, 출력]. */
export function* promptLinks(graph: ApiGraph): Generator<{ to: string; from: readonly [string, number] }> {
  for (const [to, n] of Object.entries(graph))
    for (const [input, v] of Object.entries(n.inputs))
      if (isLink(v) && PROMPT_INPUTS.includes(input)) yield { to, from: [String(v[0]), Number(v[1])] };
}

/**
 * 프롬프트 입력으로 흘러드는 글의 출처 노드: 선을 거슬러 올라가 닿는 출처. O(V+E).
 * 글을 잇거나 고르는 중간 노드(StringConcatenate·스위치·LLM)의 자체 글 칸은 구분자·설정이라 빠진다.
 */
export function promptFeeders(graph: ApiGraph): ReadonlySet<string> {
  const stack = [...promptLinks(graph)].map((l) => l.from[0]);
  const seen = new Set<string>();
  for (let id = stack.pop(); id !== undefined; id = stack.pop()) {
    if (seen.has(id)) continue;
    seen.add(id);
    for (const v of linksInto(graph, id)) stack.push(String(v[0]));
  }
  return new Set([...seen].filter((id) => isSource(graph, id)));
}

export function negativeNodes(graph: ApiGraph): ReadonlySet<string> {
  const uses = new Map<string, { to: string; input: string }[]>();
  for (const [to, n] of Object.entries(graph))
    for (const [input, value] of Object.entries(n.inputs)) {
      if (!isLink(value)) continue;
      const list = uses.get(value[0]);
      if (list) list.push({ to, input });
      else uses.set(value[0], [{ to, input }]);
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
  return new Set(Object.keys(graph).filter(only));
}

/**
 * 그래프에서 사용자가 보낸 요청 프롬프트(GAL-005·GEN-001): 긍정 프롬프트로 흘러드는 출처 노드의 글,
 * 그리고 프롬프트 입력에 직접 쓴 글 중 가장 긴 것. 부정 쪽·잇기 노드의 구분자·모델 파일 이름은 빠진다. O(V+E).
 * 엔진 기록·파일에 남은 그래프만으로 정하므로 어떤 워크플로에도 같다.
 */
/** 요청이 아닌 글 칸: 부정·LLM 지시문·틀 */
const NOT_REQUEST = /^negative|system|instruction|template/i;
/** 요청 글의 출처: 프롬프트 입력에서 거슬러 오르되 지시문·틀 칸으로 들어가는 선은 따라가지 않는다. O(V+E). */
function askFeeders(graph: ApiGraph): ReadonlySet<string> {
  const stack = [...promptLinks(graph)].map((l) => l.from[0]);
  const seen = new Set<string>();
  for (let id = stack.pop(); id !== undefined; id = stack.pop()) {
    if (seen.has(id)) continue;
    seen.add(id);
    for (const [input, v] of Object.entries(graph[id]?.inputs ?? {}))
      if (isLink(v) && !NOT_REQUEST.test(input)) stack.push(String(v[0]));
  }
  return new Set([...seen].filter((id) => isSource(graph, id)));
}
export function requestedPrompt(graph: ApiGraph): string {
  const feeders = askFeeders(graph);
  const negative = negativeNodes(graph);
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
