import type { WorkflowDto, WorkflowLayoutDto } from '@bitten/contracts';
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

export interface MapRow {
  name: string;
  value: unknown;
  /** 이 화면에서 바꿀 수 있는 값(옵션 키 `<노드>.<이름>`이 있다). */
  editable: boolean;
}
/**
 * 그래프 지도 노드별 위젯 줄. 원본은 ComfyUI 파일의 위젯 줄(layout)이고, 바꿀 수 있는 값만 이번 실행 값으로 덮는다.
 * O(위젯 줄 + 옵션).
 */
export function mapRows(
  layout: WorkflowLayoutDto,
  options: readonly { key: string }[],
  values: Readonly<Record<string, unknown>>,
): Map<string, MapRow[]> {
  const keys = new Set(options.map((o) => o.key));
  const out = new Map<string, MapRow[]>();
  for (const n of layout.nodes) {
    if (!n.widgets?.length) continue;
    out.set(
      n.id,
      n.widgets.map((w) => {
        const key = `${n.id}.${w.name}`;
        const editable = !!w.name && keys.has(key);
        return { name: w.name, value: editable && key in values ? values[key] : w.value, editable };
      }),
    );
  }
  return out;
}

/** 바꿀 수 있는 값이 있는 노드. O(옵션). */
export const editableNodes = (options: readonly { node: string }[]) => new Set(options.map((o) => o.node));
