// WF-002: 엔진 workflows/ 폴더의 파일과 실행 그래프 변환.
import { type ApiGraph, type ComfyPort, isApiGraph, type WorkflowFile } from '@bitten/domain';
import { choicesOf } from '../choices.ts';
import type { ObjectInfo } from '../object-info.ts';
import { toPrompt as buildPrompt } from '../prompt.ts';
import type { UiWorkflow } from '../ui-workflow.ts';
import { nodeWidgets } from '../widgets.ts';
import { type ComfyClient, httpError, jsonBody } from './client.ts';

type WorkflowsPort = Pick<
  ComfyPort,
  'workflowFiles' | 'readWorkflow' | 'writeWorkflow' | 'moveWorkflow' | 'removeWorkflow' | 'toPrompt' | 'describe'
>;

const fileUrl = (path: string) => `/api/userdata/${encodeURIComponent(`workflows/${path}`)}`;

export function createWorkflows(client: ComfyClient): WorkflowsPort {
  let cached: Promise<ObjectInfo> | undefined;
  /** 노드 정의는 한 번만 받는다. 실패는 기억하지 않는다: 잠깐 꺼진 엔진 때문에 변환이 계속 막히지 않게. */
  function objectInfo(): Promise<ObjectInfo> {
    if (!cached) {
      const loading = client.json<ObjectInfo>('/object_info');
      cached = loading;
      loading.catch(() => {
        if (cached === loading) cached = undefined;
      });
    }
    return cached;
  }
  /** 같은 이름이 있으면 'exists'로 알린다. */
  async function write(path: string, init: RequestInit): Promise<void> {
    const res = await client.request(path, init);
    if (res.status === 409) throw new Error('exists');
    if (!res.ok) throw httpError(res, path);
  }

  return {
    async workflowFiles(): Promise<readonly WorkflowFile[]> {
      const path = '/api/userdata?dir=workflows&recurse=true&full_info=true';
      const res = await client.request(path);
      if (res.status === 404) return [];
      if (!res.ok) throw httpError(res, path);
      return (await res.json()) as WorkflowFile[];
    },

    readWorkflow: (path) => client.json(fileUrl(path)),

    writeWorkflow: (path, data, overwrite) => write(`${fileUrl(path)}?overwrite=${overwrite}`, jsonBody(data)),

    moveWorkflow: (from, to) =>
      write(`${fileUrl(from)}/move/${encodeURIComponent(`workflows/${to}`)}?overwrite=false`, { method: 'POST' }),

    async removeWorkflow(path) {
      await client.ok(fileUrl(path), { method: 'DELETE' });
    },

    async toPrompt(wf: unknown) {
      if (isApiGraph(wf)) {
        const prompt = wf as ApiGraph;
        const info = await objectInfo().catch(() => undefined);
        return { prompt, notes: [], ...(info ? { choices: choicesOf(prompt, info) } : {}) };
      }
      const info = await objectInfo();
      const res = buildPrompt(wf as UiWorkflow, info);
      return { ...res, choices: choicesOf(res.prompt, info) };
    },

    async describe(wf: unknown) {
      if (isApiGraph(wf)) return {};
      return nodeWidgets(wf as UiWorkflow, await objectInfo());
    },
  };
}
