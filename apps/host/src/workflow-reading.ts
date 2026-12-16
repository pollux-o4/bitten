// ADR-0009
import { createHash } from 'node:crypto';
import type { FrontendReader } from '@bitten/comfy';
import { type ComfyPort, inputAt, splitGroupValues, type WorkflowReading, withGroupModes } from '@bitten/domain';
import type { Store } from './store.ts';

type Values = Readonly<Record<string, unknown>>;

/**
 * 값을 얹어 읽는다. 입력 칸 구성이 바뀌는 값(shape)이 저장된 값과 다를 때만 다시 읽는다.
 * 다시 읽으면 안쪽 칸이 새로 생길 수 있어 더 바뀔 것이 없을 때까지 잇는다(겹친 콤보 깊이만큼).
 */
export async function readWith(
  engine: Pick<ComfyPort, 'interpret'>,
  raw: unknown,
  all: Values = {},
): Promise<{ reading: WorkflowReading; raw: unknown; dropped: (key: string) => boolean }> {
  // WF-002 묶음 켜기: 묶음 스위치는 엔진 화면이 변환하기 전 원본에 얹는다(건너뛴 노드의 이어 주기는 ComfyUI가 한다).
  const { groups, rest: values } = splitGroupValues(all);
  raw = withGroupModes(raw, groups);
  let reading = await engine.interpret(raw);
  const applied: Record<string, unknown> = {};
  for (;;) {
    const now = reading;
    const changed = now.shape.filter((k) => k in values && !(k in applied) && inputAt(now.prompt, k) !== values[k]);
    if (!changed.length) break;
    for (const k of changed) applied[k] = values[k];
    reading = await engine.interpret(raw, applied);
  }
  const last = reading;
  const parents = Object.keys(applied).map((k) => `${k}.`);
  return {
    reading,
    raw,
    dropped: (key) => parents.some((p) => key.startsWith(p)) && inputAt(last.prompt, key) === undefined,
  };
}

const KEEP = 300;
const GEOMETRY_KEYS = new Set(['pos', 'size', 'bounding']);

/** 배치 좌표(pos·size·bounding)는 화면 해석(WorkflowReading)에 영향이 없으므로 캐시 키에서 제외한다. */
function stripGeometry(workflow: unknown): unknown {
  if (!workflow || typeof workflow !== 'object') return workflow;
  return JSON.stringify(workflow, (key, value) => (GEOMETRY_KEYS.has(key) ? undefined : value));
}

/** 읽은 결과를 저장한다(Decorator). 읽는 방식·워크플로(배치 제외)·엔진·노드 정의·값 중 하나라도 바뀌면 다시 읽는다. */
export function cachedReader(inner: FrontendReader, store: Pick<Store, 'readings'>, now = Date.now): FrontendReader {
  const running = new Map<string, Promise<WorkflowReading>>();
  return {
    close: inner.close,
    ...(inner.method ? { method: inner.method } : {}),
    ...(inner.widgetValues ? { widgetValues: inner.widgetValues } : {}),
    ...(inner.act ? { act: inner.act } : {}),
    ...(inner.interact ? { interact: inner.interact } : {}),
    read(req) {
      // 읽는 방식이 바뀌면(bitten 업데이트) 같은 워크플로도 다시 읽는다.
      const id = createHash('sha256')
        .update(JSON.stringify([inner.method ?? '', req.url, req.version, stripGeometry(req.workflow), req.values]))
        .digest('hex');
      const hit = store.readings.get(id);
      if (hit) return Promise.resolve(hit.reading);
      const busy = running.get(id);
      if (busy) return busy;
      const reading = inner
        .read(req)
        .then((r) => {
          store.readings.save({ id, createdAt: now(), reading: r });
          store.readings.keep(KEEP);
          return r;
        })
        .finally(() => running.delete(id));
      running.set(id, reading);
      return reading;
    },
  };
}
