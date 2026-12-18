// 의존성 기본값: 테스트·실행이 주지 않은 것만 실제 구현으로 채운다(composition root의 기본값 SSoT).
import { freemem, totalmem } from 'node:os';
import { createComfyHttp } from '@bitten/comfy';
import type { HostSessionDto } from '@bitten/contracts';
import { openAiCompatible } from './assist-llm.ts';
import type { HostDeps } from './deps.ts';
import { discoverEngines } from './discover.ts';
import { defaultLookup } from './engine-url.ts';
import { createGpuUtilProbe, defaultRunCmd } from './gpu-runtime.ts';
import { defaultLinkTransport } from './link-transport.ts';
import { createModelDownloads } from './model-download.ts';
import { createHttpTemplateSource } from './official-source.ts';
import { createHttpPushPort } from './push/sender.ts';
import { createTailscaleOwner, createTailscaleProbe, servePortFromEnv } from './remote.ts';
import { loadOrCreateRoomKey } from './room-key.ts';
import { createNodeSpaceProbe, LOW_SPACE_BYTES } from './space.ts';
import type { VaultService } from './vault.ts';

export function withDefaults(rawDeps: HostDeps, selfPort: () => number | undefined): Required<HostDeps> {
  const spaceProbe = rawDeps.spaceProbe ?? createNodeSpaceProbe('.');
  return { ...runtimeDefaults(rawDeps), ...serviceDefaults(rawDeps, spaceProbe), selfPort, spaceProbe };
}

type ServiceKey =
  | 'lookup'
  | 'templateSourceFor'
  | 'createEngine'
  | 'discover'
  | 'remote'
  | 'ownerLogin'
  | 'modelDownloads'
  | 'assistLlm'
  | 'push'
  | 'gpuUtil'
  | 'linkTransport'
  | 'roomKey';

// 시계·난수·메모리·설정값처럼 외부 서비스가 없는 기본값.
function runtimeDefaults(rawDeps: HostDeps): Omit<Required<HostDeps>, ServiceKey | 'selfPort' | 'spaceProbe'> {
  return {
    engines: rawDeps.engines,
    store: rawDeps.store,
    now: rawDeps.now ?? Date.now,
    modelDirs: rawDeps.modelDirs ?? {},
    outputDirs: rawDeps.outputDirs ?? [],
    memory: rawDeps.memory ?? (() => ({ total: totalmem(), free: freemem() })),
    random: rawDeps.random ?? Math.random,
    mcpToken: rawDeps.mcpToken ?? '',
    licenseKey: rawDeps.licenseKey ?? '',
    devPlan: rawDeps.devPlan ?? {},
    vaultDir: rawDeps.vaultDir ?? '',
    vault: rawDeps.vault as VaultService,
    lowSpaceBytes: rawDeps.lowSpaceBytes ?? LOW_SPACE_BYTES,
    warmWorkflows: rawDeps.warmWorkflows ?? (() => undefined),
    webDir: rawDeps.webDir ?? '',
    session: rawDeps.session as HostSessionDto,
    workerTokensPath: rawDeps.workerTokensPath ?? '',
  };
}

// 엔진·네트워크·외부 프로세스에 닿는 기본 구현.
function serviceDefaults(
  rawDeps: HostDeps,
  spaceProbe: NonNullable<HostDeps['spaceProbe']>,
): Pick<Required<HostDeps>, ServiceKey> {
  return {
    lookup: rawDeps.lookup ?? defaultLookup,
    templateSourceFor:
      rawDeps.templateSourceFor ?? ((id) => createHttpTemplateSource(rawDeps.store.engines.get(id)?.url ?? '')),
    createEngine: rawDeps.createEngine ?? (({ url, ...cfg }) => createComfyHttp({ ...cfg, baseUrl: url })),
    discover: rawDeps.discover ?? ((known) => discoverEngines({ fetch, known })),
    remote: rawDeps.remote ?? createTailscaleProbe(servePortFromEnv(process.env)),
    ownerLogin: rawDeps.ownerLogin ?? createTailscaleOwner(),
    modelDownloads:
      rawDeps.modelDownloads ??
      createModelDownloads({
        probe: spaceProbe,
        folderOf: async (id, dir) => (await rawDeps.engines.get(id)?.folderPaths())?.[dir]?.[0],
      }),
    assistLlm: rawDeps.assistLlm ?? ((conn) => openAiCompatible(conn, fetch)),
    push: rawDeps.push ?? createHttpPushPort({ store: rawDeps.store, now: rawDeps.now ?? Date.now }),
    gpuUtil: rawDeps.gpuUtil ?? createGpuUtilProbe(defaultRunCmd, rawDeps.now ?? Date.now),
    linkTransport: rawDeps.linkTransport ?? defaultLinkTransport,
    roomKey: rawDeps.roomKey ?? (() => loadOrCreateRoomKey()),
  };
}
