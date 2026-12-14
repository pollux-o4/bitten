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
};

/** 입력 이름만(노드 칸 안에서 쓴다). */
export const inputName = (input: string) => NAMES[input] ?? input;
export const optionLabel = (o: Pick<WorkflowOptionDto, 'input' | 'type'>) => `${inputName(o.input)} · ${o.type}`;
/** 홈 칸 이름: 사람 말 이름만. 같은 이름이 둘 이상일 때만 노드 종류를 붙여 가린다. */
export function homeLabels(
  options: readonly Pick<WorkflowOptionDto, 'key' | 'input' | 'type'>[],
): Record<string, string> {
  const seen = new Map<string, number>();
  for (const o of options) seen.set(inputName(o.input), (seen.get(inputName(o.input)) ?? 0) + 1);
  return Object.fromEntries(
    options.map((o) => [o.key, (seen.get(inputName(o.input)) ?? 0) > 1 ? optionLabel(o) : inputName(o.input)]),
  );
}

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

/** 원본과 다른 값만(저장할 차이). */
export function changedValues(
  values: Readonly<Record<string, unknown>>,
  options: readonly WorkflowOptionDto[],
): Record<string, unknown> {
  const base = new Map(options.map((o) => [o.key, JSON.stringify(o.value)]));
  return Object.fromEntries(Object.entries(values).filter(([k, v]) => JSON.stringify(v) !== base.get(k)));
}
