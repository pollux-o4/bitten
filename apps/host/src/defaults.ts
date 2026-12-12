// 의존성 기본값: 테스트·실행이 주지 않은 것만 실제 구현으로 채운다(composition root의 기본값 SSoT).
import { freemem, totalmem } from 'node:os';
import { createComfyHttp } from '@bitten/comfy';
import { openAiCompatible } from './assist-llm.ts';
import type { HostDeps } from './deps.ts';
import { discoverEngines } from './discover.ts';
import { defaultLookup } from './engine-url.ts';
import { createModelDownloads } from './model-download.ts';
import { createHttpTemplateSource } from './official-source.ts';
import { createTailscaleOwner, createTailscaleProbe } from './remote.ts';
import { createNodeSpaceProbe, LOW_SPACE_BYTES } from './space.ts';
import type { VaultService } from './vault.ts';

export function withDefaults(rawDeps: HostDeps, selfPort: () => number | undefined): Required<HostDeps> {
  const spaceProbe = rawDeps.spaceProbe ?? createNodeSpaceProbe('.');
  return {
    engines: rawDeps.engines,
    store: rawDeps.store,
    now: rawDeps.now ?? Date.now,
    modelDirs: rawDeps.modelDirs ?? {},
    outputDirs: rawDeps.outputDirs ?? [],
    memory: rawDeps.memory ?? (() => ({ total: totalmem(), free: freemem() })),
    random: rawDeps.random ?? Math.random,
    createEngine:
      rawDeps.createEngine ?? ((cfg) => createComfyHttp({ id: cfg.id, label: cfg.label, baseUrl: cfg.url })),
    discover: rawDeps.discover ?? ((known) => discoverEngines({ fetch, known })),
    mcpToken: rawDeps.mcpToken ?? '',
    licenseKey: rawDeps.licenseKey ?? '',
    devPlan: rawDeps.devPlan ?? {},
    lookup: rawDeps.lookup ?? defaultLookup,
    templateSourceFor:
      rawDeps.templateSourceFor ?? ((id) => createHttpTemplateSource(rawDeps.store.engines.get(id)?.url ?? '')),
    selfPort,
    vaultDir: rawDeps.vaultDir ?? '',
    vault: rawDeps.vault as VaultService,
    spaceProbe,
    lowSpaceBytes: rawDeps.lowSpaceBytes ?? LOW_SPACE_BYTES,
    remote: rawDeps.remote ?? createTailscaleProbe(),
    ownerLogin: rawDeps.ownerLogin ?? createTailscaleOwner(),
    modelDownloads:
      rawDeps.modelDownloads ??
      createModelDownloads({
        probe: spaceProbe,
        folderOf: async (id, dir) => (await rawDeps.engines.get(id)?.folderPaths())?.[dir]?.[0],
      }),
    assistLlm: rawDeps.assistLlm ?? ((conn) => openAiCompatible(conn, fetch)),
  };
}
