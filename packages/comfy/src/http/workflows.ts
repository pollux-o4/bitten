// WF-002: 엔진 workflows/ 폴더의 파일과 워크플로 읽기.
import { type ApiGraph, type ComfyPort, isApiGraph, type WorkflowFile, type WorkflowReading } from '@bitten/domain';
import { choicesOf, labelsOf } from '../choices.ts';
import type { FrontendReader } from '../frontend/reader.ts';
import { nodesVersion } from '../nodes-version.ts';
import type { ObjectInfo } from '../object-info.ts';
import { type ComfyClient, httpError, jsonBody } from './client.ts';

type WorkflowsPort = Pick<
  ComfyPort,
  'workflowFiles' | 'readWorkflow' | 'writeWorkflow' | 'moveWorkflow' | 'removeWorkflow' | 'interpret' | 'widgetValues'
>;

const fileUrl = (path: string) => `/api/userdata/${encodeURIComponent(`workflows/${path}`)}`;

/** 노드 정의를 다시 묻는 간격: 설치·삭제된 노드는 간격이 지난 뒤 첫 읽기가 뒤에서 받아 그다음 읽기부터 반영된다. */
const INFO_MS = 30_000;

export function createWorkflows(client: ComfyClient, baseUrl: string, reader?: FrontendReader): WorkflowsPort {
  type Definitions = { info: ObjectInfo; version: string };
  let known: { at: number; value: Definitions } | undefined;
  let loading: Promise<Definitions> | undefined;
  /** 한 번에 하나만 묻는다. 실패는 기억하지 않는다: 잠깐 꺼진 엔진 때문에 계속 막히지 않게. */
  function refresh(): Promise<Definitions> {
    loading ??= Promise.all([
      client.json<ObjectInfo>('/object_info'),
      client.json<unknown>('/extensions').catch(() => undefined),
      client.json<{ system?: Record<string, unknown> }>('/system_stats').catch(() => undefined),
    ])
      .then(async ([info, extensions, stats]) => {
        const value = {
          info,
          version: await nodesVersion(info, [
            extensions,
            stats?.system?.comfyui_version,
            stats?.system?.required_frontend_version,
          ]),
        };
        known = { at: Date.now(), value };
        return value;
      })
      .finally(() => {
        loading = undefined;
      });
    return loading;
  }
  /**
   * 엔진의 노드 정의와 그 판(stale-while-revalidate). 받아 둔 것이 있으면 늘 바로 돌려주고,
   * 간격이 지났으면 뒤에서 다시 묻는다: 수 MB인 /object_info를 기다리느라 워크플로 열기가 멈추지 않게.
   */
  function definitions(): Promise<Definitions> {
    if (!known) return refresh();
    if (Date.now() - known.at >= INFO_MS) refresh().catch(() => undefined);
    return Promise.resolve(known.value);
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

    async interpret(wf, values = {}): Promise<WorkflowReading> {
      if (isApiGraph(wf)) {
        const prompt = wf as ApiGraph;
        const defs = await definitions().catch(() => undefined);
        const base = { prompt, notes: [], widgets: {}, shape: [], special: [] };
        return defs ? { ...base, choices: choicesOf(prompt, defs.info), labels: labelsOf(prompt, defs.info) } : base;
      }
      if (!reader) throw new Error('workflow reader not configured');
      const { info, version } = await definitions();
      const reading = await reader.read({ url: baseUrl, version, workflow: wf, values });
      // 선택지(모델·입력 파일 목록)는 자주 바뀌므로 읽은 결과와 따로 늘 새로 붙인다.
      return reading.prompt
        ? { ...reading, choices: choicesOf(reading.prompt, info), labels: labelsOf(reading.prompt, info) }
        : reading;
    },

    async widgetValues(wf, values) {
      if (!reader?.widgetValues) throw new Error('workflow reader not configured');
      const { version } = await definitions();
      return reader.widgetValues({ url: baseUrl, version, workflow: wf, values });
    },
  };
}
