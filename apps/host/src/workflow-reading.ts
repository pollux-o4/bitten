// ADR-0009: 워크플로 읽기 — 입력 칸 구성을 바꾸는 값 반영, 읽은 결과 저장.
import { createHash } from 'node:crypto';
import type { FrontendReader } from '@bitten/comfy';
import { type ComfyPort, inputAt, type WorkflowReading } from '@bitten/domain';
import type { Store } from './store.ts';

type Values = Readonly<Record<string, unknown>>;

/**
 * 값을 얹어 읽는다. 입력 칸 구성이 바뀌는 값(shape)이 저장된 값과 다를 때만 다시 읽는다.
 * 다시 읽으면 안쪽 칸이 새로 생길 수 있어 더 바뀔 것이 없을 때까지 잇는다(겹친 콤보 깊이만큼).
 */
export async function readWith(
  engine: Pick<ComfyPort, 'interpret'>,
  raw: unknown,
  values: Values = {},
): Promise<{ reading: WorkflowReading; dropped: (key: string) => boolean }> {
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
    dropped: (key) => parents.some((p) => key.startsWith(p)) && inputAt(last.prompt, key) === undefined,
  };
}

/** 저장해 두는 읽기 결과 수(워크플로 수백 개를 덮고 DB가 끝없이 커지지 않을 만큼). */
const KEEP = 300;

/** 읽은 결과를 저장한다(Decorator). 읽는 방식·워크플로·엔진·노드 정의·값 중 하나라도 바뀌면 다시 읽는다. */
export function cachedReader(inner: FrontendReader, store: Pick<Store, 'readings'>, now = Date.now): FrontendReader {
  const running = new Map<string, Promise<WorkflowReading>>();
  return {
    close: inner.close,
    ...(inner.method ? { method: inner.method } : {}),
    // 기본값 직렬화는 저장할 때 한 번 쓰므로 담아 두지 않는다.
    ...(inner.widgetValues ? { widgetValues: inner.widgetValues } : {}),
    read(req) {
      // 읽는 방식이 바뀌면(bitten 업데이트) 같은 워크플로도 다시 읽는다.
      const id = createHash('sha256')
        .update(JSON.stringify([inner.method ?? '', req]))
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
