import type { IncomingMessage } from 'node:http';
import {
  API,
  CreateCustomDto,
  CreateWorkflowFolderDto,
  PatchCustomDto,
  PatchWorkflowDto,
  PatchWorkflowFolderDto,
  RemoveWorkflowFolderDto,
  RunDto,
  SaveLayoutDto,
  WorkflowActDto,
  WorkflowOptionsDto,
} from '@bitten/contracts';
import { createCustom, patchCustom, removeCustom } from '../customs.ts';
import { HttpError } from '../errors.ts';
import { MAX_WORKFLOW, parseDto, type Route, readBytes, readJson, route } from '../http/route.ts';
import { actOnWorkflow } from '../workflow-act.ts';
import {
  createWorkflowFolder,
  listWorkflows,
  removeWorkflow,
  removeWorkflowFolder,
  renameWorkflowFolder,
} from '../workflow-files.ts';
import { runCustom, runWorkflow } from '../workflow-run.ts';
import {
  arrangeWorkflow,
  duplicateWorkflow,
  getWorkflowDetail,
  importWorkflow,
  patchWorkflow,
  saveWorkflowLayout,
} from '../workflows.ts';

/** 화면 언어(Accept-Language 첫 언어): 노드 이름을 엔진 번역의 이 언어로 고른다(WF-002 이름). */
function withLang<D extends object>(deps: D, req: IncomingMessage): D & { lang?: string } {
  const lang = req.headers['accept-language']?.split(/[,;]/)[0]?.trim();
  return lang ? { ...deps, lang } : deps;
}

export const workflowsRoutes: Route[] = [
  route('GET', API.workflows, async ({ deps }) => {
    const list = await listWorkflows(deps);
    // 목록을 본 사람은 곧 하나를 연다: 처음 열어도 바로 뜨게 뒤에서 읽어 둔다.
    deps.warmWorkflows(list.map((w) => w.id));
    return { json: list };
  }),
  route('POST', API.workflowImport, async ({ deps, req }) => {
    const q = new URL(req.url ?? '', 'http://localhost').searchParams;
    const name = q.get('name');
    if (!name) throw new HttpError(400, 'name required', 'request.invalid');
    const engine = q.get('engine') ?? undefined;
    const bytes = await readBytes(req, MAX_WORKFLOW);
    return { json: await importWorkflow(withLang(deps, req), { name, bytes, ...(engine ? { engine } : {}) }) };
  }),
  route('GET', API.workflow, async ({ deps, params, req }) => ({
    json: await getWorkflowDetail(withLang(deps, req), params.workflowId ?? ''),
  })),
  route('PATCH', API.workflow, async ({ deps, params, req }) => ({
    json: await patchWorkflow(
      withLang(deps, req),
      params.workflowId ?? '',
      parseDto(PatchWorkflowDto, await readJson(req)),
    ),
  })),
  route('DELETE', API.workflow, async ({ deps, params }) => {
    await removeWorkflow(deps, params.workflowId ?? '');
    return { status: 204 };
  }),
  route('POST', API.workflowFolders, async ({ deps, req }) => {
    await createWorkflowFolder(deps, parseDto(CreateWorkflowFolderDto, await readJson(req)));
    return { status: 204 };
  }),
  route('PATCH', API.workflowFolders, async ({ deps, req }) => {
    await renameWorkflowFolder(deps, parseDto(PatchWorkflowFolderDto, await readJson(req)));
    return { status: 204 };
  }),
  route('DELETE', API.workflowFolders, async ({ deps, url }) => {
    await removeWorkflowFolder(deps, parseDto(RemoveWorkflowFolderDto, { path: url.searchParams.get('path') }).path);
    return { status: 204 };
  }),
  route('POST', API.workflowDuplicate, async ({ deps, params, req }) => ({
    json: await duplicateWorkflow(withLang(deps, req), params.workflowId ?? ''),
  })),
  route('GET', API.workflowArrange, async ({ deps, params }) => ({
    json: await arrangeWorkflow(deps, params.workflowId ?? ''),
  })),
  route('PUT', API.workflowLayout, async ({ deps, params, req }) => ({
    json: await saveWorkflowLayout(
      withLang(deps, req),
      params.workflowId ?? '',
      parseDto(SaveLayoutDto, await readJson(req)),
    ),
  })),
  route('POST', API.workflowOptions, async ({ deps, params, req }) => ({
    json: await getWorkflowDetail(
      withLang(deps, req),
      params.workflowId ?? '',
      parseDto(WorkflowOptionsDto, await readJson(req)).values,
    ),
  })),
  route('POST', API.workflowAct, async ({ deps, params, req }) => ({
    json: await actOnWorkflow(
      withLang(deps, req),
      params.workflowId ?? '',
      parseDto(WorkflowActDto, await readJson(req)),
    ),
  })),
  route('POST', API.workflowRun, async ({ deps, plan, params, req }) => ({
    json: await runWorkflow(deps, params.workflowId ?? '', parseDto(RunDto, await readJson(req)), plan.require),
  })),

  route('GET', API.customs, ({ deps }) => ({ json: deps.store.customs.list() })),
  route('POST', API.customs, async ({ deps, req }) => ({
    json: await createCustom(deps, parseDto(CreateCustomDto, await readJson(req))),
  })),
  route('PATCH', API.custom, async ({ deps, params, req }) => ({
    json: await patchCustom(deps, params.id ?? '', parseDto(PatchCustomDto, await readJson(req))),
  })),
  route('DELETE', API.custom, ({ deps, params }) => {
    removeCustom(deps.store, params.id ?? '');
    return { status: 204 };
  }),
  route('POST', API.customRun, async ({ deps, plan, params, req }) => ({
    json: await runCustom(deps, params.id ?? '', parseDto(RunDto, await readJson(req)), plan.require),
  })),
];
