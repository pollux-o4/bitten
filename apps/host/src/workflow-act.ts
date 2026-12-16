// WF-004 · ADR-0033: 확장 단추·대화창. 엔진 화면이 한 일을 상세·값·층으로 돌려준다.
import type { WorkflowActDto, WorkflowActResultDto } from '@bitten/contracts';
import type { SurfaceOutcome } from '@bitten/domain';
import { HttpError } from './errors.ts';
import { openWorkflowFile } from './workflow-files.ts';
import { withoutSecrets } from './workflow-secret.ts';
import { getWorkflowDetail } from './workflows.ts';

type Deps = Parameters<typeof getWorkflowDetail>[0];

export async function actOnWorkflow(deps: Deps, id: string, dto: WorkflowActDto): Promise<WorkflowActResultDto> {
  const { engine, raw } = await openWorkflowFile(deps.engines, id);
  if (!engine.act || !engine.interact) throw new HttpError(501, 'extension actions unavailable', 'engine.unreachable');
  const out: SurfaceOutcome =
    'action' in dto ? await engine.act(raw, dto.values, dto.action) : await engine.interact(dto.event);
  const values = { ...dto.values, ...out.values };
  const detail = await getWorkflowDetail(deps, id, values, out);
  return {
    detail,
    values: withoutSecrets(out.values),
    layers: out.layers as WorkflowActResultDto['layers'],
    notices: [...out.notices],
    ...(out.error ? { error: out.error } : {}),
    ...(out.gone ? { gone: true as const } : {}),
  };
}
