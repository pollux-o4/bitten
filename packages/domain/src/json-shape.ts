export const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

export const str = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);

export const rec = (v: unknown): Record<string, unknown> | undefined =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined;

/** ComfyUI는 pos·size를 [x, y] 또는 {0: x, 1: y}로 저장한다. */
export function pair(v: unknown): [number, number] | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const a = num(o[0]);
  const b = num(o[1]);
  return a === undefined || b === undefined ? undefined : [a, b];
}
