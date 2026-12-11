/** 엔진 /object_info의 입력 한 칸: [종류, 옵션]. */
export type Spec = readonly [unknown, Readonly<Record<string, unknown>>?];

/** 엔진 /object_info: 노드 소켓·위젯 순서의 원본. */
export type ObjectInfo = Record<
  string,
  {
    input: { required?: Record<string, Spec>; optional?: Record<string, Spec> };
    input_order?: { required?: string[]; optional?: string[] };
    output: string[];
    output_name: string[];
  }
>;

/** 소켓이 아니라 칸(위젯)으로 그리는 입력 종류. */
export const WIDGET_TYPES: ReadonlySet<string> = new Set(['INT', 'FLOAT', 'STRING', 'BOOLEAN', 'COMBO']);
