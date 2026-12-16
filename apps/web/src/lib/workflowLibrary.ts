import type { WorkflowDto, WorkflowLayoutDto } from '@bitten/contracts';
import { locale, splitPath, t } from '@bitten/ui';

// WF-002
export const dirOf = (path: string) => splitPath(path).dir;

export const inFolder = (path: string, dir: string) => path.startsWith(`${dir}/`);

export type ManageTarget = { kind: 'file'; workflow: WorkflowDto } | { kind: 'folder'; dir: string } | { kind: 'new' };

export const SEARCH_FROM = 8;

export function matcher(query: string): (w: WorkflowDto) => boolean {
  const q = query.trim().toLowerCase();
  return (w) => w.path.toLowerCase().includes(q);
}

/** 엔진이 둘 이상일 때만 구분 단서로 표시. */
export const engineTags = (
  list: readonly WorkflowDto[],
  labels: Readonly<Record<string, string>>,
): ((engine: string) => string) =>
  new Set(list.map((w) => w.engine)).size > 1 ? (engine) => labels[engine] ?? engine : () => '';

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

export const foldersOf = (list: readonly WorkflowDto[]) =>
  [...new Set(list.map((w) => dirOf(w.path)))].filter(Boolean).sort();

const ago = new Intl.RelativeTimeFormat(locale(), { numeric: 'auto' });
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
  editable: boolean;
  // WF-003
  key?: string;
}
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
