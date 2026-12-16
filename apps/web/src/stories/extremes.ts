// 극한 값의 단일 원본: Storybook 스토리(CDD)와 e2e 시드가 같은 값을 쓴다.

/** 워크플로 JSON을 통째로 프롬프트에 붙여 넣은 경우: 수천 자, 줄바꿈·따옴표·긴 무공백 토큰. */
export const WORKFLOW_PROMPT = JSON.stringify(
  Object.fromEntries(
    Array.from({ length: 24 }, (_, i) => [
      String(i),
      {
        class_type: 'CreateBoundingBoxes',
        inputs: { desc: `A knight in moss-covered armour, line ${i}\n"ALL THAT FADES"`, palette: [] },
      },
    ]),
  ),
);
/** 띄어쓰기 없는 긴 값(줄바꿈 기회가 없는 글자). */
const UNBROKEN_PROMPT = 'x'.repeat(3000);
const LONG_MODEL = 'very-long-model-name-without-any-breaks-'.repeat(4);
/** 극단 비율: 16:1 파노라마·1:16 세로. */
const PANORAMA = { width: 4096, height: 256 } as const;
const TOWER = { width: 256, height: 4096 } as const;

/** 함께 쓰기 극한(JOB-002 엔진 점유): 이름 상한(MEMBER_NAME_MAX=20) 무공백 · 긴 엔진 이름 · 큰 수. */
export const OCCUPANCY_EXTREME = {
  name: 'Wolfeschlegelsteinha',
  engine: 'Radeon RX 9070 XT Workstation Edition 16GB',
  ahead: 128,
  step: 9999,
  steps: 10000,
  /** 워크플로 파일 이름 그대로(Name 상한 80자, 밑줄로 이어 줄바꿈 기회 없음) · 극단 세로 비율. */
  workflow: 'SDXL_Portrait_FaceDetailer_HandFix_4xUltraSharpUpscale_FilmGrain_v2_experimental',
  aspect: '9:16',
} as const;

/** 뷰어 극한 세트: 앞에서부터 JSON 프롬프트 → 무공백 파노라마 → 세로 사진. */
const ENHANCED_PROMPT =
  `${'A photograph of a young woman in a yellow sundress lying on a yellow-and-white gingham picnic mat by the Han River, holding a red apple to her open mouth, an open book beside her, willow trees and a city skyline behind. '.repeat(4)}`.trim();

export const VIEWER_EXTREMES = [
  { prompt: WORKFLOW_PROMPT, model: LONG_MODEL },
  { prompt: UNBROKEN_PROMPT, ...PANORAMA },
  { ...TOWER },
  // GEN-001 실제 프롬프트: 짧은 요청이 LLM 인핸서를 거쳐 긴 영어 캡션이 된 경우.
  { prompt: '돗자리에서 책 읽는 여성, 한강 공원', usedPrompt: ENHANCED_PROMPT },
] as const;

/** 피드 극한(SHARE-013): 채널 이름 상한(CHANNEL_NAME_MAX=24) 무공백 · 채널 많음 · 본문 상한(POST_TEXT_MAX=1000). */
export const FEED_EXTREME = {
  channels: [
    'Wolfeschlegelsteinhausen',
    '주말에올린그림모아보는채널이름스물넷',
    'cyberpunk',
    '풍경',
    '인물',
    'SDXL_FaceDetailer_Tests',
    '밈',
    'night-city-neon-rain-35mm',
  ],
  body: `${'비 오는 골목의 네온 간판이 젖은 아스팔트에 번지는 장면. '.repeat(30)}`.slice(0, 1000),
  unbroken: 'x'.repeat(400),
} as const;
