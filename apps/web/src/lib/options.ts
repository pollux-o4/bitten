// WF-002 · CUS-001: 옵션 표시 규칙. 이름은 입력 이름으로 정하고 노드 종류를 붙인다(ComfyUI 이름은 그대로 보인다).
import type { WorkflowOptionDto } from '@bitten/contracts';

const NAMES: Record<string, string> = {
  text: '프롬프트',
  prompt: '프롬프트',
  negative_prompt: '부정 프롬프트',
  steps: '단계 수',
  cfg: 'CFG',
  seed: '시드',
  noise_seed: '시드',
  denoise: '디노이즈',
  width: '너비',
  height: '높이',
  batch_size: '장 수',
  image: '이미지',
  sampler_name: '샘플러',
  scheduler: '스케줄러',
};

/** 입력 이름만(노드 칸 안에서 쓴다). */
export const inputName = (input: string) => NAMES[input] ?? input;
export const optionLabel = (o: Pick<WorkflowOptionDto, 'input' | 'type'>) => `${inputName(o.input)} · ${o.type}`;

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
