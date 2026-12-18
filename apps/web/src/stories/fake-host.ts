// Storybook 전용 가짜 host. 실제 화면이 쓰는 /api를 시나리오별 고정 데이터로 답한다(GPU·데몬 불필요).
// 시나리오는 스토리가 쿠키(bitten-scenario)로 고른다. JSON·이미지 요청이 같은 경로를 타므로 한 곳에서 처리한다.

import {
  API,
  type AssetDto,
  apiPath,
  type CustomDto,
  type EngineConfigDto,
  type EngineDto,
  type HealthDto,
  type JobDto,
  MODEL_FILE_ORDER,
  type ModelFileDto,
  type ModelFilePageDto,
  modelKinds,
  type OfficialWorkflowDto,
  pageModelFiles,
  parseModelFileQuery,
  type StorageDto,
  type WorkflowDetailDto,
} from '@bitten/contracts';
import type { Connect, Plugin } from 'vite';
import { FEED_EXTREME, OCCUPANCY_EXTREME } from './extremes.ts';
import { DM_PATH, dmRespond } from './fake-dm.ts';

export const SCENARIOS = [
  'generating',
  'generating-extreme',
  'trash-many',
  'assist',
  'idle',
  'offline',
  'disk-full',
  'models-many',
  'models-empty',
  'models-failed',
  'vault-new',
  'vault-locked',
  'vault-open',
  'workflows-empty',
  'workflows-long',
  'workflow-blocked',
  'workflow-history',
  'workflow-history-running',
  'engines-none',
  'engines-found',
  'engines-one',
  'plan-free',
  'plan-pro',
  'plan-grace',
  'shared-empty',
  'shared-circle',
  'shared-extreme',
  'shared-closed',
  'member-running',
  'member-waiting-extreme',
  'owner-waiting',
  'member-failed',
  'member-two-engines',
  'home-form',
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
  location: 'library',
  favorite: i === 1,
}));
/** 갤러리 묶음(GAL) 검수용: 한 요청의 시드 변형들. 낱장 바로 뒤에 잇달아 놓아 더미로 접힌다. */
const variants = (base: AssetDto, n: number) =>
  Array.from({ length: n }, (_, k) => ({
    ...base,
    id: `${base.id}v${k + 1}`,
    seed: base.seed + 100 * (k + 1),
    favorite: false,
    createdAt: base.createdAt - (k + 1) * 1000,
  }));
const library: AssetDto[] = assets.flatMap((a, i) => [a, ...variants(a, i === 0 ? 3 : i === 2 ? 1 : 0)]);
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
    { key: '1.image', node: '1', input: 'image', type: 'LoadImage', kind: 'image', value: 'source.png', role: 'image' },
    {
      key: '5.text',
      node: '5',
      input: 'text',
      type: 'CLIPTextEncode',
      kind: 'text',
      value: '머리만 바꿔 줘',
      role: 'prompt',
    },
    { key: '8.steps', node: '8', input: 'steps', type: 'KSampler', kind: 'number', value: 8, role: 'sampling' },
    { key: '8.cfg', node: '8', input: 'cfg', type: 'KSampler', kind: 'number', value: 1, role: 'sampling' },
    // WF-002: 박스 편집 노드의 객체 값 안 칸.
    {
      key: '11.editor_state#/__value__/0/metadata/text',
      node: '11',
      input: 'editor_state 1 text',
      type: 'CreateBoundingBoxes',
      kind: 'text',
      value: 'MOSS',
      role: 'prompt',
    },
    {
      key: '11.editor_state#/__value__/0/metadata/desc',
      node: '11',
      input: 'editor_state 1 desc',
      type: 'CreateBoundingBoxes',
      kind: 'text',
      value: '포스터 맨 위 큰 제목',
      role: 'etc',
    },
    {
      key: '11.editor_state#/__value__/0/width',
      node: '11',
      input: 'editor_state 1 width',
      type: 'CreateBoundingBoxes',
      kind: 'number',
      value: 1024,
      role: 'size',
    },
    {
      key: '11.editor_state#/__value__/1/metadata/text',
      node: '11',
      input: 'editor_state 2 text',
      type: 'CreateBoundingBoxes',
      kind: 'text',
      value: 'ALL THAT FADES',
      role: 'prompt',
    },
  ],
  graph: {},
  // ComfyUI 편집기 배치 그대로(지도 검수용): 묶음 둘, 값 있는 노드 셋, 값 없는 노드 하나.
  layout: {
    nodes: [
      {
        id: '1',
        type: 'LoadImage',
        title: 'Load Image',
        x: 40,
        y: 80,
        w: 240,
        h: 150,
        mode: 0,
        widgets: [{ name: 'image', value: 'source.png' }],
      },
      {
        id: '5',
        type: 'CLIPTextEncode',
        title: 'Prompt',
        x: 340,
        y: 80,
        w: 280,
        h: 110,
        mode: 0,
        color: '#232',
        bgcolor: '#353',
        widgets: [{ name: 'text', value: '머리만 바꿔 줘' }],
      },
      {
        id: '8',
        type: 'KSampler',
        title: 'KSampler',
        x: 680,
        y: 80,
        w: 260,
        h: 140,
        mode: 0,
        widgets: [
          { name: 'steps', value: 8 },
          { name: 'cfg', value: 1 },
        ],
      },
      {
        id: '10',
        type: 'SaveImage',
        title: 'Save Image',
        x: 1000,
        y: 80,
        w: 220,
        h: 120,
        mode: 0,
        widgets: [{ name: 'filename_prefix', value: 'bitten' }],
      },
    ],
    links: [
      { from: '1', to: '5', type: 'IMAGE' },
      { from: '5', to: '8', type: 'CONDITIONING' },
      { from: '8', to: '10', type: 'IMAGE' },
    ],
    groups: [
      { title: '입력', x: 20, y: 20, w: 620, h: 230, color: '#88aa88' },
      { title: '샘플링', x: 660, y: 20, w: 580, h: 230, color: '#a1309b' },
    ],
  },
};
const { groups: _g, options: _o, graph: _r, layout: _l, ...workflowRow } = workflow;
/** 최악의 이름: 줄바꿈할 자리가 없는 긴 이름과 폴더. */
const longRows = Array.from({ length: 14 }, (_, i) => {
  const path = `${'아주긴폴더이름'.repeat(i % 2 ? 1 : 5)}/wan2.2_i2v_A14B_high_noise_fp8_scaled_lightx2v_${'x'.repeat(i * 4)}${i}.json`;
  return { ...workflowRow, id: `local:${path}`, path, name: path.split('/')[1]?.replace('.json', '') ?? path };
});
/** 이 엔진에 없는 노드가 있는 워크플로: 실행 대신 고칠 곳을 알린다. */
/** 홈 만들기 폼 검수: 엔진 이름표가 원시 키(positive_prompt)인 기본 노드 값. */
const RAW_KEYED: WorkflowDetailDto['options'] = [
  {
    key: '20.value',
    node: '20',
    input: 'value',
    label: 'positive_prompt',
    type: 'PrimitiveStringMultiline',
    kind: 'text',
    value: '',
    role: 'prompt',
  },
  {
    key: '21.value',
    node: '21',
    input: 'value',
    label: 'negative_prompt',
    type: 'PrimitiveStringMultiline',
    kind: 'text',
    value: 'worst quality, bad anatomy, watermark',
    role: 'negative',
  },
];
const blocked = (s: Scenario): WorkflowDetailDto =>
  s === 'workflow-blocked'
    ? { ...workflow, blocked: 'ReActorFaceSwap 노드 없음' }
    : s === 'home-form'
      ? { ...workflow, options: [...workflow.options, ...RAW_KEYED] }
      : workflow;
/** 홈 만들기 폼 검수: 커스텀 여럿(입력 칸이 많은 것·없는 것·긴 이름). */
const formCustoms = (): CustomDto[] => [
  {
    id: 'c2',
    name: 'image_moss_image_t2i',
    workflow: workflow.id,
    exposed: ['20.value', '21.value', '8.steps', '8.cfg'],
    values: {},
    createdAt: T0,
  },
  ...customs,
  {
    id: 'c3',
    name: 'image_moss_image_t2i_bboxes 복사본',
    workflow: workflow.id,
    exposed: [],
    values: {},
    createdAt: T0,
  },
];
/** 공식 템플릿: 상태마다 하나(받을 것·수정됨·최신) + 모델 있음/받기/라이선스 미상. */
const OFFICIAL: OfficialWorkflowDto[] = [
  {
    path: 'image/flux_dev.json',
    title: 'Flux Dev 텍스트→이미지',
    state: 'update',
    group: 'Image',
    kind: 'image',
    thumb: 'flux_dev-1.webp',
    tags: ['Text to Image', 'Image'],
    families: ['FLUX'],
    date: '2025-03-01',
    size: 33.6 * 2 ** 30,
    description: 'Generate a photorealistic image from a text prompt with Flux Dev.',
    usage: 900,
    models: [
      { name: 'flux1-dev.safetensors', size: 23.8 * 2 ** 30, license: 'FLUX.1-dev Non-Commercial', present: true },
      {
        name: 't5xxl_fp8_e4m3fn.safetensors',
        size: 4.9 * 2 ** 30,
        license: 'Apache-2.0',
        url: 'https://example.test/t5.safetensors',
        directory: 'text_encoders',
      },
      // 직접 받아 이름을 바꿔 둔 모델을 연결한 상태(WF-002 내 파일 연결)
      {
        name: 'ae.safetensors',
        size: 335 * 2 ** 20,
        directory: 'vae',
        present: true,
        linked: 'flux-vae-내꺼.safetensors',
      },
    ],
  },
  {
    path: 'image/sdxl_turbo.json',
    title: 'SDXL Turbo',
    state: 'new',
    group: 'Image',
    kind: 'image',
    thumb: 'sdxl_turbo-1.webp',
    tags: ['Text to Image', 'Turbo'],
    families: ['SDXL'],
    date: '2024-11-20',
    size: 6.9 * 2 ** 30,
    usage: 400,
    models: [{ name: 'sd_xl_turbo_1.0.safetensors', size: 6.9 * 2 ** 30 }],
  },
  {
    path: 'video/wan_i2v.json',
    title: 'Wan 이미지→영상',
    state: 'modified',
    group: 'Video',
    kind: 'video',
    thumb: 'wan_i2v-1.webp',
    tags: ['Image to Video', 'Video'],
    families: ['Wan2.2', 'Wan'],
    date: '2026-08-11',
    size: 35.3 * 2 ** 30,
    models: [],
  },
  {
    path: 'image/upscale.json',
    title: '4배 업스케일',
    state: 'current',
    group: 'Image Tools',
    kind: 'image',
    thumb: 'upscale-1.webp',
    tags: ['Image Upscale'],
    families: ['ESRGAN'],
    date: '2025-06-30',
    size: 2 ** 26,
    models: [],
  },
  {
    path: 'api/nano_banana.json',
    title: 'Nano Banana 2.1: Text to Image',
    state: 'new',
    group: 'Image',
    kind: 'image',
    thumb: 'nano_banana-1.webp',
    tags: ['Text to Image', 'API', 'Image'],
    families: ['Nano Banana'],
    date: '2026-10-06',
    api: true,
    usage: 5000,
    models: [],
  },
];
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
  { id: 'local', label: 'RTX 4090', url: 'http://127.0.0.1:8188' },
  { id: 'eng-sub', label: '서브 GPU', url: 'http://100.64.0.2:8188' },
];

/** HOST-004: 엔진 수별 첫 연결 상태. 0대 시나리오는 등록 엔진이 없다. */
const NO_ENGINE: readonly Scenario[] = ['engines-none', 'engines-found'];
const enginesOf = (s: Scenario) => (NO_ENGINE.includes(s) ? [] : s === 'engines-one' ? engines.slice(0, 1) : engines);
/** JOB-002 대기 중인 내 작업(앞선 작업 수만, 남의 작업 내용 없음). */
const waitingJob = (id: string, ahead: number): JobDto => ({
  ...running,
  id,
  status: 'queued',
  progress: 0,
  step: undefined,
  steps: undefined,
  eta: undefined,
  preview: undefined,
  ahead,
});
/** 엔진 점유(남이 쓰는 중): 극한(참여자 화면) · 보통(방장 화면에서 본 참여자). */
const BUSY: Partial<Record<Scenario, NonNullable<EngineDto['busy']>>> = {
  'member-waiting-extreme': {
    by: 'member',
    name: OCCUPANCY_EXTREME.name,
    step: OCCUPANCY_EXTREME.step,
    steps: OCCUPANCY_EXTREME.steps,
  },
  'owner-waiting': { by: 'member', name: '민지', step: 7, steps: 28 },
};
const health = (busy: boolean, none = false, s?: Scenario): HealthDto => ({
  ok: true,
  engines: none
    ? []
    : [
        {
          id: 'local',
          label: s === 'member-waiting-extreme' ? OCCUPANCY_EXTREME.engine : 'RTX 4090',
          state: 'up',
          queue: busy ? 1 : 0,
          vram: { used: busy ? 18.4 : 6.1, total: 24 },
          ...(s && BUSY[s] ? { busy: BUSY[s] } : {}),
        },
        ...(s === 'home-form'
          ? [{ id: 'eng-sub', label: '서브 GPU', state: 'up' as const, queue: 0, vram: { used: 3.2, total: 12 } }]
          : []),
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

/** WF-002 실행 기록: 상세 워크플로를 돌린 끝난 작업(최근 것일수록 앞). 값은 파일 값과 다른 칸만. */
/** GAL-002 휴지통: 기본 몇 장, 극한은 120장(30일에 걸쳐 남은 날 0~29). */
const trashOf = (s: Scenario): AssetDto[] =>
  s === 'trash-many'
    ? Array.from({ length: 120 }, (_, i) => ({
        ...(assets[i % assets.length] as AssetDto),
        id: `trash-x${i}`,
        location: 'trash' as const,
        trashedAt: T0 - (i % 30) * 86_400_000,
      }))
    : assets.slice(4).map((a) => ({ ...a, location: 'trash' as const, trashedAt: T0 }));

/** JOB-002 극한(방장): 이름 상한 무공백 워크플로 · 극단 세로 · 큰 단계 수 · 멈춤 버튼과 HUD가 한 칸에. */
const runningExtreme: JobDto = {
  ...running,
  id: 'jx',
  custom: 'cx',
  aspect: OCCUPANCY_EXTREME.aspect,
  width: 768,
  height: 1344,
  step: OCCUPANCY_EXTREME.step,
  steps: OCCUPANCY_EXTREME.steps,
  eta: 359_999,
};
const customsOf = (s: Scenario): CustomDto[] =>
  s === 'home-form'
    ? formCustoms()
    : s === 'generating-extreme'
      ? [...customs, { ...(customs[0] as CustomDto), id: 'cx', name: OCCUPANCY_EXTREME.workflow }]
      : customs;

const historyJobs: JobDto[] = assets.slice(0, 8).map((a, i) => ({
  ...running,
  id: a.jobId,
  prompt: a.prompt,
  status: 'done',
  progress: 1,
  workflow: 'local:edit/head-swap.json',
  assetIds: [a.id],
  createdAt: T0 - i * 47 * 60_000,
  values: { '5.text': a.prompt, ...(i % 2 ? { '8.steps': 20 + i } : {}) },
}));

const GB = 2 ** 30; // 화면과 같은 이진 단위
const MODEL_FILES: ModelFileDto[] = [
  { kind: 'diffusion_models', name: 'flux1-dev.safetensors', bytes: 23.8 * GB, engines: ['local'] },
  { kind: 'text_encoders', name: 't5xxl_fp16.safetensors', bytes: 9.8 * GB, engines: ['local'] },
  // 하위 폴더에 정리해 둔 파일(WF-002 내 파일 연결 · 폴더별 탐색)
  { kind: 'text_encoders', name: 'clip/clip_l.safetensors', bytes: 0.2 * GB, engines: ['local'] },
  { kind: 'text_encoders', name: 'clip/t5xxl_fp8_scaled.safetensors', bytes: 4.9 * GB, engines: ['local'] },
  { kind: 'checkpoints', name: 'sdxl/sd_xl_base_1.0.safetensors', bytes: 6.9 * GB, engines: ['local'] },
  { kind: 'vae', name: 'ae.safetensors', bytes: 0.3 * GB, engines: ['local'] },
  { kind: 'loras', name: 'style/film-grain.safetensors', bytes: 0.2 * GB, engines: ['local'] },
];
const LORA_DIRS = ['flux/', 'flux/', 'sdxl/style/', 'qwen/', ''];
const LORA_NAMES = [
  'film-grain',
  'detail-tweaker',
  'anime-lineart',
  'cinematic-light',
  'watercolor',
  'add-detail-xl',
  'pixel-art',
];
/** 많은 모델: 종류 여럿, LoRA는 한 쪽(50개)을 넘겨 '더 보기'까지 보인다. 긴 이름·하위 폴더 포함. */
const MANY_FILES: ModelFileDto[] = [
  ...MODEL_FILES,
  ...Array.from({ length: 73 }, (_, i) => ({
    kind: 'loras',
    name: `${LORA_DIRS[i % LORA_DIRS.length]}${LORA_NAMES[i % LORA_NAMES.length]}-v${1 + Math.floor(i / LORA_NAMES.length)}.safetensors`,
    bytes: (300 - i * 3) * 2 ** 20,
    engines: ['local'],
  })),
  // 긴 이름 하나: 줄임표·툴팁 확인용
  {
    kind: 'loras',
    name: 'flux/Huihui-Qwen3-VL-8B-Instruct-abliterated-detail-tweaker-xl_int8_convrot.safetensors',
    bytes: 412 * 2 ** 20,
    engines: ['local'],
  },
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
    disks: [
      {
        id: 'nvme',
        name: 'nvme',
        engine: 'local',
        label: 'RTX 4090',
        total: 2000 * GB,
        free: (s === 'disk-full' ? 3 : 812) * GB,
      },
      ...(s === 'models-many'
        ? [{ id: 'sys', name: '', engine: 'local', label: 'RTX 4090', total: 466 * GB, free: 78 * GB }]
        : []),
    ],
    roots: list.length
      ? s === 'models-many'
        ? [
            {
              path: '/run/media/me/nvme/ai-model-nvme',
              disk: 'nvme',
              bytes: sumBytes(list.slice(0, half)),
              files: half,
            },
            {
              path: '/home/me/GenRel/comfyui/models',
              disk: 'sys',
              bytes: sumBytes(list.slice(half)),
              files: list.length - half,
            },
          ]
        : [{ path: '/srv/ai/models', disk: 'nvme', bytes: sumBytes(list), files: list.length }]
      : [],
    files: list.length,
    bytes: sumBytes(list),
    unknown: 0,
    unreadable: [],
    truncated: false,
  };
};
/** host와 같은 알고리즘(contracts)을 쓴다. 정렬은 요청마다 하지만 스토리 데이터는 작다. */
const modelFiles = (s: Scenario, qs: URLSearchParams): ModelFilePageDto | undefined => {
  const list = filesOf(s);
  if (!list) return undefined;
  const query = parseModelFileQuery(qs);
  return pageModelFiles([...list].sort(MODEL_FILE_ORDER[query.sort]), query);
};

/** SHARE-006 피드: 서클 다섯 명이 고루 올린 하루(프롬프트 있음·없음, 방장·나·긴 이름). 시각은 지금 기준이라 「12분 전」처럼 읽힌다. */
const circleItems = (now = Date.now()) => [
  {
    id: 'c1',
    createdAt: now - 72e4,
    name: '지수',
    host: false,
    mine: false,
    removable: false,
    settings: { prompt: '비 오는 골목, 네온 간판, 젖은 아스팔트, 35mm 필름' },
  },
  {
    id: 'c2',
    createdAt: now - 36e5,
    host: true,
    mine: false,
    removable: false,
    settings: { prompt: '겨울 숲 오두막, 수채화, 따뜻한 창문 불빛' },
  },
  { id: 'c3', createdAt: now - 54e5, name: '하린', host: false, mine: false, removable: false },
  {
    id: 'c4',
    createdAt: now - 9e6,
    name: '민지',
    host: false,
    mine: true,
    removable: true,
    settings: { prompt: '노을 지는 바닷가, 필름 사진, 역광 실루엣' },
  },
  {
    id: 'c5',
    createdAt: now - 864e5,
    name: '아주긴닉네임을쓰는친구스무자',
    host: false,
    mine: false,
    removable: false,
    settings: { prompt: '고양이 우주비행사, 픽사 스타일' },
  },
];
type FakeShared = { id: string; name?: string; host: boolean; mine: boolean };
const authorKey = (i: FakeShared) => (i.host ? 'host' : `a-${i.name ?? 'gone'}`);
/**
 * SHARE-010 댓글 · SHARE-011 메시지: 서버가 살아 있는 동안 기억하는 메모리(시나리오별). 서클 시나리오만 처음 글이 있다.
 * 나는 a-민지(서클의 내 것), 방장은 host.
 */
const ME = 'a-민지';
const talk = (() => {
  const seeded = (s: string) => s === 'shared-circle';
  const comments = new Map<string, { id: string; item: string; author: string; text: string; at: number }[]>();
  let seq = 0;
  const now = Date.now();
  const commentList = (s: string) => {
    if (!comments.has(s))
      comments.set(
        s,
        seeded(s)
          ? [
              { id: 'k1', item: 'c1', author: 'host', text: '색감 미쳤다', at: now - 6e5 },
              { id: 'k2', item: 'c1', author: ME, text: '이 골목 어디야?', at: now - 3e5 },
              { id: 'k3', item: 'c1', author: 'a-지수', text: '네온 반사 '.repeat(50).slice(0, 300), at: now - 2e5 },
              { id: 'k4', item: 'c4', author: 'a-지수', text: '이 노을 어디서 찍었어? 색이 너무 좋다', at: now - 9e4 },
            ]
          : [],
      );
    return comments.get(s) ?? [];
  };
  return {
    commentsOn: (s: string, item: string) => commentList(s).filter((c) => c.item === item),
    comments: (s: string, item: string) =>
      commentList(s)
        .filter((c) => c.item === item)
        .map((c) => ({
          id: c.id,
          author: c.author,
          text: c.text,
          at: c.at,
          mine: c.author === ME,
          removable: c.author === ME,
        })),
    addComment: (s: string, item: string, text: string) => {
      const c = { id: `k${++seq}x`, item, author: ME, text, at: Date.now() };
      commentList(s).push(c);
      return { id: c.id, author: ME, text, at: c.at, mine: true, removable: true };
    },
    all: commentList,
    removeComment: (s: string, id: string) => {
      comments.set(
        s,
        commentList(s).filter((c) => c.id !== id),
      );
    },
  };
})();
/** SHARE-012 좋아요: 시나리오별 「item:author」 집합. 서클은 내 그림(c4)에 방장·지수가 눌러 둔 상태로 시작. */
const likes = (() => {
  const sets = new Map<string, Map<string, number>>();
  const of = (s: string) => {
    if (!sets.has(s)) {
      const now = Date.now();
      sets.set(
        s,
        new Map(
          s === 'shared-circle'
            ? [
                ['c4:host', now - 4e5],
                ['c4:a-지수', now - 6e4],
                ['c1:host', now - 5e5],
              ]
            : [],
        ),
      );
    }
    return sets.get(s) as Map<string, number>;
  };
  const state = (s: string, item: string) => {
    const keys = [...of(s).keys()].filter((k) => k.startsWith(`${item}:`));
    return { likes: keys.length, liked: of(s).has(`${item}:${ME}`) };
  };
  return {
    state,
    set: (s: string, item: string, on: boolean) => {
      if (on) of(s).set(`${item}:${ME}`, Date.now());
      else of(s).delete(`${item}:${ME}`);
      return state(s, item);
    },
    /** 5: 내 그림에 남이 남긴 좋아요·댓글, 최신 순. */
    activity: (s: string, mine: ReadonlySet<string>) =>
      [
        ...[...of(s)].flatMap(([k, at]) => {
          const [item = '', author = ''] = k.split(':');
          return mine.has(item) && author !== ME ? [{ id: `like:${k}`, kind: 'like', author, item, at }] : [];
        }),
        ...talk
          .all(s)
          .filter((c) => mine.has(c.item) && c.author !== ME)
          .map((c) => ({
            id: `comment:${c.id}`,
            kind: 'comment',
            author: c.author,
            item: c.item,
            at: c.at,
            text: c.text,
          })),
      ].sort((a, b) => b.at - a.at),
  };
})();
const LIKE_PATH = /^\/api\/(?:share|member)\/gallery\/([\w-]+)\/like$/;
const ACTIVITY_PATH = /^\/api\/(?:share|member)\/activity$/;
const COMMENT_PATH = /^\/api\/(?:share|member)\/gallery\/([\w-]+)\/comments(?:\/([\w-]+))?$/;
type Reply = (status: number, body?: unknown) => void;
type WithText = (fn: (text: string) => unknown) => void;
function commentRoute(
  s: string,
  method: string | undefined,
  item: string,
  id: string,
  reply: Reply,
  withText: WithText,
) {
  if (method === 'DELETE') {
    talk.removeComment(s, id);
    reply(204);
  } else if (method === 'POST') withText((text) => talk.addComment(s, item, text));
  else reply(200, talk.comments(s, item));
}
/** 댓글·메시지 요청이면 처리하고 true. 본문이 있는 요청은 다 읽은 뒤 답한다. */
function socialRespond(s: string, req: Connect.IncomingMessage, res: import('node:http').ServerResponse): boolean {
  const path = (req.url ?? '').split('?')[0] ?? '';
  const c = COMMENT_PATH.exec(path);
  const d = DM_PATH.test(path);
  const l = LIKE_PATH.exec(path);
  const a = ACTIVITY_PATH.test(path);
  if (!c && !d && !l && !a) return false;
  const reply = (status: number, body?: unknown) => {
    res.statusCode = status;
    res.setHeader('content-type', 'application/json');
    res.end(body === undefined ? '' : JSON.stringify(body));
  };
  if (l || a) {
    const mine = new Set(sharedItems(s as Scenario).flatMap((i) => (i.mine ? [i.id] : [])));
    reply(200, l ? likes.set(s, l[1] ?? '', req.method === 'PUT') : likes.activity(s, mine));
    return true;
  }
  const withText = (fn: (text: string) => unknown) => {
    let raw = '';
    req.on('data', (x) => {
      raw += x;
    });
    req.on('end', () => reply(200, fn(String(JSON.parse(raw || '{}').text ?? '').trim())));
  };
  if (c) commentRoute(s, req.method, c[1] ?? '', c[2] ?? '', reply, withText);
  else {
    let raw = '';
    req.on('data', (x) => {
      raw += x;
    });
    req.on('end', () => {
      dmRespond(s, req.method, path, JSON.parse(raw || 'null')).then(([status, body]) => reply(status, body));
    });
  }
  return true;
}

/** SHARE-009 PATCH /profiles/me: 서버가 살아 있는 동안 내 소개·아바타를 기억한다(e2e가 저장→다시 읽기를 본다). */
const myEdit: { bio?: string; avatar?: string | null } = {};
const BIOS: Record<string, string> = { 지수: '네온·비·필름 그레인 좋아함', 민지: '노을 수집가 · 매일 한 장' };
const AVATARS: Record<string, string> = { 지수: 'c1', 민지: 'c4' };
const applyEdit = (p: Record<string, unknown>) => {
  if (myEdit.bio !== undefined) p.bio = myEdit.bio || undefined;
  if (myEdit.avatar !== undefined) p.avatar = myEdit.avatar ?? undefined;
};
const profilesOf = (items: readonly FakeShared[], rich: boolean, ownerSide: boolean) => {
  const out = new Map<string, Record<string, unknown>>();
  // SHARE-009 6: 방장은 안 올렸어도 늘 있다(실제 host와 같게). 빈 방에서도 참여자가 방장에게 말을 건다.
  out.set('host', { author: 'host', host: true, mine: ownerSide, posts: 0 });
  for (const i of items) {
    const key = authorKey(i);
    const p = out.get(key) ?? {
      author: key,
      ...(i.name ? { name: i.name } : {}),
      host: i.host,
      mine: i.mine,
      posts: 0,
      ...(rich && i.name && BIOS[i.name] ? { bio: BIOS[i.name], avatar: AVATARS[i.name] } : {}),
    };
    p.posts = (p.posts as number) + 1;
    if (i.mine) applyEdit(p);
    out.set(key, p);
  }
  return [...out.values()];
};
const sharedItems = (s: Scenario) =>
  s === 'shared-empty'
    ? []
    : s === 'shared-circle'
      ? circleItems()
      : s === 'shared-extreme'
        ? feedExtremeItems()
        : [
            {
              id: 's1',
              createdAt: T0,
              name: '민지',
              host: false,
              mine: true,
              removable: true,
              settings: { prompt: '노을 지는 바닷가, 필름 사진' },
            },
            { id: 's2', createdAt: T0 - 6e5, host: true, mine: false, removable: false },
            {
              id: 's3',
              createdAt: T0 - 9e5,
              name: '아주긴닉네임을쓰는친구스무자',
              host: false,
              mine: false,
              removable: false,
            },
          ];

/** CUS-001 친구에게 연 칸: 기본은 프롬프트 하나, 엔진 둘 방은 박스 글까지 연 워크플로(WF-002 객체 안 칸). */
function memberOptions(s: Scenario): { exposed: string[]; options: WorkflowDetailDto['options'] } {
  if (s !== 'member-two-engines') return { exposed: ['프롬프트'], options: [] };
  const options = workflow.options.filter((o) => o.kind === 'text');
  return { exposed: options.map((o) => o.key), options };
}
/** SHARE-001 참여자 작업: 시나리오 이름이 곧 맨 앞 작업의 상태(기본은 다 만든 것 1장). */
const doneJob: JobDto = { ...running, id: 'mj1', status: 'done', assetIds: assets.slice(0, 1).map((a) => a.id) };
const memberJobs = (s: Scenario): JobDto[] =>
  s === 'member-running' || s === 'member-two-engines'
    ? [{ ...running, id: 'mj2', preview: true }, doneJob]
    : s === 'member-waiting-extreme'
      ? [{ ...waitingJob('mj4', OCCUPANCY_EXTREME.ahead), custom: 'w1', aspect: OCCUPANCY_EXTREME.aspect }, doneJob]
      : s === 'member-failed'
        ? [{ ...running, id: 'mj3', status: 'failed', error: 'job.noOutput', progress: 1 }, doneJob]
        : [doneJob];
/** HOST-001 참여자에게 보이는 엔진: 기본 1대(고르기 없음), 2대 시나리오는 하나가 바쁘고 하나는 꺼짐. */
const memberEngines = (s: Scenario) =>
  s === 'member-two-engines'
    ? [
        ...health(true).engines,
        { id: 'eng-sub', label: '서브 GPU', state: 'up', queue: 0, vram: { used: 3.2, total: 12 } },
        { id: 'eng-off', label: '노트북', state: 'down', queue: 0 },
      ]
    : health(s === 'member-running' || !!BUSY[s], false, s).engines;

/** 경로는 contracts의 API 표가 원본. 시나리오별 응답만 여기서 정한다(표 기반, 분기 없음). */
export const ROUTES = {
  // SHARE-003 참여자 앱: 공개 워크플로 하나, 내 작업 하나(결과 1장).
  [API.memberMe]: () => ({ name: '민지', room: 'bitten-KKA' }),
  [API.memberWorkflows]: (s: Scenario) => [
    {
      id: 'w1',
      name: s === 'member-waiting-extreme' ? OCCUPANCY_EXTREME.workflow : '인물 사진',
      ...memberOptions(s),
    },
  ],
  [API.memberJobs]: (s: Scenario) => memberJobs(s),
  [API.memberShelf]: () => ({ favorites: [], trash: [] }),
  [API.memberEngines]: (s: Scenario) => memberEngines(s),
  [API.health]: (s: Scenario) =>
    health(s === 'generating' || s === 'generating-extreme' || !!BUSY[s], NO_ENGINE.includes(s), s),
  [API.engines]: (s: Scenario) => enginesOf(s),
  [API.discover]: (s: Scenario) => (s === 'engines-found' ? [{ url: 'http://127.0.0.1:8188', version: '0.3.60' }] : []),
  [API.workflows]: (s: Scenario) => (s === 'workflows-empty' ? [] : s === 'workflows-long' ? longRows : [workflowRow]),
  [API.customs]: (s: Scenario) => customsOf(s),
  [API.jobs]: (s: Scenario) =>
    s === 'workflow-history'
      ? historyJobs
      : s === 'workflow-history-running'
        ? [{ ...running, id: 'job-wf-live', workflow: 'local:edit/head-swap.json', progress: 0.4 }, ...historyJobs]
        : s === 'generating'
          ? [running]
          : s === 'generating-extreme'
            ? [runningExtreme]
            : s === 'owner-waiting'
              ? [{ ...waitingJob('jw', 1), custom: 'c1', aspect: '16:9', width: 1344, height: 768 }]
              : [],
  [API.assets]: (s: Scenario, qs?: URLSearchParams) =>
    qs?.get('location') === 'trash'
      ? trashOf(s)
      : qs?.get('location') === 'vault'
        ? assets.slice(0, 3).map((a) => ({ ...a, location: 'vault' as const }))
        : library,
  [API.storage]: (s: Scenario) => storage(s),
  [API.space]: (s: Scenario) => {
    const free = (s === 'disk-full' ? 3 : 812) * GB;
    return {
      disk: { id: 'nvme', name: 'nvme' },
      total: 2000 * GB,
      free,
      parts: { library: 22e6, trash: 0, vault: 0, models: 0 },
      low: free < 5 * GB,
    };
  },
  [API.plan]: (s: Scenario) =>
    s === 'idle'
      ? { tier: 'free', reportConsent: 'unasked', locked: [], dev: { paywall: 'off' } }
      : s === 'plan-free'
        ? { tier: 'free', reportConsent: 'denied', locked: ['multiEngine', 'mcp', 'share'] }
        : s === 'plan-pro' || s === 'plan-grace'
          ? {
              tier: 'pro',
              reportConsent: 'granted',
              locked: [],
              ...(s === 'plan-grace' && { graceEndsAt: Date.now() + 2 * 86_400_000 }),
            }
          : { tier: 'trial', trialEndsAt: Date.now() + 9 * 86_400_000, reportConsent: 'unasked', locked: [] },
  [API.remote]: () => ({ tailscale: 'running', url: 'https://bitten.example.ts.net', ip: '100.64.0.7' }),
  [API.assist]: (s: Scenario) =>
    s === 'assist'
      ? {
          enabled: true,
          activeId: 'home',
          links: [
            { id: 'home', name: 'localhost:11434', url: 'http://localhost:11434', model: 'qwen3:8b' },
            { id: 'pc', name: '작업실 PC', url: 'http://100.92.27.37:8080', model: 'gemma-e2b', keyHint: '••••a1b2' },
          ],
        }
      : { enabled: false, links: [] },
  [API.modelKinds]: (s: Scenario) => {
    const list = filesOf(s);
    return list && modelKinds(list);
  },
  [API.modelFiles]: (s: Scenario, qs: URLSearchParams = new URLSearchParams()) => modelFiles(s, qs),
} satisfies Partial<Record<(typeof API)[keyof typeof API], (s: Scenario, qs?: URLSearchParams) => unknown>>;

/** 비밀 폴더 상태: 시나리오 이름이 곧 상태(설정 전·잠김·열림). 다른 시나리오는 설정 전. */
const VAULT_PATH = API.vault;
const vault = (s: Scenario) => ({
  configured: s === 'vault-locked' || s === 'vault-open',
  unlocked: s === 'vault-open',
});

/** api.ts가 원본인 경로(엔진 id는 위 health의 'local'). */
const OFFICIAL_PATH = apiPath(API.official, { id: 'local' });
const DOWNLOADS_PATH = API.modelDownloads;
const LINKS_PATH = apiPath(API.modelLinks, { id: 'local' });

const FILE = new RegExp(
  `^(${API.assets}/[\\w-]+/file|${API.memberAssetFile.replace(':id', '[\\w-]+')}|${API.memberGalleryItemFile.replace(':id', '[\\w-]+')}|${API.sharedItemFile.replace(':id', '[\\w-]+')}|${API.jobs}/[\\w-]+/preview|${API.memberJobPreview.replace(':id', '[\\w-]+')}|${OFFICIAL_PATH}/thumb/[\\w.-]+)`,
);

/** host pageOf와 같은 쪽 규칙(after 다음부터 limit장, 못 찾으면 offset). */
function pageOfFake<T extends { id: string }>(items: readonly T[], qs: URLSearchParams): T[] {
  const at = items.findIndex((i) => i.id === qs.get('after'));
  const from = at >= 0 ? at + 1 : Number(qs.get('offset') ?? 0);
  const limit = qs.get('limit');
  return items.slice(from, limit ? from + Number(limit) : undefined);
}

/** 피드 극한: 서클 그대로에 본문 상한·무공백 본문·채널 지정. */
const feedExtremeItems = () =>
  circleItems().map((i, n) => ({
    ...i,
    body: n % 2 ? FEED_EXTREME.unbroken : FEED_EXTREME.body,
    channel: `ch${n % FEED_EXTREME.channels.length}`,
  }));
const feedChannels = (s: Scenario) =>
  s === 'shared-extreme'
    ? FEED_EXTREME.channels.map((name, i) => ({
        id: `ch${i}`,
        name,
        owner: 'host',
        mine: i % 2 === 0,
        editable: i % 2 === 0,
      }))
    : [];

/** SHARE-006·009 공용 갤러리·프로필(스키마 없는 응답이라 표 밖). */
function sharedRespond(s: Scenario, path: string, qs: URLSearchParams): { type: string; body: string } | undefined {
  if (path === API.memberChannels || path === API.sharedChannels)
    return { type: 'application/json', body: JSON.stringify({ channels: feedChannels(s), remaining: 3 }) };
  if (path === API.memberGallery || path === API.sharedGallery)
    return {
      type: 'application/json',
      body: JSON.stringify(
        pageOfFake(
          sharedItems(s).filter((i) => qs.get('only') !== 'mine' || i.mine),
          qs,
        ).map((i) => ({
          ...i,
          author: authorKey(i),
          comments: talk.commentsOn(s, i.id).length,
          ...likes.state(s, i.id),
        })),
      ),
    };
  // SHARE-009 프로필: 방장 + 올린 사람마다 하나. 서클 시나리오는 아바타·소개가 있다.
  if (path === API.memberProfiles || path === API.sharedProfiles)
    return {
      type: 'application/json',
      body: JSON.stringify(profilesOf(sharedItems(s), s === 'shared-circle', path === API.sharedProfiles)),
    };
  return undefined;
}

function respond(s: Scenario, path: string, qs: URLSearchParams): { type: string; body: string } | undefined {
  if (FILE.test(path)) return { type: 'image/svg+xml', body: art(path) };
  // SHARE-001 설정 칸: 켜짐 · 공개 1개 · 참여자 1명(ShareStateDto는 스키마 없는 응답이라 표 밖).
  if (path === API.share)
    return {
      type: 'application/json',
      body: JSON.stringify({
        enabled: true,
        tag: 'KKA',
        published: [customs[0]?.id],
        members: [{ id: 'm1', name: '민지', joinedAt: 0, paused: false }],
      }),
    };
  const shared = sharedRespond(s, path, qs);
  if (shared) return shared;
  // MCP-001 4: 스키마 없는 응답이라 표 밖.
  if (path === API.mcpStatus)
    return {
      type: 'application/json',
      body: JSON.stringify({ tokenSet: true, lastClient: { name: 'Claude Desktop', at: Date.now() - 180_000 } }),
    };
  // 방 이름 정본(참여자 화면의 {host}): 매니페스트 name.
  if (path === API.appManifest) return { type: 'application/json', body: JSON.stringify({ name: 'bitten-KKA' }) };
  if (path === API.assetsChildren) return { type: 'application/json', body: JSON.stringify({ count: 1 }) };
  if (path === VAULT_PATH) return { type: 'application/json', body: JSON.stringify(vault(s)) };
  if (path === apiPath(API.workflow, { workflowId: workflow.id }))
    return { type: 'application/json', body: JSON.stringify(blocked(s)) };
  if (path === OFFICIAL_PATH) return { type: 'application/json', body: JSON.stringify(OFFICIAL) };
  if (path === API.assistChat) return { type: 'text/event-stream', body: ASSIST_REPLY };
  if (path === DOWNLOADS_PATH) return { type: 'application/json', body: '[]' };
  // 연결 저장은 화면 흐름만 검수한다(가짜 host는 상태를 바꾸지 않는다).
  if (path === LINKS_PATH) return { type: 'application/json', body: '{}' };
  const route = ROUTES[path as keyof typeof ROUTES] as ((s: Scenario, qs: URLSearchParams) => unknown) | undefined;
  const body = route?.(s, qs);
  return body === undefined ? undefined : { type: 'application/json', body: JSON.stringify(body) };
}

/** ASSIST-001: 도우미 답 한 번(생각 → 글 → 프롬프트 코드 블록). 스트림 대신 한 번에 보낸다. */
const ASSIST_REPLY = [
  { type: 'thinking', text: '바닷가 노을 · 빛의 방향 · 분위기를 정한다.' },
  { type: 'delta', text: '노을 진 바닷가라면 **빛의 방향**과 **수평선 위치**를 먼저 정하면 좋아요.\n\n' },
  { type: 'delta', text: '- 낮은 역광으로 물결에 금빛 반사\n- 수평선은 아래 3분의 1\n\n' },
  {
    type: 'delta',
    text: '```\ngolden hour seascape, low sun backlight, glittering waves, wide angle, soft haze, cinematic color grading\n```',
  },
  { type: 'done' },
]
  .map((e) => `data: ${JSON.stringify(e)}\n\n`)
  .join('');

/** id마다 다른 색의 그라데이션. 실제 사진 대신 화면 구성만 검수한다. */
function art(path: string): string {
  const h = [...path].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 360, 7);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 100 100"><defs><linearGradient id="g" x2="1" y2="1"><stop offset="0" stop-color="hsl(${h},60%,62%)"/><stop offset="1" stop-color="hsl(${(h + 70) % 360},50%,28%)"/></linearGradient></defs><rect width="100" height="100" fill="url(#g)"/></svg>`;
}

/** UI-007 가장 나쁜 값: 사람이 읽는 이름을 모두 띄어쓰기 없는 긴 글자로 늘린다(쿠키 bitten-data=long). id·경로는 그대로 둔다. */
const SHOWN = new Set(['name', 'title', 'label', 'prompt', 'description', 'dir']);
const UNBROKEN = '_wan2.2_i2v_A14B_high_noise_fp8_scaled_아주긴이름'.repeat(3);
const lengthen = (json: string) =>
  JSON.stringify(JSON.parse(json), (key, v) => (SHOWN.has(key) && typeof v === 'string' && v ? v + UNBROKEN : v));

type Hit = ReturnType<typeof respond>;
const respondUrl = (s: Scenario, url: string) => {
  const [path = '', search = ''] = url.split('?');
  return respond(s, path, new URLSearchParams(search));
};
const statusOf = (hit: Hit, s: Scenario) => {
  if (hit) return 200;
  return s === 'offline' ? 503 : 404;
};
// 긴 데이터 쿠키면 JSON 본문의 보이는 글자를 늘린다.
const bodyOf = (hit: Hit, cookie: string | undefined) => {
  if (!hit) return '{}';
  const long = cookie?.includes('bitten-data=long') && hit.type === 'application/json';
  return long ? lengthen(hit.body) : hit.body;
};

const middleware: Connect.NextHandleFunction = (req, res, next) => {
  const url = req.url ?? '';
  if (!url.startsWith('/api/')) return next(); // API 표 밖 경로는 Storybook이 처리
  if (req.method === 'PATCH' && (url === API.memberProfileMe || url === API.sharedProfileMe))
    return saveProfile(req, res);
  if (url.startsWith(API.events)) return void res.writeHead(204).end(); // SSE 없음 → 폴링
  const s = (req.headers.cookie?.match(/bitten-scenario=([\w-]+)/)?.[1] ?? 'idle') as Scenario;
  if (s !== 'offline' && s !== 'shared-closed' && socialRespond(s, req, res)) return;
  // SHARE-006 10: 방장 Pro가 끝나면 공용 갤러리는 402.
  if (s === 'shared-closed' && (url.startsWith(API.memberGallery) || url.startsWith(API.sharedGallery)))
    return void res
      .writeHead(402, { 'content-type': 'application/json' })
      .end(JSON.stringify({ code: 'plan.proRequired', message: 'pro' }));
  const hit = s === 'offline' ? undefined : respondUrl(s, url);
  res.statusCode = statusOf(hit, s);
  res.setHeader('content-type', hit?.type ?? 'application/json');
  res.end(bodyOf(hit, req.headers.cookie));
};

function saveProfile(req: Connect.IncomingMessage, res: import('node:http').ServerResponse) {
  let raw = '';
  req.on('data', (c) => {
    raw += c;
  });
  req.on('end', () => {
    Object.assign(myEdit, JSON.parse(raw || '{}'));
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ author: 'a-me', host: false, mine: true, posts: 0, ...myEdit }));
  });
}

/** 개발 서버와 빌드본 미리보기 서버 모두에 같은 가짜 host를 붙인다. */
export function fakeHost(): Plugin {
  return {
    name: 'bitten-fake-host',
    configureServer: (server) => void server.middlewares.use(middleware),
    configurePreviewServer: (server) => void server.middlewares.use(middleware),
  };
}
