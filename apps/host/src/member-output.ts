// ADR-0034: 친구 실행 가능 판정은 여기 하나. 방장 공개 목록·친구 목록·실행이 같은 답을 본다.
import type { MemberBlock } from '@bitten/contracts';
import { type ApiGraph, type ComfyPort, memberOutputs, type StreamNode } from '@bitten/domain';

const has = (engine: ComfyPort, n: StreamNode) =>
  (engine.hasNode?.(n.node, n.version) ?? Promise.resolve(false)).catch(() => false);

export async function memberBlock(engine: ComfyPort, graph: ApiGraph): Promise<MemberBlock | undefined> {
  const out = memberOutputs(graph);
  if ('blocked' in out) return out.blocked;
  const found = await Promise.all(out.ok.map((n) => has(engine, n)));
  return found.every(Boolean) ? undefined : 'nodeMissing';
}
