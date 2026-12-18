import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createComfyHttp, createFakeComfy, createFrontendReader } from '@bitten/comfy';
import { SERVE_PORT_DEFAULT } from '@bitten/contracts';
import { createApp } from './app.ts';
import { createComfyImporter } from './comfy-import.ts';
import { engineSpecs } from './config.ts';
import { createEngineRegistry } from './engine-registry.ts';
import { seedEngines } from './engine-seed.ts';
import { trustRelayOrigin } from './http/guard.ts';
import { createReconciler } from './jobs/reconcile.ts';
import { createHttpTemplateSource } from './official-source.ts';
import { devPlanFromEnv } from './plan.ts';
import { connectRelay } from './relay-client.ts';
import { loadRelayIdentity, relayPairBase } from './relay-identity.ts';
import { createTailscaleProbe, servePortFromEnv } from './remote.ts';
import { loadOrCreateRoomKey } from './room-key.ts';
import { parseDirs } from './storage.ts';
import { createFileStore, type EngineSpec } from './store.ts';
import { resolveWorkerTokensPath } from './worker-tokens.ts';
import { cachedReader } from './workflow-reading.ts';
import { createWorkflowWarmer } from './workflow-warmer.ts';
import { getWorkflowDetail } from './workflows.ts';

const port = Number(process.env.BITTEN_PORT ?? 7860);
const dataDir = process.env.BITTEN_DATA_DIR ?? fileURLToPath(new URL('../../../data', import.meta.url));
const store = createFileStore(dataDir);
if (process.env.BITTEN_FAKE !== '1') seedEngines(store, engineSpecs(process.env), Date.now);
// ADR-0009
const reader = cachedReader(createFrontendReader(), store);
const createEngine = ({ url, ...cfg }: EngineSpec) => createComfyHttp({ ...cfg, baseUrl: url, reader });
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const)
  process.once(signal, async () => {
    await reader.close();
    store.close();
    process.exit(0);
  });
// 조정 루프와 HTTP 라우트가 같은 등록부를 본다(동적 엔진 추가·삭제가 양쪽에 바로 보인다).
const engines = createEngineRegistry(
  process.env.BITTEN_FAKE === '1'
    ? [
        createFakeComfy('fake', {
          history: [
            {
              promptId: 'ext-seed-1',
              images: [{ filename: 'comfy-external.png', subfolder: '', type: 'output' }],
            },
          ],
        }),
      ]
    : [], // 엔진은 저장소에서 올린다(app). BITTEN_ENGINES는 아래 seedEngines가 첫 실행에 한 번 넣는다.
);

// 폴링은 겹치지 않게 직렬로 돈다(겹치면 같은 결과를 두 번 저장할 수 있다).
const reconciler = createReconciler(store, engines);
const importer = createComfyImporter(store, engines);
let lastImport = 0;
const loop = async (): Promise<void> => {
  await reconciler.tick().catch((err: unknown) => console.error(err));
  const now = Date.now();
  if (now - lastImport >= 30_000) {
    lastImport = now;
    await importer.tick().catch((err: unknown) => console.error(err));
  }
  setTimeout(loop, 700);
};
void loop();

// RELAY-001: 중계 주소·방 토큰이 있을 때만 바깥으로 터널을 연다(CFG-001: .env에만).
const { BITTEN_RELAY_URL: relayUrl, BITTEN_RELAY_TOKEN: relayToken } = process.env;
const relayIdentity = relayUrl && relayToken ? await loadRelayIdentity(`${dataDir}/relay-e2e.json`) : undefined;
const relayPair =
  relayIdentity && relayUrl && relayToken ? await relayPairBase(relayUrl, relayToken, relayIdentity) : undefined;
const rawSessionEndsAt = process.env.BITTEN_SESSION_ENDS_AT?.trim();
const sessionEndsAt = rawSessionEndsAt ? Number(rawSessionEndsAt) : Number.NaN;
const session = Number.isFinite(sessionEndsAt) ? { kind: 'colab' as const, endsAt: sessionEndsAt } : undefined;
const tailscale = createTailscaleProbe(servePortFromEnv(process.env));
const warmer = createWorkflowWarmer((id) => getWorkflowDetail({ engines, store }, id));
const server = createApp({
  engines,
  store,
  warmWorkflows: warmer.warm,
  createEngine,
  modelDirs: parseDirs(process.env.BITTEN_MODEL_DIRS),
  outputDirs: Object.values(parseDirs(process.env.BITTEN_OUTPUT_DIRS)),
  templateSourceFor: (id) => createHttpTemplateSource(store.engines.get(id)?.url ?? ''),
  // 가짜 모드(e2e)는 실제 포트를 찌르지 않는다.
  ...(process.env.BITTEN_FAKE === '1'
    ? {
        discover: async () => [],
        remote: async () => ({
          tailscale: 'running' as const,
          port: SERVE_PORT_DEFAULT,
          url: 'https://bitten.example.ts.net:41873',
        }),
      }
    : relayPair
      ? { remote: async () => ({ ...(await tailscale()), relay: relayPair }) }
      : {}),
  ...(process.env.BITTEN_MCP_TOKEN ? { mcpToken: process.env.BITTEN_MCP_TOKEN } : {}),
  ...(process.env.BITTEN_LICENSE_KEY ? { licenseKey: process.env.BITTEN_LICENSE_KEY } : {}),
  ...(process.env.BITTEN_WEB_DIR ? { webDir: process.env.BITTEN_WEB_DIR } : {}),
  ...(session ? { session } : {}),
  workerTokensPath: resolveWorkerTokensPath(process.env),
  roomKey: () => loadOrCreateRoomKey(join(dataDir, 'room-key.json')),
  devPlan: devPlanFromEnv(process.env),
});
server.listen(port, '127.0.0.1', () => {
  const address = server.address();
  if (!address || typeof address === 'string') return;
  console.log(`bitten host http://127.0.0.1:${address.port}`);
  if (!relayUrl || !relayToken || !relayIdentity) return;
  trustRelayOrigin(relayUrl);
  connectRelay(relayUrl, relayToken, address.port, relayIdentity);
});
