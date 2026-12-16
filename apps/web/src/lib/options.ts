// WF-002 · CUS-001
import { ImageInput, type WorkflowOptionDto } from '@bitten/contracts';
import { t } from '@bitten/ui';
import * as v from 'valibot';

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

export const inputName = (input: string, label?: string) =>
  input
    .split(' ')
    .map((w, i) => (i === 0 && label) || NAMES[w] || w)
    .join(' ');
type Named = Pick<WorkflowOptionDto, 'input' | 'label'>;
export const nameOf = (o: Named) => inputName(o.input, o.label);
export const optionLabel = (o: Named & Pick<WorkflowOptionDto, 'type'>) => `${nameOf(o)} · ${o.type}`;
type Labeled = Pick<WorkflowOptionDto, 'key' | 'node' | 'input' | 'type' | 'label'>;
type Namer = (o: Labeled) => string;
const withNode: Namer = (o) => `${optionLabel(o)} #${o.node}`;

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
/** 홈에서만: 엔진 이름이 원시 키 꼴(positive_prompt)이면 bitten 이름으로. 사람이 붙인 이름은 그대로, 워크플로 화면은 원형 유지(WF-002). */
const HOME_NAMES: Record<string, string> = {
  ...NAMES,
  positive: t('option.input.prompt'),
  positive_prompt: t('option.input.prompt'),
  negative: t('option.input.negativePrompt'),
};
const homeName: Namer = (o) => (o.label && /^[a-z0-9_]+$/.test(o.label) && HOME_NAMES[o.label]) || nameOf(o);
export const homeLabels = (options: readonly Labeled[]) => distinctLabels(options, [homeName, optionLabel, withNode]);
export function keyLabels(
  options: readonly (Labeled & Pick<WorkflowOptionDto, 'kind' | 'role'>)[],
  titleOf: (node: string) => string,
) {
  const short = (o: (typeof options)[number]) =>
    o.kind === 'image' ? titleOf(o.node) : o.role === 'negative' ? inputName('negative_prompt') : nameOf(o);
  return distinctLabels(options, [short, (o) => `${short(o)} · ${titleOf(o.node)}`, withNode]);
}
export const setupLabels = (options: readonly Labeled[]) => distinctLabels(options, [optionLabel, withNode]);

// CUS-001: 한 층에 4±1개.
const FOLD_AFTER = 5;
export const visibleCount = (n: number) => (n > FOLD_AFTER ? 4 : n);

export function parseOption(kind: WorkflowOptionDto['kind'], raw: string): unknown {
  if (kind === 'number') {
    const n = Number(raw.trim());
    return raw.trim() && Number.isFinite(n) ? n : undefined;
  }
  if (kind === 'boolean') return raw === 'true';
  return raw;
}

export function initialValues(
  options: readonly WorkflowOptionDto[],
  keys?: readonly string[],
  overrides: Readonly<Record<string, unknown>> = {},
): Record<string, unknown> {
  const pick = keys ? keys.flatMap((k) => options.find((o) => o.key === k) ?? []) : options;
  return Object.fromEntries(pick.map((o) => [o.key, o.key in overrides ? overrides[o.key] : o.value]));
}

export function keepTouched(
  fresh: Readonly<Record<string, unknown>>,
  current: Readonly<Record<string, unknown>>,
  touched: ReadonlySet<string>,
): Record<string, unknown> {
  const out = { ...fresh };
  for (const k of touched) if (k in fresh && k in current) out[k] = current[k];
  return out;
}

// WF-003: 이번 실행의 입력 그림은 워크플로 기본값이 아님.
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

/**
 * EDIT-002 이미지 칸 값 읽기. 모양의 정본 = contracts ImageInput(그 밖은 엔진 값, 문자열이면 이름).
 * 엔진 편집기에서 비운 칸은 null로 온다: 스키마가 걸러 빈 값이 된다.
 */
export function imageRef(value: unknown): { file?: string; hint?: string } {
  if (typeof value === 'string') return { hint: value };
  if (!v.is(ImageInput, value)) return {};
  return 'engineInput' in value ? { hint: value.engineInput } : { file: 'asset' in value ? value.asset : value.upload };
}

/** 지금 친 값, 없으면 워크플로 값. */
export const currentOf = (o: Pick<WorkflowOptionDto, 'key' | 'value'>, values: Readonly<Record<string, unknown>>) =>
  o.key in values ? values[o.key] : o.value;

/** WF-002 묶음 켜기 칸: 거느린 칸 노드(controls)가 있는 스위치. */
export const isGroupSwitch = (o: Pick<WorkflowOptionDto, 'controls'>) => o.controls !== undefined;

type RunOption = Pick<WorkflowOptionDto, 'key' | 'node' | 'kind' | 'value' | 'controls'>;
export interface ImageCard<T> {
  readonly option: T;
  /** 이 이미지를 거느린 묶음 스위치(카드에 붙는다). */
  readonly toggle?: T;
}
export interface RunFields<T> {
  /** 이미지가 둘 이상이면 캐러셀 카드, 아니면 비어 있고 이미지는 rest에 남는다. */
  readonly images: readonly ImageCard<T>[];
  readonly rest: readonly T[];
  /** 꺼진 묶음 안 칸(실행에 안 들어감). 빼지 않고 흐리게 둬 화면이 흔들리지 않는다. */
  readonly off: ReadonlySet<string>;
}

/** CUS-001 실행 칸 배치: 이미지 여러 개는 캐러셀 카드로 모으고 그 이미지를 거느린 묶음 스위치를 카드에 붙인다. */
export function runFields<T extends RunOption>(
  options: readonly T[],
  values: Readonly<Record<string, unknown>>,
): RunFields<T> {
  const offNodes = new Set(options.filter((o) => currentOf(o, values) === false).flatMap((o) => o.controls ?? []));
  const off = new Set(options.filter((o) => offNodes.has(o.node)).map((o) => o.key));
  const pictures = options.filter((o) => o.kind === 'image');
  if (pictures.length < 2) return { images: [], rest: options, off };
  const switches = options.filter(isGroupSwitch);
  const images = pictures.map((option) => {
    const toggle = switches.find((s) => s.controls?.includes(option.node));
    return toggle ? { option, toggle } : { option };
  });
  const taken = new Set(images.flatMap((c) => [c.option.key, c.toggle?.key ?? '']));
  return { images, rest: options.filter((o) => !taken.has(o.key)), off };
}
