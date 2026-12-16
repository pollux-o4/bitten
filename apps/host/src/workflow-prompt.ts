// WF-002: 워크플로 파일을 실행 형식으로 읽는 한 길. 실행(workflow-run)·커스텀 저장(customs)이 같이 지나 모델 연결이 빠지지 않는다.
import {
  type ApiGraph,
  bypassNodes,
  type ComfyPort,
  groupSwitches,
  inputAt,
  isGroupKey,
  optionPath,
  optionsOf,
  relinkGraph,
  splitGroupValues,
  topNodeIds,
  topNodeOf,
  type WorkflowOption,
  type WorkflowReading,
} from '@bitten/domain';
import { HttpError, messageOf } from './errors.ts';
import { linksOf } from './model-links.ts';
import type { Store } from './store.ts';
import { readRaw } from './workflow-files.ts';
import { readWith } from './workflow-reading.ts';

export interface Loaded {
  prompt: ApiGraph;
  /** bitten에서 고칠 수 있는 칸(묶음 스위치 포함). */
  options: readonly WorkflowOption[];
  /** 실행 그래프에 넣을 값: 입력 칸이 사라졌거나 건너뛴 노드의 값, 묶음 스위치는 뺐다. */
  values: Record<string, unknown>;
  /** 건너뛰어 이번 그래프에 없지만 알려진 칸인지(묶음을 꺼도 그 안 칸은 저장·노출할 수 있다). */
  skipped: (key: string) => boolean;
}

const unreadable = (reason = 'unknown') => new HttpError(422, reason, 'workflow.unreadable', { reason });

const read = (engine: ComfyPort, raw: unknown, values: Record<string, unknown>) =>
  readWith(engine, raw, values).catch((err: unknown) => {
    throw unreadable(messageOf(err));
  });

const isEmpty = (v: unknown) => v === null || v === undefined || v === '';

/** 값을 보내지 않았고 워크플로에도 그림이 없는 최상위 이미지 칸의 노드. */
function emptyImageNodes(reading: WorkflowReading, values: Record<string, unknown>): string[] {
  return (reading.uploads ?? [])
    .filter((k) => !k.includes(':') && isEmpty(values[k]) && isEmpty(inputAt(reading.prompt, k)))
    .map(topNodeOf);
}

/**
 * 실행 형식(WF-002). 실행·커스텀이 같은 길로 지나 모델 연결이 빠지지 않는다.
 * skipEmptyImages: 실행할 때만, 비어 있는 이미지 칸의 노드를 건너뛰어 다시 읽는다(넣어도 그만 안 넣어도 그만).
 */
export async function loadPrompt(
  store: Pick<Store, 'modelLinks'>,
  engine: ComfyPort,
  path: string,
  id: string,
  values: Record<string, unknown> = {},
  { skipEmptyImages = false } = {},
): Promise<Loaded> {
  const original = await readRaw(engine, path, id);
  let { reading, raw, dropped } = await read(engine, original, values);
  const switches = groupSwitches(raw);
  const empty = skipEmptyImages && reading.prompt ? emptyImageNodes(reading, values) : [];
  if (empty.length)
    ({ reading, raw, dropped } = await read(engine, bypassNodes(raw, empty), splitGroupValues(values).rest));
  // 묶음 스위치는 이미 raw에 얹었다: 다시 주면 켠 묶음이 방금 건너뛴 빈 이미지 노드를 되살린다.
  if (!reading.prompt) throw unreadable(reading.blocked);
  const prompt = relinkGraph(reading.prompt, linksOf(store, engine.id), reading.choices);
  // 건너뛴 노드(묶음 끔·빈 이미지)의 칸: 원본에는 있는 노드인데 이번 실행 그래프에 없다.
  const top = topNodeIds(original);
  const skipped = (key: string) => !(optionPath(key)[0] in prompt) && top.has(topNodeOf(key));
  const kept = (k: string) => !isGroupKey(k) && !dropped(k) && !skipped(k);
  return {
    prompt,
    options: [
      ...optionsOf(prompt, { combos: reading.choices, except: reading.special, uploads: reading.uploads }),
      ...switches,
    ],
    values: Object.fromEntries(Object.entries(values).filter(([k]) => kept(k))),
    skipped,
  };
}
