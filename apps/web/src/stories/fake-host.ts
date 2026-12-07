// Storybook 전용 가짜 host. 실제 화면이 쓰는 /api를 시나리오별 고정 데이터로 답한다(GPU·데몬 불필요).
// 시나리오는 스토리가 쿠키(bitten-scenario)로 고른다. JSON·이미지 요청이 같은 경로를 타므로 한 곳에서 처리한다.
import {
  API,
  type AssetDto,
  type CustomDto,
  type EngineConfigDto,
  type HealthDto,
  type JobDto,
  MODEL_FILES_LIMIT,
  type ModelDto,
  type ModelFileDto,
  type ModelFilePageDto,
  type ModelKindDto,
  type StorageDto,
  type WorkflowDetailDto,
} from '@bitten/contracts';
import type { Plugin } from 'vite';

export const SCENARIOS = [
  'generating',
  'idle',
  'offline',
  'disk-full',
  'models-many',
  'models-empty',
  'models-failed',
] as const;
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
const workflow: WorkflowDetailDto = {
  id: 'local:edit/head-swap.json',
  name: 'head-swap',
  engine: 'local',
  path: 'edit/head-swap.json',
  nodes: 4,
  modified: T0,
  notes: [],
  groups: [
    { stage: 'input', title: '입력', color: '#88aa88', folded: false, nodes: [{ id: '1', type: 'LoadImage' }] },
    {
      stage: 'condition',
      title: '조건',
      color: '#b58b2a',
      folded: false,
      nodes: [{ id: '5', type: 'CLIPTextEncode' }],
    },
    { stage: 'sample', title: '샘플링', color: '#a1309b', folded: false, nodes: [{ id: '8', type: 'KSampler' }] },
    { stage: 'output', title: '출력', color: '#b06634', folded: false, nodes: [{ id: '10', type: 'SaveImage' }] },
  ],
  options: [
    { key: '1.image', node: '1', input: 'image', type: 'LoadImage', kind: 'image', value: 'source.png' },
    { key: '5.text', node: '5', input: 'text', type: 'CLIPTextEncode', kind: 'text', value: '머리만 바꿔 줘' },
    { key: '8.steps', node: '8', input: 'steps', type: 'KSampler', kind: 'number', value: 8 },
    { key: '8.cfg', node: '8', input: 'cfg', type: 'KSampler', kind: 'number', value: 1 },
  ],
  graph: {},
};
const { groups: _g, options: _o, graph: _r, ...workflowRow } = workflow;
const customs: CustomDto[] = [
  {
    id: 'c1',
    name: '머리 교체',
    workflow: 'local:edit/head-swap.json',
    exposed: ['1.image', '5.text'],
    values: {},
    createdAt: T0,
  },
];
const engines: EngineConfigDto[] = [
  { id: 'local', label: 'RTX 4090', url: 'http://127.0.0.1:8188', managed: false },
  { id: 'eng-sub', label: '서브 GPU', url: 'http://100.64.0.2:8188', managed: true },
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
const MODEL_FILES: ModelFileDto[] = [
  { kind: 'diffusion_models', name: 'flux1-dev.safetensors', bytes: 23.8 * GB, engines: ['local'] },
  { kind: 'text_encoders', name: 't5xxl_fp16.safetensors', bytes: 9.8 * GB, engines: ['local'] },
  { kind: 'checkpoints', name: 'sdxl/sd_xl_base_1.0.safetensors', bytes: 6.9 * GB, engines: ['local'] },
  { kind: 'vae', name: 'ae.safetensors', bytes: 0.3 * GB, engines: ['local'] },
  { kind: 'loras', name: 'style/film-grain.safetensors', bytes: 0.2 * GB, engines: ['local'] },
];
/** 많은 모델: 종류 여럿, LoRA는 한 쪽(50개)을 넘겨 '더 보기'까지 보인다. 긴 이름·하위 폴더 포함. */
const MANY_FILES: ModelFileDto[] = [
  ...MODEL_FILES,
  ...Array.from({ length: 73 }, (_, i) => ({
    kind: 'loras',
    name: `${i % 3 ? 'flux' : 'sdxl/style'}/lora-${i}-detail-tweaker-extremely-long-name-v2.safetensors`,
    bytes: (300 - i) * 2 ** 20,
    engines: ['local'],
  })),
  ...Array.from({ length: 6 }, (_, i) => ({
    kind: 'upscale_models',
    name: `4x-ultra-${i}.pth`,
    bytes: 67 * 2 ** 20,
    engines: ['local'],
  })),
];
/** 시나리오 → 모델 파일. undefined면 모델 경로가 실패한다(404). */
const filesOf = (s: Scenario): readonly ModelFileDto[] | undefined =>
  s === 'models-failed' ? undefined : s === 'models-empty' ? [] : s === 'models-many' ? MANY_FILES : MODEL_FILES;
const sumBytes = (list: readonly ModelFileDto[]) => list.reduce((n, f) => n + (f.bytes ?? 0), 0);
const storage = (s: Scenario): StorageDto | undefined => {
  const list = filesOf(s);
  if (!list) return undefined;
  const half = Math.ceil(list.length * 0.85);
  return {
    disks: [{ engine: 'local', label: 'RTX 4090', total: 2000 * GB, free: (s === 'disk-full' ? 92 : 812) * GB }],
    roots: list.length
      ? s === 'models-many'
        ? [
            { path: '/run/media/me/nvme/ai-model-nvme', bytes: sumBytes(list.slice(0, half)), files: half },
            { path: '/home/me/GenRel/comfyui/models', bytes: sumBytes(list.slice(half)), files: list.length - half },
          ]
        : [{ path: '/srv/ai/models', bytes: sumBytes(list), files: list.length }]
      : [],
    files: list.length,
    bytes: sumBytes(list),
    unknown: 0,
    unreadable: [],
    truncated: false,
  };
};
const modelKinds = (s: Scenario): ModelKindDto[] | undefined => {
  const list = filesOf(s);
  return list
    ?.reduce((kinds, f) => {
      const k =
        kinds.find((x) => x.kind === f.kind) ?? kinds[kinds.push({ kind: f.kind, files: 0, bytes: 0, unknown: 0 }) - 1];
      if (k) {
        k.files += 1;
        k.bytes += f.bytes ?? 0;
      }
      return kinds;
    }, [] as ModelKindDto[])
    .sort((a, b) => b.bytes - a.bytes);
};
/** host와 같은 규칙(종류·검색어 거름, 쪽 나눔)을 작게 흉내 낸다. */
const modelFiles = (s: Scenario, qs: URLSearchParams): ModelFilePageDto | undefined => {
  const list = filesOf(s);
  if (!list) return undefined;
  const kind = qs.get('kind');
  const q = (qs.get('q') ?? '').toLowerCase();
  const offset = Number(qs.get('offset') ?? 0);
  const limit = Number(qs.get('limit') ?? MODEL_FILES_LIMIT.default);
  const hit = list
    .filter((f) => (!kind || f.kind === kind) && (!q || `${f.kind}/${f.name}`.toLowerCase().includes(q)))
    .sort((a, b) => (b.bytes ?? 0) - (a.bytes ?? 0));
  return { items: hit.slice(offset, offset + limit), total: hit.length, offset, limit };
};

/** 경로는 contracts의 API 표가 원본. 시나리오별 응답만 여기서 정한다(표 기반, 분기 없음). */
export const ROUTES = {
  [API.health]: (s: Scenario) => health(s === 'generating'),
  [API.models]: () => models,
  [API.engines]: () => engines,
  [API.workflows]: () => [workflowRow],
  [API.customs]: () => customs,
  [API.jobs]: (s: Scenario) => (s === 'generating' ? [running] : []),
  [API.assets]: () => assets,
  [API.storage]: (s: Scenario) => storage(s),
  [API.modelKinds]: (s: Scenario) => modelKinds(s),
  [API.modelFiles]: (s: Scenario, qs: URLSearchParams = new URLSearchParams()) => modelFiles(s, qs),
} satisfies Partial<Record<(typeof API)[keyof typeof API], (s: Scenario, qs?: URLSearchParams) => unknown>>;

const FILE = new RegExp(`^(${API.assets}/[\\w-]+/file|${API.jobs}/[\\w-]+/preview)`);

function respond(s: Scenario, path: string, qs: URLSearchParams): { type: string; body: string } | undefined {
  if (FILE.test(path)) return { type: 'image/svg+xml', body: art(path) };
  if (path === `${API.workflows}/${encodeURIComponent(workflow.id)}`)
    return { type: 'application/json', body: JSON.stringify(workflow) };
  const route = ROUTES[path as keyof typeof ROUTES] as ((s: Scenario, qs: URLSearchParams) => unknown) | undefined;
  const body = route?.(s, qs);
  return body === undefined ? undefined : { type: 'application/json', body: JSON.stringify(body) };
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
        const hit =
          s === 'offline'
            ? undefined
            : respond(s, url.split('?')[0] as string, new URLSearchParams(url.split('?')[1] ?? ''));
        res.statusCode = hit ? 200 : s === 'offline' ? 503 : 404;
        res.setHeader('content-type', hit?.type ?? 'application/json');
        res.end(hit?.body ?? '{}');
      });
    },
  };
}
