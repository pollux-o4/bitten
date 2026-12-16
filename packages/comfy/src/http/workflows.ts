// WF-002
import { type ApiGraph, type ComfyPort, isApiGraph, type WorkflowFile, type WorkflowReading } from '@bitten/domain';
import { choicesOf, labelsOf, withLive } from '../choices.ts';
import type { FrontendReader } from '../frontend/reader.ts';
import { nodesVersion } from '../nodes-version.ts';
import type { ObjectInfo } from '../object-info.ts';
import { type ComfyClient, httpError, jsonBody } from './client.ts';
import { createGeneration } from './generation.ts';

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

/** 노드 정의를 다시 묻는 간격: /object_info 호출은 ComfyUI의 전체 자산(models·input·output) 스캔을 유발하므로 10분으로 제한한다. */
const INFO_MS = 10 * 60_000;

export function createWorkflows(
  client: ComfyClient,
  baseUrl: string,
  reader?: FrontendReader,
  generation: () => Promise<string> = createGeneration(client),
): WorkflowsPort {
  type Definitions = { info: ObjectInfo; version: string; generation: string };
  let known: { at: number; value: Definitions } | undefined;
  let loading: Promise<Definitions> | undefined;
  /** 한 번에 하나만 묻는다. 실패는 기억하지 않는다: 잠깐 꺼진 엔진 때문에 계속 막히지 않게. */
  function refresh(): Promise<Definitions> {
    loading ??= Promise.all([
      client.json<ObjectInfo>('/object_info'),
      generation().catch(() => ''),
      client.json<{ system?: Record<string, unknown> }>('/system_stats').catch(() => undefined),
    ])
      .then(async ([info, gen, stats]) => {
        const value = {
          info,
          generation: gen,
          version: await nodesVersion(info, [
            gen,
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
   * stale-while-revalidate: 수 MB인 /object_info를 기다리느라 워크플로 열기가 멈추지 않게.
   * 다만 확장 JS·번역 판이 바뀌었으면 기다려서 새로 읽는다(엔진 재시작·확장 수정이 바로 보이게).
   */
  async function definitions(): Promise<Definitions> {
    if (!known) return refresh();
    const had = known;
    if (Date.now() - had.at >= INFO_MS) refresh().catch(() => undefined);
    const current = await generation().catch(() => had.value.generation);
    return current === had.value.generation ? had.value : refresh();
  }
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
