// WF-002 · WF-003: 워크플로 내용 — 상세 보기·가져오기·복제·배치.
import { basename, extname } from 'node:path';
import { groupsOf, type NodeTerm, nodeTerm } from '@bitten/comfy';
import type { PatchWorkflowDto, PlacementDto, SaveLayoutDto, WorkflowDetailDto } from '@bitten/contracts';
import {
  applyPlacement,
  arrange,
  type ComfyPort,
  layoutOf,
  optionsOf,
  readWorkflowFile,
  relinkGraph,
  type WorkflowLayout,
} from '@bitten/domain';
import type { EngineSource } from './engine-registry.ts';
import { HttpError } from './errors.ts';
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

interface Deps {
  engines: EngineSource;
  store: Store;
}

export async function getWorkflowDetail(
  deps: Pick<Deps, 'engines'> & Partial<Pick<Deps, 'store'>>,
  id: string,
): Promise<WorkflowDetailDto> {
  const { engine, path, raw, modified } = await openWorkflowFile(deps.engines, id);
  const [converted, widgets] = await Promise.all([
    engine.toPrompt(raw).then(
      (r) => ({ ok: true as const, ...r }),
      (err: unknown) => ({ ok: false as const, reason: err instanceof Error ? err.message : String(err) }),
    ),
    engine.describe(raw).catch(() => ({})),
  ]);
  const layout = layoutOf(raw, widgets);
  const terms = termsOf(layout);
  const base = {
    id,
    name: basename(path, extname(path)),
    engine: engine.id,
    path,
    modified,
    ...(layout ? { layout } : {}),
    ...(terms ? { terms } : {}),
  };
  // 실행 변환이 막혀도(엔진에 없는 노드 등) 지도는 보여 주고 까닭을 알린다.
  if (!converted.ok)
    return {
      ...base,
      blocked: converted.reason,
      nodes: layout?.nodes.length ?? 0,
      notes: [],
      groups: [],
      options: [],
      graph: {},
    };
  const { notes, choices = {} } = converted;
  const prompt = relinkGraph(converted.prompt, deps.store ? linksOf(deps.store, engine.id) : {}, choices);
  return {
    ...base,
    nodes: Object.keys(prompt).length,
    notes: [...notes],
    groups: groupsOf(prompt),
    options: optionsOf(prompt).map((o) => {
      const list = choices[o.key];
      return { ...o, type: prompt[o.node]?.class_type ?? '', ...(list ? { choices: [...list] } : {}) };
    }),
    graph: prompt as Record<string, unknown>,
  };
}

export async function importWorkflow(
  deps: Pick<Deps, 'engines'>,
  input: { name: string; bytes: Uint8Array; engine?: string },
): Promise<WorkflowDetailDto> {
  const parsed = readWorkflowFile(input.name, input.bytes);
  const data = parsed?.workflow ?? parsed?.prompt;
  if (!data) throw new HttpError(400, 'no workflow');

  let chosen: ComfyPort | undefined;
  if (input.engine) {
    chosen = deps.engines.get(input.engine);
    if (!chosen) throw new HttpError(404, `engine not found: ${input.engine}`);
  } else {
    const statuses = await Promise.all(
      deps.engines
        .list()
        .map(async (e) => ({ engine: e, up: (await e.health().catch(() => undefined))?.state === 'up' })),
    );
    chosen = statuses.find((s) => s.up)?.engine;
    if (!chosen) throw new HttpError(503, 'no engine available');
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

/** 같은 폴더에 '<이름> 복사본', 있으면 '<이름> 복사본 2'… 로 원본 파일을 그대로 복제한다. */
export async function duplicateWorkflow(deps: Pick<Deps, 'engines'>, id: string): Promise<WorkflowDetailDto> {
  const { engine, path } = parseWorkflowId(deps.engines, id);
  const raw = await readRaw(engine, path, id);
  const dir = folderOf(path);
  const base = `${basename(path, extname(path))} 복사본`;
  const existing = new Set((await engine.workflowFiles()).map((f) => f.path));
  for (let attempt = 0; attempt < 3; attempt++) {
    let to: string | undefined;
    for (let n = 1; n <= 50; n++) {
      const candidate = joinPath(dir, `${n === 1 ? base : `${base} ${n}`}.json`);
      if (!existing.has(candidate)) {
        to = candidate;
        break;
      }
    }
    if (!to) break;
    try {
      await engine.writeWorkflow(to, raw, false);
      return getWorkflowDetail(deps, `${engine.id}:${to}`);
    } catch (err) {
      if (!isExistsError(err)) throw err;
      existing.add(to);
    }
  }
  throw new HttpError(409, `too many copies: ${path}`);
}

/** WF-003 자동 정리 제안(파일은 그대로). UI 형식이 아니면 400. */
export async function arrangeWorkflow(deps: Pick<Deps, 'engines'>, id: string): Promise<PlacementDto> {
  const { engine, path } = parseWorkflowId(deps.engines, id);
  const layout = layoutOf(await readRaw(engine, path, id));
  if (!layout) throw new HttpError(400, 'not a ComfyUI editor workflow');
  return arrange(layout);
}

/**
 * WF-003 배치 저장: 노드 위치·묶음 상자만 바꿔 원본 파일에 쓴다. 쓰기 전 원본을 `<경로>.bak`에 남긴다(목록에는 .json만 보인다).
 * 연 뒤 파일이 바뀌었으면(ComfyUI에서 저장) 409로 멈춘다.
 */
export async function saveWorkflowLayout(
  deps: Pick<Deps, 'engines'>,
  id: string,
  dto: SaveLayoutDto,
): Promise<WorkflowDetailDto> {
  const { engine, path, raw, modified } = await openWorkflowFile(deps.engines, id);
  if (modified !== dto.modified) throw new HttpError(409, 'workflow changed since it was opened');
  await engine.writeWorkflow(`${path}.bak`, raw, true);
  await engine.writeWorkflow(path, applyPlacement(raw, dto.placement), true);
  return getWorkflowDetail(deps, id);
}

/** 지도(서브그래프 안쪽 포함)에 나오는 노드 type의 용어집 항목. 하나도 없으면 undefined. */
function termsOf(layout: WorkflowLayout | undefined): Record<string, NodeTerm> | undefined {
  if (!layout) return undefined;
  const out: Record<string, NodeTerm> = {};
  for (const n of [layout.nodes, ...Object.values(layout.subgraphs ?? {}).map((x) => x.nodes)].flat()) {
    const t = nodeTerm(n.type);
    if (t) out[n.type] = t;
  }
  return Object.keys(out).length ? out : undefined;
}
