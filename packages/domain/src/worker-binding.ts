// HOST-006 8: RemoteWorker 노드의 서버 칸 → 등록된 일꾼의 실제 주소(엔진 등록부가 정본).
import type { ApiGraph, ApiNode } from './graph.ts';

/** RemoteWorker 노드가 원격 ComfyUI 주소를 받는 입력 이름(RemoteWorker 노드 계약). */
const WORKER_URL_INPUT = 'server_url';

export interface WorkerTarget {
  readonly id: string;
  readonly url: string;
}

const norm = (url: string) => url.trim().replace(/\/+$/, '').toLowerCase();

/** 서버 칸이 일꾼 엔진 id나 등록 주소를 가리키면 그 일꾼의 지금 주소로 바꾼다. 바뀐 게 없으면 같은 그래프. */
export function bindWorkers(graph: ApiGraph, workers: readonly WorkerTarget[]): ApiGraph {
  if (!workers.length) return graph;
  const byRef = new Map<string, string>();
  for (const w of workers) {
    byRef.set(w.id, w.url);
    byRef.set(norm(w.url), w.url);
  }
  let out: Record<string, ApiNode> | undefined;
  for (const [id, node] of Object.entries(graph)) {
    const ref = node.inputs[WORKER_URL_INPUT];
    if (typeof ref !== 'string') continue;
    const url = byRef.get(ref.trim()) ?? byRef.get(norm(ref));
    if (url === undefined || url === ref) continue;
    out ??= { ...graph };
    out[id] = { ...node, inputs: { ...node.inputs, [WORKER_URL_INPUT]: url } };
  }
  return out ?? graph;
}
