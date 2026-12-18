import type { DiscoveredEngineDto, HostSessionDto } from '@bitten/contracts';
import type { ComfyPort } from '@bitten/domain';
import type { LlmFactory } from './assist-llm.ts';
import type { EngineRegistry } from './engine-registry.ts';
import type { LookupFn } from './engine-url.ts';
import type { LinkTransport } from './link-transport.ts';
import type { ModelDownloads } from './model-download.ts';
import type { TemplateSource } from './official-source.ts';
import type { DevPlan } from './plan.ts';
import type { PushPort } from './push/sender.ts';
import type { OwnerProbe, RemoteProbe } from './remote.ts';
import type { RoomKey } from './room-key.ts';
import type { SpaceProbe } from './space.ts';
import type { EngineSpec, Store } from './store.ts';
import type { VaultService } from './vault.ts';

export interface HostDeps {
  /** 엔진 집합의 정본(조정 루프와 같은 인스턴스). */
  engines: EngineRegistry;
  store: Store;
  modelDirs?: Record<string, string>;
  outputDirs?: readonly string[];
  memory?: () => { total: number; free: number };
  now?: () => number;
  random?: () => number;
  createEngine?: (cfg: EngineSpec) => ComfyPort;
  discover?: (known: readonly string[]) => Promise<DiscoveredEngineDto[]>;
  mcpToken?: string;
  licenseKey?: string;
  devPlan?: DevPlan;
  lookup?: LookupFn;
  /** 자기 자신을 엔진으로 등록하지 않기 위한 host 포트. */
  selfPort?: () => number | undefined;
  vaultDir?: string;
  vault?: VaultService;
  spaceProbe?: SpaceProbe;
  lowSpaceBytes?: number;
  remote?: RemoteProbe;
  ownerLogin?: OwnerProbe;
  templateSourceFor?: (engineId: string) => TemplateSource;
  modelDownloads?: ModelDownloads;
  warmWorkflows?: (ids: readonly string[]) => unknown;
  assistLlm?: LlmFactory;
  push?: PushPort;
  webDir?: string;
  /** HOST-006 7: 시간이 정해진 호스트의 세션(main이 BITTEN_SESSION_ENDS_AT에서 만든다). */
  session?: HostSessionDto;
  /** HOST-007: 루프백 엔진의 GPU 사용률(0..100 정수) 조회 포트. */
  gpuUtil?: () => Promise<number | undefined>;
  workerTokensPath?: string;
  linkTransport?: LinkTransport;
  roomKey?: () => Promise<RoomKey>;
}
