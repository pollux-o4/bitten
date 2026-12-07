// JSON 입력의 모양을 안전하게 판별하는 순수 헬퍼 모음.

/** 유한한 숫자인지 판별한다. */
export const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

/** 비어 있지 않은 문자열인지 판별한다. */
export const str = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);

/** 배열이 아닌 일반 객체(레코드)인지 판별한다. */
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
