// WF-002
import { type ApiGraph, type ComfyPort, isApiGraph, type WorkflowFile, type WorkflowReading } from '@bitten/domain';
import { choicesOf, labelsOf, withLive } from '../choices.ts';
import type { FrontendReader } from '../frontend/reader.ts';
import { type ComfyClient, httpError, jsonBody } from './client.ts';
import { createEngineVersion, type EngineVersion } from './engine-version.ts';

type WorkflowsPort = Pick<
  ComfyPort,
  | 'workflowFiles'
  | 'readWorkflow'
  | 'writeWorkflow'
  | 'moveWorkflow'
  | 'removeWorkflow'
  | 'interpret'
  | 'widgetValues'
  | 'act'
  | 'interact'
>;

const fileUrl = (path: string) => `/api/userdata/${encodeURIComponent(`workflows/${path}`)}`;

export function createWorkflows(
  client: ComfyClient,
  baseUrl: string,
  reader?: FrontendReader,
  engine: EngineVersion = createEngineVersion(client),
): WorkflowsPort {
  const definitions = engine.definitions;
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
        ? {
            ...reading,
            choices: withLive(choicesOf(reading.prompt, info), reading.combos),
            labels: labelsOf(reading.prompt, info),
          }
        : reading;
    },

    async widgetValues(wf, values) {
      if (!reader?.widgetValues) throw new Error('workflow reader not configured');
      const { version } = await definitions();
      return reader.widgetValues({ url: baseUrl, version, workflow: wf, values });
    },

    async act(wf, values, action) {
      if (!reader?.act) throw new Error('workflow reader not configured');
      const { version } = await definitions();
      return reader.act({ url: baseUrl, version, workflow: wf, values }, action);
    },

    async interact(event) {
      if (!reader?.interact) throw new Error('workflow reader not configured');
      const { version } = await definitions();
      return reader.interact({ url: baseUrl, version }, event);
    },
  };
}
