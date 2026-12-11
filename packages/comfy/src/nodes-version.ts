// ADR-0009: 노드 정의의 판. 바뀌면 저장해 둔 워크플로 읽기 결과를 버린다.
import type { ObjectInfo } from './object-info.ts';

/** 파일 목록 선택지는 뺀다: 모델·입력 이미지가 늘 때마다 다시 읽지 않게(해석 결과와 무관). */
const withoutLists = (key: string, value: unknown) =>
  (key === '0' || key === 'options') && Array.isArray(value) && value.every((x) => typeof x !== 'object') ? [] : value;

export async function nodesVersion(info: ObjectInfo, extra: readonly unknown[]): Promise<string> {
  // 이름 순서는 해석에 쓰이므로(위젯 자리) 이름만 담긴 input_order·output은 남긴다.
  const defs = Object.entries(info).map(([type, d]) => [type, d.input, d.input_order, d.output]);
  const text = JSON.stringify(
    defs.map(([type, input, order, output]) => [type, JSON.stringify(input, withoutLists), order, output]),
  );
  const bytes = new TextEncoder().encode(text + JSON.stringify(extra));
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return [...hash.subarray(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
