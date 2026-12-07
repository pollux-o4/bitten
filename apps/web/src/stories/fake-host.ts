// Storybook 전용 가짜 host. 실제 화면이 쓰는 /api를 시나리오별 고정 데이터로 답한다(GPU·데몬 불필요).
// 시나리오는 스토리가 쿠키(bitten-scenario)로 고른다. JSON·이미지 요청이 같은 경로를 타므로 한 곳에서 처리한다.
import {
  API,
  type AssetDto,
  type HealthDto,
  type JobDto,
  type ModelDto,
  type StorageDto,
  type TaskDto,
} from '@bitten/contracts';
import type { Plugin } from 'vite';

export const SCENARIOS = ['generating', 'idle', 'offline', 'disk-full'] as const;
type Scenario = (typeof SCENARIOS)[number];

const T0 = 1_765_000_000_000;
const PROMPTS = [
  '비 내린 네온 골목, 우산 든 사람',
  '안개 낀 새벽 호수',
  '유리 온실 속 고양이',
  '사막 위 붉은 달',
  '눈 덮인 기차역',
  '해 질 녘 옥상 정원',
];
const assets: AssetDto[] = PROMPTS.map((prompt, i) => ({
  id: `a${i}`,
  jobId: `j${i}`,
  prompt,
  model: 'flux',
  width: 1024,
  height: 1024,
  seed: i,
  createdAt: T0 - i * 60_000,
  favorite: i === 1,
}));
const models: ModelDto[] = [
  { id: 'flux', label: 'Flux dev', steps: 28 },
  { id: 'sdxl', label: 'SDXL base', steps: 30 },
];
const tasks: TaskDto[] = [
  { id: 'restyle', label: '스타일 바꾸기', model: 'qwen-edit', needsReference: false, needsPrompt: true },
  { id: 'swap', label: '옷 바꾸기', model: 'qwen-edit', needsReference: true, needsPrompt: false },
  { id: 'upscale', label: '선명하게', model: 'qwen-edit', needsReference: false, needsPrompt: false },
];
const health = (busy: boolean): HealthDto => ({
  ok: true,
  engines: [
    { id: 'local', label: 'RTX 4090', state: 'up', queue: busy ? 1 : 0, vram: { used: busy ? 18.4 : 6.1, total: 24 } },
  ],
  ram: { used: busy ? 21.7 : 12.3, total: 31.3 },
});
const running: JobDto = {
  id: 'jr',
  prompt: PROMPTS[0] as string,
  model: 'flux',
  aspect: '4:5',
  width: 896,
  height: 1120,
  engine: 'local',
  status: 'running',
  progress: 0.46,
  step: 13,
  steps: 28,
  eta: 9,
  assetIds: [],
  createdAt: T0,
};

const GB = 2 ** 30; // 화면과 같은 이진 단위
const storage = (full: boolean): StorageDto => ({
  disks: [{ engine: 'local', label: 'RTX 4090', total: 2000 * GB, free: (full ? 92 : 812) * GB }],
  models: [
    { id: 'flux', label: 'Flux dev', bytes: 33.7 * GB, missing: 0 },
    { id: 'sdxl', label: 'SDXL base', bytes: 6.9 * GB, missing: 0 },
    { id: 'qwen-edit', label: 'Qwen Image Edit', bytes: 20.4 * GB, missing: 1 },
  ],
});

/** 경로는 contracts의 API 표가 원본. 시나리오별 응답만 여기서 정한다(표 기반, 분기 없음). */
export const ROUTES = {
  [API.health]: (s: Scenario) => health(s === 'generating'),
  [API.models]: () => models,
  [API.tasks]: () => tasks,
  [API.jobs]: (s: Scenario) => (s === 'generating' ? [running] : []),
  [API.assets]: () => assets,
  [API.storage]: (s: Scenario) => storage(s === 'disk-full'),
} satisfies Partial<Record<(typeof API)[keyof typeof API], (s: Scenario) => unknown>>;

const FILE = new RegExp(`^(${API.assets}/[\\w-]+/file|${API.jobs}/[\\w-]+/preview)`);

function respond(s: Scenario, path: string): { type: string; body: string } | undefined {
  if (FILE.test(path)) return { type: 'image/svg+xml', body: art(path) };
  const route = ROUTES[path as keyof typeof ROUTES] as ((s: Scenario) => unknown) | undefined;
  return route && { type: 'application/json', body: JSON.stringify(route(s)) };
}

/** id마다 다른 색의 그라데이션. 실제 사진 대신 화면 구성만 검수한다. */
function art(path: string): string {
  const h = [...path].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 360, 7);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 100 100"><defs><linearGradient id="g" x2="1" y2="1"><stop offset="0" stop-color="hsl(${h},60%,62%)"/><stop offset="1" stop-color="hsl(${(h + 70) % 360},50%,28%)"/></linearGradient></defs><rect width="100" height="100" fill="url(#g)"/></svg>`;
}

export function fakeHost(): Plugin {
  return {
    name: 'bitten-fake-host',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url ?? '';
        if (!url.startsWith('/api/')) return next(); // API 표 밖 경로는 Storybook이 처리
        if (url.startsWith(API.events)) return void res.writeHead(204).end(); // SSE 없음 → 폴링
        const s = (req.headers.cookie?.match(/bitten-scenario=([\w-]+)/)?.[1] ?? 'idle') as Scenario;
        const hit = s === 'offline' ? undefined : respond(s, url.split('?')[0] as string);
        res.statusCode = hit ? 200 : s === 'offline' ? 503 : 404;
        res.setHeader('content-type', hit?.type ?? 'application/json');
        res.end(hit?.body ?? '{}');
      });
    },
  };
}
