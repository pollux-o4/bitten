// 단계(열)와 노드 이름 표.
/** 한 단계의 노드가 이 수를 넘으면 서브그래프로 접는다. */
export const SUBGRAPH_THRESHOLD = 5;

export const STAGES = [
  { id: 'model', title: '모델', color: '#3f789e' },
  { id: 'input', title: '입력', color: '#8A8' },
  { id: 'condition', title: '조건', color: '#b58b2a' },
  { id: 'sample', title: '샘플링', color: '#a1309b' },
  { id: 'output', title: '출력', color: '#b06634' },
] as const;
export type Stage = (typeof STAGES)[number]['id'];

export const STAGE_OF: Record<string, Stage> = {
  UNETLoader: 'model',
  CLIPLoader: 'model',
  VAELoader: 'model',
  LoraLoaderModelOnly: 'model',
  ModelSamplingAuraFlow: 'model',
  QwenImage21Cache: 'model',
  LoadImage: 'input',
  ImageScale: 'input',
  ImagePadForOutpaint: 'input',
  VAEEncode: 'input',
  EmptySD3LatentImage: 'input',
  EmptyLatentImage: 'input',
  CLIPTextEncode: 'condition',
  ConditioningZeroOut: 'condition',
  TextEncodeQwenImage21: 'condition',
  Krea2EditGroundedEncode: 'condition',
  Krea2EditModelPatch: 'condition',
  VAEDecode: 'output',
  SaveImage: 'output',
};

/** 역할 이름(작업 그래프의 노드 키) → 제목. 없으면 노드 종류로 정한다. */
export const TITLE_BY_KEY: Record<string, string> = {
  model: '모델',
  lora: 'LoRA',
  clip: '텍스트 인코더',
  vae: 'VAE',
  cache: 'Qwen 캐시',
  source: '원본 이미지',
  source_scale: '원본 크기 맞춤',
  source_latent: '원본 잠재',
  reference: '참고 이미지',
  reference_scale: '참고 크기 맞춤',
  reference_frame: '포즈 캔버스',
  reference_latent: '참고 잠재',
  latent: '빈 잠재',
  patch: 'Krea 편집 패치',
  encode: '프롬프트',
  negative: '빈 부정 조건',
  noise: '노이즈',
  guider: '가이더',
  sigmas: '시그마',
  sampler_select: '샘플러 종류',
  sampler: '샘플러',
  decode: '디코드',
  save: '저장',
};
export const TITLE_BY_TYPE: Record<string, string> = {
  UNETLoader: '모델',
  CLIPLoader: '텍스트 인코더',
  VAELoader: 'VAE',
  ModelSamplingAuraFlow: '샘플링 이동',
  CLIPTextEncode: '프롬프트',
  TextEncodeQwenImage21: '프롬프트',
  ConditioningZeroOut: '빈 부정 조건',
  EmptySD3LatentImage: '빈 잠재',
  EmptyLatentImage: '빈 잠재',
  KSampler: '샘플러',
  VAEDecode: '디코드',
  SaveImage: '저장',
};
