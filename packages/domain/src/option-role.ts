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
export const PROMPT_INPUTS = ['text', 'prompt', 'positive'];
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

/**
 * 프롬프트 입력으로 흘러드는 글의 출처 노드: 선을 거슬러 올라가 닿는, 들어오는 선이 없는 노드.
 * 글을 잇거나 고르는 중간 노드(StringConcatenate·스위치·LLM)의 자체 글 칸은 구분자·설정이라 빠진다.
 */
export function promptFeeders(graph: ApiGraph): ReadonlySet<string> {
  const links = (id: string) => Object.values(graph[id]?.inputs ?? {}).filter(isLink);
  const stack = Object.values(graph).flatMap((n) =>
    Object.entries(n.inputs).flatMap(([input, v]) =>
      isLink(v) && PROMPT_INPUTS.includes(input) ? [String(v[0])] : [],
    ),
  );
  const seen = new Set<string>();
  for (let id = stack.pop(); id !== undefined; id = stack.pop()) {
    if (seen.has(id)) continue;
    seen.add(id);
    stack.push(...links(id).map((v) => String(v[0])));
  }
  return new Set([...seen].filter((id) => !links(id).length));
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
