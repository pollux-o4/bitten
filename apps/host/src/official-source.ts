// ComfyUI 공식 템플릿 목록 읽기: index.json 해석과 HTTP 출처.
// WF-002 · goal-onboarding/m5: 엔진 공식 템플릿을 workflows/comfyui_official/로 동기화.
import { createHash } from 'node:crypto';
import type { OfficialWorkflowDto } from '@bitten/contracts';
import { isSafeRelativePath } from '@bitten/domain';
import { HttpError } from './errors.ts';

export interface TemplateEntry {
  path: string;
  title: string;
  hash: string;
  models: OfficialWorkflowDto['models'];
  card?: TemplateCard;
}

/** 목록 카드에 그릴 정보(index에서 그대로 옮긴다). */
type TemplateCard = Pick<
  OfficialWorkflowDto,
  'thumb' | 'group' | 'kind' | 'description' | 'api' | 'usage' | 'ko' | 'tags' | 'families' | 'date' | 'size'
>;

/** 썸네일로 내어 줄 수 있는 파일 종류. 다른 파일은 이 경로로 새지 않는다. */
const THUMB_TYPES: Readonly<Record<string, string>> = {
  webp: 'image/webp',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
};
export const thumbType = (file: string) => THUMB_TYPES[file.split('.').pop()?.toLowerCase() ?? ''];

export interface TemplateSource {
  list(): Promise<TemplateEntry[]>;
  fetch(path: string): Promise<Uint8Array>;
}

export type ModelRef = OfficialWorkflowDto['models'][number];

/** 모델 항목: 실제 index는 이름 문자열, 옛 형식·픽스처는 객체. */
function toModel(m: unknown): ModelRef | undefined {
  if (typeof m === 'string') return { name: m };
  if (m && typeof m === 'object' && typeof (m as ModelRef).name === 'string') return m as ModelRef;
  return undefined;
}

/**
 * Adapter: ComfyUI 템플릿 목록 두 모양을 하나로. 실제 엔진은 [분류{templates[]}]이고 내용 해시가 없어
 * 원격 버전을 이름·날짜·크기의 해시로 둔다(템플릿이 바뀌면 날짜·크기가 바뀐다).
 */
function parseTemplateIndex(raw: unknown, ko?: unknown): TemplateEntry[] {
  const kos = koIndex(ko);
  if (!Array.isArray(raw)) return [];
  const nested = raw.some((c) => c && typeof c === 'object' && Array.isArray((c as { templates?: unknown }).templates));
  type Section = { title?: unknown; type?: unknown; templates?: unknown[] };
  const items: { item: Record<string, unknown>; section?: Section }[] = nested
    ? (raw as Section[]).flatMap((c) =>
        ((c.templates ?? []) as Record<string, unknown>[]).map((item) => ({ item, section: c })),
      )
    : (raw as Record<string, unknown>[]).map((item) => ({ item }));
  return items.map(({ item, section }) => {
    const name = String(item.name ?? '');
    const path = String(item.path ?? (nested ? `${name}.json` : name));
    const hash = item.hash
      ? String(item.hash)
      : createHash('sha256')
          .update(`${name}|${item.date ?? ''}|${item.size ?? ''}`)
          .digest('hex');
    const models = Array.isArray(item.models) ? item.models.map(toModel).filter((m) => m !== undefined) : [];
    return {
      path,
      title: String(item.title ?? name ?? path),
      hash,
      models,
      card: withKo(cardOf(item, name, section), kos.get(name)),
    };
  });
}

const str = (x: unknown) => (typeof x === 'string' && x ? x : undefined);
const strs = (x: unknown): string[] => (Array.isArray(x) ? x.filter((s): s is string => !!str(s)) : []);

/** index 항목의 카드 정보. 썸네일은 ComfyUI 관례대로 '<name>-1.<mediaSubtype>'. */
function cardOf(
  item: Record<string, unknown>,
  name: string,
  section?: { title?: unknown; type?: unknown },
): TemplateCard {
  const sub = str(item.mediaSubtype);
  const card: TemplateCard = {};
  const thumb = name && sub ? `${name}-1.${sub}` : undefined;
  if (thumb && thumbType(thumb)) card.thumb = thumb;
  const group = str(section?.title);
  if (group) card.group = group;
  const kind = str(section?.type) ?? str(item.mediaType);
  if (kind) card.kind = kind;
  const description = str(item.description);
  if (description) card.description = description;
  if (item.openSource === false) card.api = true;
  if (typeof item.usage === 'number') card.usage = item.usage;
  const tags = strs(item.tags);
  if (tags.length) card.tags = tags;
  // index의 models는 이름 문자열일 때만 계열 이름이다(객체는 받을 파일).
  const families = strs(item.models);
  if (families.length) card.families = families;
  const date = str(item.date);
  if (date) card.date = date;
  // 0은 '모델 없음(유료 API)'이라 크기로 치지 않는다.
  if (typeof item.size === 'number' && item.size > 0) card.size = item.size;
  return card;
}

type Ko = NonNullable<OfficialWorkflowDto['ko']>;

/** 번역 항목 하나: 비어 있지 않은 제목·설명·묶음만 담는다. */
function koOf(t: Record<string, unknown>, groupTitle: unknown): Ko {
  const ko: Ko = {};
  const title = str(t.title);
  if (title) ko.title = title;
  const description = str(t.description);
  if (description) ko.description = description;
  const group = str(groupTitle);
  if (group) ko.group = group;
  return ko;
}

/** index.ko.json(원문과 같은 모양)을 이름 → 번역 표로. 모양이 다르면 빈 표. O(n). */
function koIndex(raw: unknown): Map<string, Ko> {
  const out = new Map<string, Ko>();
  if (!Array.isArray(raw)) return out;
  for (const c of raw as { title?: unknown; templates?: unknown }[]) {
    if (!Array.isArray(c?.templates)) continue;
    for (const t of c.templates as Record<string, unknown>[]) {
      const name = str(t.name);
      if (!name) continue;
      const ko = koOf(t, c.title);
      out.set(name, ko);
    }
  }
  return out;
}
const withKo = (card: TemplateCard, ko?: Ko): TemplateCard => (ko && Object.keys(ko).length ? { ...card, ko } : card);

/** 워크플로 안 노드 properties.models(서브그래프 포함)의 받을 모델. 같은 폴더·이름은 한 번만. */
export function workflowModels(raw: unknown): ModelRef[] {
  const out = new Map<string, ModelRef>();
  const visit = (nodes: unknown) => {
    if (!Array.isArray(nodes)) return;
    for (const n of nodes) {
      const models = (n as { properties?: { models?: unknown } })?.properties?.models;
      if (!Array.isArray(models)) continue;
      for (const m of models) {
        const r = toModel(m);
        if (r?.url && r.directory)
          out.set(`${r.directory}/${r.name}`, { name: r.name, url: r.url, directory: r.directory });
      }
    }
  };
  const w = raw as { nodes?: unknown; definitions?: { subgraphs?: Array<{ nodes?: unknown }> } };
  visit(w?.nodes);
  for (const sg of w?.definitions?.subgraphs ?? []) visit(sg.nodes);
  return [...out.values()];
}

/** 실제 ComfyUI 엔진의 /templates/index.json · /templates/<path> 를 읽는 TemplateSource. */
export function createHttpTemplateSource(baseUrl: string, fetchFn: typeof fetch = fetch): TemplateSource {
  const base = baseUrl.replace(/\/+$/, '');
  // 주소 없는 엔진(가짜 엔진·지워진 엔진): 상대 경로로 찌르지 않고 템플릿 없음으로 답한다.
  if (!base)
    return {
      list: async () => [],
      fetch: async (path) => {
        throw new HttpError(404, `no template source: ${path}`, 'request.invalid');
      },
    };
  return {
    async list() {
      const res = await fetchFn(`${base}/templates/index.json`);
      if (!res.ok) throw new HttpError(502, `template index fetch failed: ${res.status}`, 'internal');
      const raw = (await res.json()) as unknown;
      // 번역은 덤: 없거나 실패해도 원문 목록은 그대로 낸다.
      const ko = await fetchFn(`${base}/templates/index.ko.json`)
        .then((r) => (r.ok ? (r.json() as Promise<unknown>) : undefined))
        .catch(() => undefined);
      return parseTemplateIndex(raw, ko);
    },
    async fetch(path: string) {
      assertSafeTemplatePath(path);
      const res = await fetchFn(`${base}/templates/${path}`);
      if (!res.ok) throw new HttpError(502, `template fetch failed: ${path} (${res.status})`, 'internal');
      return new Uint8Array(await res.arrayBuffer());
    },
  };
}

export function assertSafeTemplatePath(path: string): void {
  if (!isSafeRelativePath(path)) {
    throw new HttpError(400, `invalid template path: ${path}`, 'workflow.pathInvalid');
  }
}
