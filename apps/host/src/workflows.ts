// WF-002 · WF-003
import { basename, extname } from 'node:path';
import { groupsOf, withLive } from '@bitten/comfy';
import type { PatchWorkflowDto, PlacementDto, SaveLayoutDto, WorkflowDetailDto } from '@bitten/contracts';
import {
  applyPlacement,
  applyWidgetValues,
  arrange,
  type ComfyPort,
  groupSwitches,
  layoutOf,
  type NodeLocale,
  optionsOf,
  readWorkflowFile,
  relinkGraph,
  type SurfaceOutcome,
  specialsOf,
  type WorkflowReading,
} from '@bitten/domain';
import type { EngineSource } from './engine-registry.ts';
import { HttpError, messageOf } from './errors.ts';
import { memberBlock } from './member-output.ts';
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
import { redactDetail } from './workflow-secret.ts';

interface Deps {
  engines: EngineSource;
  store: Store;
  lang?: string;
}

const NO_LOCALE: NodeLocale = { nodes: {}, types: {} };
const UNREAD = { notes: [], widgets: {}, shape: [], special: [] };

/** WF-004: 확장 단추·대화창이 화면에 남긴 것(단추 이름이 든 위젯 줄·채운 콤보 목록). */
type Live = Pick<SurfaceOutcome, 'widgets' | 'combos'>;

function withSurface(read: WorkflowReading, live: Live): WorkflowReading {
  if (!read.prompt) return read;
  return {
    ...read,
    widgets: { ...read.widgets, ...live.widgets },
    choices: withLive({ ...(read.choices as Record<string, string[]>) }, live.combos),
  };
}

type DetailDeps = Pick<Deps, 'engines'> & Partial<Pick<Deps, 'store'>> & Pick<Deps, 'lang'>;

/** SEC-001: 밖으로 나가는 상세는 모두 이 문을 지나 비밀 칸이 가려진다. */
export const getWorkflowDetail = async (
  deps: DetailDeps,
  id: string,
  values: Readonly<Record<string, unknown>> = {},
  live?: Live,
): Promise<WorkflowDetailDto> => redactDetail(await readDetail(deps, id, values, live));

async function readDetail(
  deps: DetailDeps,
  id: string,
  values: Readonly<Record<string, unknown>>,
  live?: Live,
): Promise<WorkflowDetailDto> {
  const { engine, path, raw, modified } = await openWorkflowFile(deps.engines, id);
  const [{ reading: stored, switches }, locale] = await Promise.all([
    readWith(engine, raw, values).then(
      (r) => ({ reading: r.reading, switches: groupSwitches(r.raw) }),
      (err: unknown) => ({ reading: { ...UNREAD, blocked: messageOf(err) } as WorkflowReading, switches: [] }),
    ),
    deps.lang ? engine.nodeLocale(deps.lang) : Promise.resolve(NO_LOCALE),
  ]);
  const read = live ? withSurface(stored, live) : stored;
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
  const labels = promotedLabels(read.widgets, localizeLabels(read.labels ?? {}, read.prompt, locale));
  const prompt = relinkGraph(read.prompt, deps.store ? linksOf(deps.store, engine.id) : {}, choices);
  const special = specialsOf(prompt, read.special);
  const block = await memberBlock(engine, prompt);
  return {
    ...base,
    nodes: Object.keys(prompt).length,
    notes: [...notes],
    groups: groupsOf(prompt),
    ...(shape.length ? { shape: [...shape] } : {}),
    ...(special.length ? { special } : {}),
    options: optionsOf(prompt, { combos: choices, except: read.special, uploads: read.uploads })
      .map((o) => {
        const list = choices[o.key];
        const meta = labels[`${o.node}.${o.key.slice(o.node.length + 1).split('#')[0]}`];
        return {
          ...o,
          type: prompt[o.node]?.class_type ?? '',
          ...(meta?.label ? { label: meta.label } : {}),
          ...(meta?.hint ? { hint: meta.hint } : {}),
          ...(list ? { choices: [...list] } : {}),
        };
      })
      .concat(switches),
    ...(block ? { memberBlock: block } : {}),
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

function freeCopyPath(dir: string, base: string, existing: ReadonlySet<string>): string | undefined {
  for (let n = 1; n <= 50; n++) {
    const candidate = joinPath(dir, `${n === 1 ? base : `${base} ${n}`}.json`);
    if (!existing.has(candidate)) return candidate;
  }
  return undefined;
}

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

export async function arrangeWorkflow(deps: Pick<Deps, 'engines'>, id: string): Promise<PlacementDto> {
  const { engine, path } = parseWorkflowId(deps.engines, id);
  const layout = layoutOf(await readRaw(engine, path, id));
  if (!layout)
    throw new HttpError(400, 'not a ComfyUI editor workflow', 'workflow.unreadable', {
      reason: 'not a ComfyUI editor workflow',
    });
  return arrange(layout);
}

export async function saveWorkflowLayout(
  deps: Pick<Deps, 'engines'> & Pick<Deps, 'lang'>,
  id: string,
  dto: SaveLayoutDto,
): Promise<WorkflowDetailDto> {
  const { engine, path, raw, modified } = await openWorkflowFile(deps.engines, id);
  if (modified !== dto.modified) throw new HttpError(409, 'workflow changed since it was opened', 'workflow.changed');
  // ComfyUI 화면이 직렬화한 widgets_values를 그대로 넣는다(수동 매핑 회피).
  const defaults = dto.values && Object.keys(dto.values).length ? await engine.widgetValues(raw, dto.values) : {};
  await engine.writeWorkflow(`${path}.bak`, raw, true);
  await engine.writeWorkflow(path, applyPlacement(applyWidgetValues(raw, defaults), dto.placement), true);
  return getWorkflowDetail(deps, id);
}

/**
 * WF-002 이름 우선순위: 화면이 읽은 위젯 label(상자 이름·실행 중 바뀐 이름) > 번역(localizeLabels) > 원래 이름.
 * 상자 위젯은 값의 주인(from) 자리에, 그 밖은 자기 자리에 붙는다. 설명(hint)은 번역 그대로다.
 */
export function promotedLabels(
  widgets: WorkflowReading['widgets'],
  base: NonNullable<WorkflowReading['labels']>,
): NonNullable<WorkflowReading['labels']> {
  const out = { ...base };
  for (const [id, n] of Object.entries(widgets ?? {}))
    for (const w of n.widgets) {
      const key = `${w.from ?? id}.${w.name}`;
      if (w.label) out[key] = { ...base[key], label: w.label };
    }
  return out;
}
