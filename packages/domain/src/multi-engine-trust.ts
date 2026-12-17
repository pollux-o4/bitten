export type TrustedEngineAction = 'generate' | 'install_node' | 'read_fs' | string;

export interface TrustedEngineNode {
  id: string;
  online: boolean;
  queued: number;
  models: readonly string[];
  nodes: readonly string[];
}

export interface TrustedDispatchRequest {
  action: TrustedEngineAction;
  requiredModels: readonly string[];
  requiredNodes: readonly string[];
}

export type TrustedDispatchResult =
  | { ok: true; engineId: string; queued: number }
  | { ok: false; reason: 'trust_denied' | 'no_eligible_engine' };

const ALLOWED_ACTIONS = new Set<string>(['generate']);

function hasAll(available: readonly string[], required: readonly string[]): boolean {
  if (required.length === 0) return true;
  const set = new Set(available);
  for (const item of required) {
    if (!set.has(item)) return false;
  }
  return true;
}

/**
 * Dispatches a shared-room GPU job to the least-queued online engine
 * that satisfies all required models/nodes, enforcing the trust boundary.
 */
export function dispatchToTrustedEngine(
  request: TrustedDispatchRequest,
  engines: readonly TrustedEngineNode[],
): TrustedDispatchResult {
  if (!ALLOWED_ACTIONS.has(request.action)) {
    return { ok: false, reason: 'trust_denied' };
  }

  let best: TrustedEngineNode | null = null;
  for (const engine of engines) {
    if (!engine.online) continue;
    if (!hasAll(engine.models, request.requiredModels)) continue;
    if (!hasAll(engine.nodes, request.requiredNodes)) continue;
    if (best === null || engine.queued < best.queued) {
      best = engine;
    }
  }

  if (best === null) {
    return { ok: false, reason: 'no_eligible_engine' };
  }

  return { ok: true, engineId: best.id, queued: best.queued };
}
