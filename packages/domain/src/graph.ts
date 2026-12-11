// ComfyUI API 그래프의 모양과 칸 주소(`<노드>.<입력>`).

export interface ApiNode {
  readonly class_type: string;
  readonly inputs: Readonly<Record<string, unknown>>;
}
export type ApiGraph = Readonly<Record<string, ApiNode>>;

export const isLink = (v: unknown): v is [string, number] =>
  Array.isArray(v) && v.length === 2 && typeof v[0] === 'string' && typeof v[1] === 'number';

/** 칸 주소를 나눈다. 입력 이름에는 점이 있을 수 있어(동적 콤보) 첫 점에서만 나눈다. */
export function splitKey(key: string): readonly [node: string, input: string] {
  const dot = key.indexOf('.');
  return dot < 0 ? [key, ''] : [key.slice(0, dot), key.slice(dot + 1)];
}
/** 칸의 값. 없는 칸은 undefined. */
export function inputAt(graph: ApiGraph | undefined, key: string): unknown {
  const [node, input] = splitKey(key);
  return graph?.[node]?.inputs[input];
}
