import { describe, expect, it } from 'vitest';
import { dispatchToTrustedEngine, type TrustedEngineNode } from './multi-engine-trust.ts';

const ENGINES: TrustedEngineNode[] = [
  { id: 'eng-offline', online: false, queued: 0, models: ['sdxl'], nodes: ['KSampler'] },
  { id: 'eng-busy', online: true, queued: 5, models: ['sdxl'], nodes: ['KSampler'] },
  { id: 'eng-fast', online: true, queued: 1, models: ['sdxl', 'flux'], nodes: ['KSampler', 'LoraLoader'] },
];

describe('multi-engine-trust', () => {
  it('share_multi_engine_dispatch_trust_denies_untrusted_actions', () => {
    expect(dispatchToTrustedEngine({ action: 'install_node', requiredModels: [], requiredNodes: [] }, ENGINES)).toEqual(
      { ok: false, reason: 'trust_denied' },
    );

    expect(dispatchToTrustedEngine({ action: 'read_fs', requiredModels: [], requiredNodes: [] }, ENGINES)).toEqual({
      ok: false,
      reason: 'trust_denied',
    });
  });

  it('share_multi_engine_dispatch_trust_picks_least_queued_eligible_engine', () => {
    const result = dispatchToTrustedEngine(
      { action: 'generate', requiredModels: ['sdxl'], requiredNodes: ['KSampler'] },
      ENGINES,
    );
    expect(result).toEqual({ ok: true, engineId: 'eng-fast', queued: 1 });
  });

  it('share_multi_engine_dispatch_trust_returns_no_eligible_when_unmatched', () => {
    const result = dispatchToTrustedEngine({ action: 'generate', requiredModels: ['sd3'], requiredNodes: [] }, ENGINES);
    expect(result).toEqual({ ok: false, reason: 'no_eligible_engine' });
  });
});
