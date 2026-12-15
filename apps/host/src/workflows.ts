// WF-002 · WF-003: 워크플로 내용 — 상세 보기·가져오기·복제·배치.
import { basename, extname } from 'node:path';
import { groupsOf } from '@bitten/comfy';
import type { PatchWorkflowDto, PlacementDto, SaveLayoutDto, WorkflowDetailDto } from '@bitten/contracts';
import {
  applyPlacement,
  applyWidgetValues,
  arrange,
  type ComfyPort,
  layoutOf,
  makesPicture,
  type NodeLocale,
  optionsOf,
  readWorkflowFile,
  relinkGraph,
  specialsOf,
  type WorkflowReading,
} from '@bitten/domain';
import type { EngineSource } from './engine-registry.ts';
import { HttpError, messageOf } from './errors.ts';
import { linksOf } from './model-links.ts';
import type { Store } from './store.ts';
import {
  folderOf,
  isExistsError,
  joinPath,
  moveWorkflow,
  openWorkflowFile,
  parseWorkflowId,
  readRaw,
  rethrowIfExists,
} from './workflow-files.ts';
import { localizeLabels, localizeLayout, termsOf } from './workflow-names.ts';
import { readWith } from './workflow-reading.ts';

interface Deps {
  engines: EngineSource;
  store: Store;
  /** 화면 언어(노드 이름 번역). 없으면 번역 없이 ComfyUI 원래 이름. */
  lang?: string;
}

/** 엔진·브라우저에 닿지 못해 읽지 못한 워크플로. */
/** 화면 언어를 모르면 번역 없이 ComfyUI 원래 이름. */
const NO_LOCALE: NodeLocale = { nodes: {}, types: {} };
const UNREAD = { notes: [], widgets: {}, shape: [], special: [] };

/** values: 이번에 고른 값. 입력 칸 구성이 바뀌는 값이 있으면 그 모양으로 보인다(WF-002). */
export async function getWorkflowDetail(
  deps: Pick<Deps, 'engines'> & Partial<Pick<Deps, 'store'>> & Pick<Deps, 'lang'>,
  id: string,
  values: Readonly<Record<string, unknown>> = {},
): Promise<WorkflowDetailDto> {
  const { engine, path, raw, modified } = await openWorkflowFile(deps.engines, id);
  const [read, locale] = await Promise.all([
    readWith(engine, raw, values).then(
      (r) => r.reading,
      (err: unknown): WorkflowReading => ({ ...UNREAD, blocked: messageOf(err) }),
    ),
    deps.lang ? engine.nodeLocale(deps.lang) : Promise.resolve(NO_LOCALE),
  ]);
  const plain = layoutOf(raw, read.widgets);
  const layout = plain && localizeLayout(plain, locale);
  const terms = termsOf(layout, locale);
  const base = {
    id,
    name: basename(path, extname(path)),
    engine: engine.id,
    path,
    modified,
    ...(layout ? { layout } : {}),
    ...(terms ? { terms } : {}),
    ...(engine.url ? { editor: engine.url } : {}),
  };
  // 실행 변환이 막혀도(엔진에 없는 노드 등) 지도는 보여 주고 까닭을 알린다.
  if (!read.prompt)
    return {
      ...base,
      blocked: read.blocked ?? '실행 형식으로 읽을 수 없는 워크플로',
      nodes: layout?.nodes.length ?? 0,
      notes: [],
      groups: [],
      options: [],
      graph: {},
    };
  const { notes, choices = {}, shape } = read;
  // 이름: 서브그래프에 올린 칸은 ComfyUI 노드에 보이는 그 이름(positive_prompt 등) → 엔진 번역 → 노드 정의 display_name.
  const labels = promotedLabels(read.widgets, localizeLabels(read.labels ?? {}, read.prompt, locale));
  const prompt = relinkGraph(read.prompt, deps.store ? linksOf(deps.store, engine.id) : {}, choices);
  const special = specialsOf(prompt, read.special);
  return {
    ...base,
    nodes: Object.keys(prompt).length,
    notes: [...notes],
    groups: groupsOf(prompt),
    ...(shape.length ? { shape: [...shape] } : {}),
    ...(special.length ? { special } : {}),
    options: optionsOf(prompt, { combos: choices, except: read.special, uploads: read.uploads }).map((o) => {
      const list = choices[o.key];
      const meta = labels[`${o.node}.${o.key.slice(o.node.length + 1).split('#')[0]}`];
      return {
        ...o,
        type: prompt[o.node]?.class_type ?? '',
        ...(meta?.label ? { label: meta.label } : {}),
        ...(meta?.hint ? { hint: meta.hint } : {}),
        ...(list ? { choices: [...list] } : {}),
      };
    }),
    picture: makesPicture(prompt),
    graph: prompt as Record<string, unknown>,
  };
}

export async function importWorkflow(
  deps: Pick<Deps, 'engines'> & Pick<Deps, 'lang'>,
  input: { name: string; bytes: Uint8Array; engine?: string },
): Promise<WorkflowDetailDto> {
  const parsed = readWorkflowFile(input.name, input.bytes);
  const data = parsed?.workflow ?? parsed?.prompt;
  if (!data) throw new HttpError(400, 'no workflow', 'request.invalid');

  let chosen: ComfyPort | undefined;
  if (input.engine) {
    chosen = deps.engines.get(input.engine);
    if (!chosen) throw new HttpError(404, `engine not found: ${input.engine}`, 'request.invalid');
  } else {
    const statuses = await Promise.all(
      deps.engines
        .list()
        .map(async (e) => ({ engine: e, up: (await e.health().catch(() => undefined))?.state === 'up' })),
    );
    chosen = statuses.find((s) => s.up)?.engine;
    if (!chosen) throw new HttpError(503, 'no engine available', 'engine.unreachable');
  }

  const base = basename(input.name, extname(input.name));
  const path = `${base}.json`;
  try {
    await chosen.writeWorkflow(path, data, false);
  } catch (err) {
    rethrowIfExists(err, path);
    throw err;
  }
  return getWorkflowDetail(deps, `${chosen.id}:${path}`);
}

export async function patchWorkflow(deps: Deps, id: string, dto: PatchWorkflowDto): Promise<WorkflowDetailDto> {
  return getWorkflowDetail(deps, await moveWorkflow(deps, id, dto));
}

/** 아직 없는 첫 복사본 경로(최대 50번째까지). 없으면 undefined. */
function freeCopyPath(dir: string, base: string, existing: ReadonlySet<string>): string | undefined {
  for (let n = 1; n <= 50; n++) {
    const candidate = joinPath(dir, `${n === 1 ? base : `${base} ${n}`}.json`);
    if (!existing.has(candidate)) return candidate;
  }
  return undefined;
}

/** 같은 폴더에 '<이름> 복사본', 있으면 '<이름> 복사본 2'… 로 원본 파일을 그대로 복제한다. */
export async function duplicateWorkflow(
  deps: Pick<Deps, 'engines'> & Pick<Deps, 'lang'>,
  id: string,
): Promise<WorkflowDetailDto> {
  const { engine, path } = parseWorkflowId(deps.engines, id);
  const raw = await readRaw(engine, path, id);
  const dir = folderOf(path);
  const base = `${basename(path, extname(path))} 복사본`;
  const existing = new Set((await engine.workflowFiles()).map((f) => f.path));
  for (let attempt = 0; attempt < 3; attempt++) {
    const to = freeCopyPath(dir, base, existing);
    if (!to) break;
    try {
      await engine.writeWorkflow(to, raw, false);
      return getWorkflowDetail(deps, `${engine.id}:${to}`);
    } catch (err) {
      if (!isExistsError(err)) throw err;
      existing.add(to);
    }
  }
  throw new HttpError(409, `too many copies: ${path}`, 'workflow.exists');
}

/** WF-003 자동 정리 제안(파일은 그대로). UI 형식이 아니면 400. */
export async function arrangeWorkflow(deps: Pick<Deps, 'engines'>, id: string): Promise<PlacementDto> {
  const { engine, path } = parseWorkflowId(deps.engines, id);
  const layout = layoutOf(await readRaw(engine, path, id));
  if (!layout)
    throw new HttpError(400, 'not a ComfyUI editor workflow', 'workflow.unreadable', {
      reason: 'not a ComfyUI editor workflow',
    });
  return arrange(layout);
}

/**
 * WF-003 편집 저장: 노드 위치·묶음 상자와 기본값(widgets_values)만 바꿔 원본 파일에 쓴다. 쓰기 전 원본을 `<경로>.bak`에 남긴다(목록에는 .json만 보인다).
 * 연 뒤 파일이 바뀌었으면(ComfyUI에서 저장) 409로 멈춘다.
 */
export async function saveWorkflowLayout(
  deps: Pick<Deps, 'engines'> & Pick<Deps, 'lang'>,
  id: string,
  dto: SaveLayoutDto,
): Promise<WorkflowDetailDto> {
  const { engine, path, raw, modified } = await openWorkflowFile(deps.engines, id);
  if (modified !== dto.modified) throw new HttpError(409, 'workflow changed since it was opened', 'workflow.changed');
  // 기본값은 ComfyUI 화면이 직렬화한 widgets_values를 그대로 넣는다(위젯 순서·숨은 칸을 손으로 맞추지 않음).
  const defaults = dto.values && Object.keys(dto.values).length ? await engine.widgetValues(raw, dto.values) : {};
  await engine.writeWorkflow(`${path}.bak`, raw, true);
  await engine.writeWorkflow(path, applyPlacement(applyWidgetValues(raw, defaults), dto.placement), true);
  return getWorkflowDetail(deps, id);
}

/** 서브그래프 상자에 올린 칸의 이름: 키 `<안쪽 노드>.<입력>` → 바깥에 보이는 이름. O(위젯). */
export function promotedLabels(
  widgets: WorkflowReading['widgets'],
  base: NonNullable<WorkflowReading['labels']>,
): NonNullable<WorkflowReading['labels']> {
  const out = { ...base };
  for (const n of Object.values(widgets ?? {}))
    for (const w of n.widgets) {
      const key = `${w.from}.${w.name}`;
      if (w.from && w.label) out[key] = { ...base[key], label: w.label };
    }
  return out;
}
