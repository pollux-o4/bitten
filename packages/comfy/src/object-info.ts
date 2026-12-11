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

/**
 * 소켓이 아니라 칸(위젯)으로 그리는 입력 종류 = 프론트엔드 핵심 위젯 생성기(ComfyWidgets)의 키(comfyui-frontend-package 1.57.6).
 * 칸마다 widgets_values 한 자리를 쓰므로 하나라도 빠지면 뒤 값이 밀리고, 그 값이 프롬프트에서 빠져 엔진 검증이 실패한다.
 */
export const WIDGET_TYPES: ReadonlySet<string> = new Set([
  ...['INT', 'FLOAT', 'STRING', 'BOOLEAN', 'COMBO', 'TEXTAREA', 'MARKDOWN'],
  ...['COLOR', 'COLORS', 'CURVE', 'RANGE', 'BOUNDING_BOX', 'BOUNDING_BOXES'],
  ...['PAINTER', 'COMPOSITOR', 'VIDEO_EDIT', 'GALLERIA', 'IMAGECOMPARE', 'CHART'],
  ...['RESOLUTION_PREVIEW', 'LIGHT_INFO_PREVIEW'],
]);
