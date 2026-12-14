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
const decodeSegment = (s: string) => s.replace(/~1/g, '/').replace(/~0/g, '~');
/** WF-002: `25.editor_state#/a/0` → 노드·입력·경로(JSON Pointer). 경로가 없으면 입력 값 자체. */
export function optionPath(key: string): readonly [node: string, input: string, path: readonly string[]] {
  const hash = key.indexOf('#');
  const [node, input] = splitKey(hash < 0 ? key : key.slice(0, hash));
  return [
    node,
    input,
    hash < 0
      ? []
      : key
          .slice(hash + 2)
          .split('/')
          .map(decodeSegment),
  ];
}
/** 칸의 값(객체 안 칸 포함). 없는 칸은 undefined. */
export function inputAt(graph: ApiGraph | undefined, key: string): unknown {
  const [node, input, path] = optionPath(key);
  return path.reduce<unknown>(
    (v, p) => (typeof v === 'object' && v !== null ? (v as Record<string, unknown>)[p] : undefined),
    graph?.[node]?.inputs[input],
  );
}
