import type { WorkflowDto } from '@bitten/contracts';
import { splitPath } from '@bitten/ui';

/** WF-002 목록 규칙(순수 함수). 화면은 이 결과만 그린다. */
export const dirOf = (path: string) => splitPath(path).dir;

/** 폴더별 묶음(최상위는 ''), 폴더 이름순. 찾기는 경로 전체에 건다. O(n + k log k). */
export function groupByFolder(list: readonly WorkflowDto[], query = ''): [string, WorkflowDto[]][] {
  const q = query.trim().toLowerCase();
  const map = new Map<string, WorkflowDto[]>();
  for (const w of list) {
    if (q && !w.path.toLowerCase().includes(q)) continue;
    const dir = dirOf(w.path);
    const bucket = map.get(dir);
    if (bucket) bucket.push(w);
    else map.set(dir, [w]);
  }
  return [...map].sort(([a], [b]) => a.localeCompare(b));
}

/** 이름 있는 폴더 목록(이동 안내용). */
export const foldersOf = (list: readonly WorkflowDto[]) =>
  [...new Set(list.map((w) => dirOf(w.path)))].filter(Boolean).sort();

const ago = new Intl.RelativeTimeFormat('ko', { numeric: 'auto' });
/** 수정 시각을 '오늘 / n일 전 / 날짜'로. */
export function since(ms: number, now = Date.now()): string {
  if (!ms) return '';
  const days = Math.round((ms - now) / 86_400_000);
  if (days > -1) return '오늘';
  if (days > -30) return ago.format(days, 'day');
  return new Date(ms).toLocaleDateString('ko', { year: 'numeric', month: 'short', day: 'numeric' });
}

/** 노드별 위젯 줄(입력 이름·현재 값). 그래프 지도가 노드 본문에 그린다. O(n). */
export function widgetsByNode(
  options: readonly { key: string; node: string; input: string; value: unknown }[],
  values: Readonly<Record<string, unknown>>,
): Map<string, { input: string; value: unknown }[]> {
  const map = new Map<string, { input: string; value: unknown }[]>();
  for (const o of options) {
    const row = { input: o.input, value: values[o.key] ?? o.value };
    const rows = map.get(o.node);
    if (rows) rows.push(row);
    else map.set(o.node, [row]);
  }
  return map;
}
