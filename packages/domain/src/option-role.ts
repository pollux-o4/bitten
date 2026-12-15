// WF-002: 옵션이 하는 일(role). 작업 이름·시드 뽑기·값 배치가 모두 이 판정 하나를 쓴다.
import { type ApiGraph, isLink } from './graph.ts';

export type OptionRole = 'image' | 'prompt' | 'seed' | 'negative' | 'model' | 'sampling' | 'size' | 'etc';

interface RoleSubject {
  readonly kind: 'text' | 'number' | 'boolean' | 'image';
  readonly type: string;
  readonly input: string;
  readonly value: unknown;
  /** 목록에서 고르는 값(콤보). */
  readonly combo: boolean;
  /** 부정 프롬프트로만 이어지는 노드. */
  readonly negative: boolean;
  /** 프롬프트 입력(text·prompt·positive)에 바로 이어지는 노드(글 상자 노드 등). */
  readonly feedsPrompt: boolean;
}

/** ComfyUI가 모델로 읽는 확장자(folder_paths.supported_pt_extensions + GGUF). */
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

/** 위에서부터 처음 맞는 줄이 역할이다. 새 역할은 줄 하나로 더한다. */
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

/** 프롬프트 입력(text·prompt·positive)에 바로 이어지는 노드. O(노드 + 연결). */
export function promptFeeders(graph: ApiGraph): ReadonlySet<string> {
  const out = new Set<string>();
  for (const n of Object.values(graph))
    for (const [input, value] of Object.entries(n.inputs))
      if (isLink(value) && PROMPT_INPUTS.includes(input)) out.add(String(value[0]));
  return out;
}

/** 출력이 모두 `negative…` 입력(또는 그런 노드)으로만 이어지는 노드. O(노드 + 연결). */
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
