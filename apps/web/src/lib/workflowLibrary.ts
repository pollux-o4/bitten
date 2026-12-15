import type { WorkflowDto, WorkflowLayoutDto } from '@bitten/contracts';
import { locale, splitPath, t } from '@bitten/ui';

/** WF-002 목록 규칙(순수 함수). 화면은 이 결과만 그린다. */
export const dirOf = (path: string) => splitPath(path).dir;

/** 그 폴더나 하위 폴더의 파일인지. */
export const inFolder = (path: string, dir: string) => path.startsWith(`${dir}/`);

/** 관리 시트가 다루는 것: 워크플로 · 폴더 · 새 폴더. */
export type ManageTarget = { kind: 'file'; workflow: WorkflowDto } | { kind: 'folder'; dir: string } | { kind: 'new' };

/** 이보다 많으면 찾기 칸을 보인다. */
export const SEARCH_FROM = 8;

/** 찾기는 경로 전체에 건다(빈 찾기말은 모두 맞음). */
export function matcher(query: string): (w: WorkflowDto) => boolean {
  const q = query.trim().toLowerCase();
  return (w) => w.path.toLowerCase().includes(q);
}

/** 엔진이 둘 이상일 때만 엔진 이름이 구분 단서가 된다. 이름을 모르면 id를 그대로 보인다. */
export const engineTags = (
  list: readonly WorkflowDto[],
  labels: Readonly<Record<string, string>>,
): ((engine: string) => string) =>
  new Set(list.map((w) => w.engine)).size > 1 ? (engine) => labels[engine] ?? engine : () => '';

/** 폴더별 묶음(최상위는 ''), 폴더 이름순. O(n + k log k). */
export function groupByFolder(list: readonly WorkflowDto[], query = ''): [string, WorkflowDto[]][] {
  const map = new Map<string, WorkflowDto[]>();
  for (const w of list.filter(matcher(query))) {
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

const ago = new Intl.RelativeTimeFormat(locale(), { numeric: 'auto' });
/** 수정 시각을 '오늘 / n일 전 / 날짜'로. */
export function since(ms: number, now = Date.now()): string {
  if (!ms) return '';
  const days = Math.round((ms - now) / 86_400_000);
  if (days > -1) return t('gallery.day.today');
  if (days > -30) return ago.format(days, 'day');
  return new Date(ms).toLocaleDateString(locale(), { year: 'numeric', month: 'short', day: 'numeric' });
}

export interface MapRow {
  name: string;
  value: unknown;
  /** 이 화면에서 바꿀 수 있는 값(옵션 키 `<노드>.<이름>`이 있다). */
  editable: boolean;
  /** 옵션 키(바꿀 수 있을 때만): 지도 칸 인라인 편집이 값 패널과 같은 값을 고친다(WF-003). */
  key?: string;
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
        const key = `${w.from ?? n.id}.${w.name}`;
        const editable = !!w.name && keys.has(key);
        const value = editable && key in values ? values[key] : w.value;
        return editable
          ? { name: w.label ?? w.name, value, editable, key }
          : { name: w.label ?? w.name, value, editable };
      }),
    );
  }
  return out;
}
