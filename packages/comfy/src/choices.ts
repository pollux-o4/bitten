// WF-002: 콤보 위젯(모델 파일·샘플러 등)의 선택지. ComfyUI 프론트엔드가 드롭다운에 쓰는 /object_info 값 그대로다.
import type { ApiGraph } from '@bitten/domain';
import type { ObjectInfo } from './object-info.ts';

/** spec이 콤보면 문자열 선택지. 옛 형식 `[[...], {}]`과 V3 `['COMBO', { options: [...] }]` 둘 다. */
function listOf(spec: unknown): string[] | undefined {
  if (!Array.isArray(spec)) return undefined;
  const [head, opts] = spec as [unknown, Record<string, unknown> | undefined];
  const raw = Array.isArray(head) ? head : head === 'COMBO' && Array.isArray(opts?.options) ? opts.options : undefined;
  return raw?.filter((x): x is string => typeof x === 'string');
}

function collectInputs<T>(
  graph: ApiGraph,
  info: ObjectInfo,
  pick: (spec: unknown) => T | undefined,
): Record<string, T> {
  const out: Record<string, T> = {};
  for (const [id, node] of Object.entries(graph)) {
    const spec = info[node.class_type]?.input;
    if (!spec) continue;
    for (const input of Object.keys(node.inputs)) {
      const value = pick(spec.required?.[input] ?? spec.optional?.[input]);
      if (value !== undefined) out[`${id}.${input}`] = value;
    }
  }
  return out;
}

export function choicesOf(graph: ApiGraph, info: ObjectInfo): Record<string, string[]> {
  return collectInputs(graph, info, (spec) => {
    const list = listOf(spec);
    return list?.length ? list : undefined;
  });
}

function labelOf(spec: unknown): { label?: string; hint?: string } | undefined {
  if (!Array.isArray(spec)) return undefined;
  const opts = spec[1] as Record<string, unknown> | undefined;
  const label = typeof opts?.display_name === 'string' && opts.display_name ? opts.display_name : undefined;
  const hint = typeof opts?.tooltip === 'string' && opts.tooltip ? opts.tooltip : undefined;
  return label || hint ? { ...(label ? { label } : {}), ...(hint ? { hint } : {}) } : undefined;
}

export function labelsOf(graph: ApiGraph, info: ObjectInfo): Record<string, { label?: string; hint?: string }> {
  return collectInputs(graph, info, labelOf);
}

/** 정의 쪽이 순서·신선도의 기준이고, 위젯에만 있는 값은 뒤에 붙는다. */
export function withLive(
  defined: Record<string, string[]>,
  live: Readonly<Record<string, readonly string[]>> = {},
): Record<string, string[]> {
  const out = { ...defined };
  for (const [key, values] of Object.entries(live)) {
    const base = out[key] ?? [];
    const seen = new Set(base);
    const extra = values.filter((v) => !seen.has(v));
    if (extra.length) out[key] = [...base, ...extra];
  }
  return out;
}
