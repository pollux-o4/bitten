import {
  CreateCustomDto,
  CreateWorkflowFolderDto,
  PatchCustomDto,
  PatchWorkflowDto,
  PatchWorkflowFolderDto,
  RemoveWorkflowFolderDto,
  RunDto,
  SaveLayoutDto,
} from '@bitten/contracts';
import { MAX_WORKFLOW, parseDto, type Route, readBytes, readJson, route } from '../http/route.ts';
import { HttpError } from '../jobs.ts';
import {
  createWorkflowFolder,
  listWorkflows,
  removeWorkflow,
  removeWorkflowFolder,
  renameWorkflowFolder,
} from '../workflow-files.ts';
import { createCustom, patchCustom, removeCustom, runCustom, runWorkflow } from '../workflow-run.ts';
import {
  arrangeWorkflow,
  duplicateWorkflow,
  getWorkflowDetail,
  importWorkflow,
  patchWorkflow,
  saveWorkflowLayout,
} from '../workflows.ts';

export const workflowsRoutes: Route[] = [
  route('GET', '/api/workflows', async ({ deps }) => ({ json: await listWorkflows(deps) })),
  route('POST', '/api/workflows/import', async ({ deps, req }) => {
    const q = new URL(req.url ?? '', 'http://localhost').searchParams;
    const name = q.get('name');
    if (!name) throw new HttpError(400, 'name required');
    const engine = q.get('engine') ?? undefined;
    const bytes = await readBytes(req, MAX_WORKFLOW);
    return { json: await importWorkflow(deps, { name, bytes, ...(engine ? { engine } : {}) }) };
  }),
  route('GET', '/api/workflows/:workflowId', async ({ deps, params }) => ({
    json: await getWorkflowDetail(deps, params.workflowId ?? ''),
  })),
  route('PATCH', '/api/workflows/:workflowId', async ({ deps, params, req }) => ({
    json: await patchWorkflow(deps, params.workflowId ?? '', parseDto(PatchWorkflowDto, await readJson(req))),
  })),
  route('DELETE', '/api/workflows/:workflowId', async ({ deps, params }) => {
    await removeWorkflow(deps, params.workflowId ?? '');
    return { status: 204 };
  }),
  route('POST', '/api/workflow-folders', async ({ deps, req }) => {
    await createWorkflowFolder(deps, parseDto(CreateWorkflowFolderDto, await readJson(req)));
    return { status: 204 };
  }),
  route('PATCH', '/api/workflow-folders', async ({ deps, req }) => {
    await renameWorkflowFolder(deps, parseDto(PatchWorkflowFolderDto, await readJson(req)));
    return { status: 204 };
  }),
  route('DELETE', '/api/workflow-folders', async ({ deps, url }) => {
    await removeWorkflowFolder(deps, parseDto(RemoveWorkflowFolderDto, { path: url.searchParams.get('path') }).path);
    return { status: 204 };
  }),
  route('POST', '/api/workflows/:workflowId/duplicate', async ({ deps, params }) => ({
    json: await duplicateWorkflow(deps, params.workflowId ?? ''),
  })),
  route('GET', '/api/workflows/:workflowId/arrange', async ({ deps, params }) => ({
    json: await arrangeWorkflow(deps, params.workflowId ?? ''),
  })),
  route('PUT', '/api/workflows/:workflowId/layout', async ({ deps, params, req }) => ({
    json: await saveWorkflowLayout(deps, params.workflowId ?? '', parseDto(SaveLayoutDto, await readJson(req))),
  })),
  route('POST', '/api/workflows/:workflowId/run', async ({ deps, params, req }) => ({
    json: await runWorkflow(deps, params.workflowId ?? '', parseDto(RunDto, await readJson(req))),
  })),

  route('GET', '/api/customs', ({ deps }) => ({ json: deps.store.customs.list() })),
  route('POST', '/api/customs', async ({ deps, req }) => ({
    json: await createCustom(deps, parseDto(CreateCustomDto, await readJson(req))),
  })),
  route('PATCH', '/api/customs/:id', async ({ deps, params, req }) => ({
    json: await patchCustom(deps, params.id ?? '', parseDto(PatchCustomDto, await readJson(req))),
  })),
  route('DELETE', '/api/customs/:id', ({ deps, params }) => {
    removeCustom(deps.store, params.id ?? '');
    return { status: 204 };
  }),
  route('POST', '/api/customs/:id/run', async ({ deps, params, req }) => ({
    json: await runCustom(deps, params.id ?? '', parseDto(RunDto, await readJson(req))),
  })),
];
