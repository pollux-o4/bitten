// WF-002 · CUS-001: 옵션 표시 규칙. 이름은 입력 이름으로 정하고 노드 종류를 붙인다(ComfyUI 이름은 그대로 보인다).
import type { WorkflowOptionDto } from '@bitten/contracts';
import { t } from '@bitten/ui';

const NAMES: Record<string, string> = {
  text: t('option.input.prompt'),
  prompt: t('option.input.prompt'),
  negative_prompt: t('option.input.negativePrompt'),
  steps: t('option.input.steps'),
  cfg: 'CFG',
  seed: t('option.input.seed'),
  noise_seed: t('option.input.seed'),
  denoise: t('option.input.denoise'),
  width: t('option.input.width'),
  height: t('option.input.height'),
  batch_size: t('option.input.batchSize'),
  image: t('option.input.image'),
  sampler_name: t('option.input.sampler'),
  scheduler: t('option.input.scheduler'),
  editor_state: t('option.input.box'),
  desc: t('option.input.description'),
};

/**
 * 입력 이름(노드 칸 안에서 쓴다). 첫 낱말 = 입력: 엔진이 준 이름(label) → bitten 한국어 이름 → 원래 이름.
 * 객체 안 칸(`editor_state 1 text`)은 나머지 낱말도 바꾼다 → `박스 1 프롬프트`.
 */
export const inputName = (input: string, label?: string) =>
  input
    .split(' ')
    .map((w, i) => (i === 0 && label) || NAMES[w] || w)
    .join(' ');
type Named = Pick<WorkflowOptionDto, 'input' | 'label'>;
export const nameOf = (o: Named) => inputName(o.input, o.label);
export const optionLabel = (o: Named & Pick<WorkflowOptionDto, 'type'>) => `${nameOf(o)} · ${o.type}`;
type Labeled = Pick<WorkflowOptionDto, 'key' | 'node' | 'input' | 'type' | 'label'>;
/** 이름 단계: 짧은 이름부터 자세한 이름 순. */
type Namer = (o: Labeled) => string;
const withNode: Namer = (o) => `${optionLabel(o)} #${o.node}`;

/**
 * 같은 목록에서 겹치지 않는 가장 짧은 이름(Chain of Responsibility). 각 칸은 자기 이름이 목록에서 하나뿐인 첫 단계를 쓰고,
 * 끝까지 겹치면 마지막 단계. 시간 O(n·k), 공간 O(n·k) — n 칸, k 단계.
 */
function distinctLabels<T extends Labeled>(
  options: readonly T[],
  namers: readonly ((o: T) => string)[],
): Record<string, string> {
  const names = namers.map((name) => options.map(name));
  const counts = names.map((level) => {
    const seen = new Map<string, number>();
    for (const n of level) seen.set(n, (seen.get(n) ?? 0) + 1);
    return seen;
  });
  return Object.fromEntries(
    options.map((o, i) => {
      const level = names.findIndex((level, l) => counts[l]?.get(level[i] ?? '') === 1);
      return [o.key, names[level === -1 ? names.length - 1 : level]?.[i] ?? o.key];
    }),
  );
}
/** 홈 칸 이름: 사람 말 이름, 겹치면 노드 종류, 그래도 겹치면 노드 번호. */
export const homeLabels = (options: readonly Labeled[]) => distinctLabels(options, [nameOf, optionLabel, withNode]);
/**
 * 주요 값 이름: 입력 이름만, 목록 안에서 겹칠 때만 '입력 · 노드 제목'(첫 화면 군더더기 없이 구분만).
 * 이미지는 노드 제목, 부정 프롬프트는 '부정 프롬프트'. 시간 O(n).
 */
export function keyLabels(
  options: readonly (Labeled & Pick<WorkflowOptionDto, 'kind' | 'role'>)[],
  titleOf: (node: string) => string,
) {
  const short = (o: (typeof options)[number]) =>
    o.kind === 'image' ? titleOf(o.node) : o.role === 'negative' ? inputName('negative_prompt') : nameOf(o);
  return distinctLabels(options, [short, (o) => `${short(o)} · ${titleOf(o.node)}`, withNode]);
}
/** 설정 목록 이름: 노드 종류까지 늘 보이고(무엇을 켜는지), 겹치면 노드 번호. */
export const setupLabels = (options: readonly Labeled[]) => distinctLabels(options, [optionLabel, withNode]);

/** CUS-001: 한 층에 4±1개. 5개 이하면 다 펼치고, 넘으면 앞 4개만 펼친다. */
const FOLD_AFTER = 5;
export const visibleCount = (n: number) => (n > FOLD_AFTER ? 4 : n);

/** 입력 칸 글자 → 옵션 값. 숫자 옵션은 숫자가 아니면 undefined. */
export function parseOption(kind: WorkflowOptionDto['kind'], raw: string): unknown {
  if (kind === 'number') {
    const n = Number(raw.trim());
    return raw.trim() && Number.isFinite(n) ? n : undefined;
  }
  if (kind === 'boolean') return raw === 'true';
  return raw;
}

/** 입력 칸 초기값(SSoT): 원본 그래프 값 ← 덮어쓸 값. keys가 있으면 그 옵션만. */
export function initialValues(
  options: readonly WorkflowOptionDto[],
  keys?: readonly string[],
  overrides: Readonly<Record<string, unknown>> = {},
): Record<string, unknown> {
  const pick = keys ? keys.flatMap((k) => options.find((o) => o.key === k) ?? []) : options;
  return Object.fromEntries(pick.map((o) => [o.key, o.key in overrides ? overrides[o.key] : o.value]));
}

/** 다시 채운 값(fresh)에 사람이 이미 고친 칸(touched)의 지금 값을 얹는다. 사라진 칸은 버린다. O(n). */
export function keepTouched(
  fresh: Readonly<Record<string, unknown>>,
  current: Readonly<Record<string, unknown>>,
  touched: ReadonlySet<string>,
): Record<string, unknown> {
  const out = { ...fresh };
  for (const k of touched) if (k in fresh && k in current) out[k] = current[k];
  return out;
}

/** 원본과 다른 값만(저장할 차이). */
/** WF-003: 기본값으로 저장할 값 = 바뀐 값에서 이미지 고르기 칸을 뺀 것(이번 실행의 입력 그림은 워크플로 기본값이 아니다). */
export function defaultValues(
  changed: Readonly<Record<string, unknown>>,
  options: readonly Pick<WorkflowOptionDto, 'key' | 'kind'>[],
): Record<string, unknown> {
  const images = new Set(options.filter((o) => o.kind === 'image').map((o) => o.key));
  return Object.fromEntries(Object.entries(changed).filter(([k]) => !images.has(k)));
}

export function changedValues(
  values: Readonly<Record<string, unknown>>,
  options: readonly WorkflowOptionDto[],
): Record<string, unknown> {
  const base = new Map(options.map((o) => [o.key, JSON.stringify(o.value)]));
  return Object.fromEntries(Object.entries(values).filter(([k, v]) => JSON.stringify(v) !== base.get(k)));
}
