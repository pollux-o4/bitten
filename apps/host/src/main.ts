import { fileURLToPath } from 'node:url';
import { createComfyHttp, createFakeComfy } from '@bitten/comfy';
import { createApp } from './app.ts';
import { createReconciler } from './jobs.ts';
import { parseDirs } from './storage.ts';
import { createFileStore } from './store.ts';

// tailnet 노출은 `tailscale serve`가 맡는다. 데몬 자체는 루프백에만 바인딩한다.
const port = Number(process.env.BITTEN_PORT ?? 7860);
const enginesSpec = process.env.BITTEN_ENGINES ?? 'amd=http://127.0.0.1:18188,nvidia=http://127.0.0.1:18190';
const engines =
  process.env.BITTEN_FAKE === '1'
    ? [createFakeComfy('fake')]
    : enginesSpec
        .split(',')
        .map((entry) => entry.trim())
        .filter(Boolean)
        .map((entry) => {
          const [id = '', baseUrl = ''] = entry.split('=');
          return createComfyHttp({ id, label: id.toUpperCase(), baseUrl });
        });

const store = createFileStore(process.env.BITTEN_DATA_DIR ?? fileURLToPath(new URL('../../../data', import.meta.url)));
process.on('SIGINT', () => {
  store.close();
  process.exit(0);
});
// 폴링은 겹치지 않게 직렬로 돈다(겹치면 같은 결과를 두 번 저장할 수 있다).
const reconciler = createReconciler(store, engines);
const loop = async (): Promise<void> => {
  await reconciler.tick().catch((err: unknown) => console.error(err));
  setTimeout(loop, 700);
};
void loop();

createApp({ engines, store, modelDirs: parseDirs(process.env.BITTEN_MODEL_DIRS) }).listen(port, '127.0.0.1', () =>
  console.log(`bitten host http://127.0.0.1:${port}`),
);
