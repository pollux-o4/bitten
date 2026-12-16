// WF-002 · CUS-001
import type { WorkflowOptionDto } from '@bitten/contracts';
import { t } from '@bitten/ui';

const NAMES: Record<string, string> = {
  text: t('option.input.prompt'),
  prompt: t('option.input.prompt'),
  positive: t('option.input.prompt'),
  positive_prompt: t('option.input.prompt'),
  negative: t('option.input.negativePrompt'),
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

/** 엔진 이름이 원시 키 꼴(positive_prompt)일 때만 bitten 이름으로 바꾼다. 사람이 붙인 이름(Steps·내 이름)은 그대로. */
const rawLabel = (label: string) => (/^[a-z0-9_]+$/.test(label) && NAMES[label]) || label;
export const inputName = (input: string, label?: string) =>
  input
    .split(' ')
    .map((w, i) => (i === 0 && label && rawLabel(label)) || NAMES[w] || w)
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
export const homeLabels = (options: readonly Labeled[]) => distinctLabels(options, [nameOf, optionLabel, withNode]);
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
