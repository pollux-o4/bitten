// WF-002: 워크플로 파일을 실행 형식으로 읽는 한 길. 실행(workflow-run)·커스텀 저장(customs)이 같이 지나 모델 연결이 빠지지 않는다.
import { type ApiGraph, type ComfyPort, optionsOf, relinkGraph, type WorkflowOption } from '@bitten/domain';
import { HttpError, messageOf } from './errors.ts';
import { linksOf } from './model-links.ts';
import type { Store } from './store.ts';
import { readRaw } from './workflow-files.ts';
import { readWith } from './workflow-reading.ts';

export interface Loaded {
  prompt: ApiGraph;
  /** bitten에서 고칠 수 있는 칸. */
  options: readonly WorkflowOption[];
  /** 입력 칸이 사라져 쓸 곳이 없는 값은 뺐다. */
  values: Record<string, unknown>;
}

const unreadable = (reason = 'unknown') => new HttpError(422, reason, 'workflow.unreadable', { reason });

/** 실행 형식(WF-002). 실행·커스텀이 같은 길로 지나 모델 연결이 빠지지 않는다. */
export async function loadPrompt(
  store: Pick<Store, 'modelLinks'>,
  engine: ComfyPort,
  path: string,
  id: string,
  values: Record<string, unknown> = {},
): Promise<Loaded> {
  const raw = await readRaw(engine, path, id);
  const { reading, dropped } = await readWith(engine, raw, values).catch((err: unknown) => {
    throw unreadable(messageOf(err));
  });
  if (!reading.prompt) throw unreadable(reading.blocked);
  const prompt = relinkGraph(reading.prompt, linksOf(store, engine.id), reading.choices);
  return {
    prompt,
    options: optionsOf(prompt, { combos: reading.choices, except: reading.special, uploads: reading.uploads }),
    values: Object.fromEntries(Object.entries(values).filter(([k]) => !dropped(k))),
  };
}
