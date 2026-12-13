// goal-onboarding/m5 · WF-002: 엔진 공식 템플릿을 workflows/comfyui_official/로.
import * as v from 'valibot';

/** 원격(R)·받은 시점(B)·현재 파일(C) 해시 비교 결과. */
export const OfficialState = v.picklist(['new', 'deleted', 'update', 'modified', 'current']);
export type OfficialState = v.InferOutput<typeof OfficialState>;

/** GET /api/engines/:id/official → OfficialWorkflowDto[]. */
export const OfficialWorkflowDto = v.object({
  /** comfyui_official/ 아래 상대 경로(예: 'image/flux_dev.json'). */
  path: v.string(),
  title: v.string(),
  state: OfficialState,
  /** 카드 정보(엔진 index에 있을 때만). 썸네일은 GET /api/engines/:id/official/thumb/:file 로 받는다. */
  thumb: v.optional(v.string()),
  /** 엔진 index의 분류 제목(예: 'Image', 'Video Tools')과 결과 종류(image·video·audio·3d·llm). */
  group: v.optional(v.string()),
  kind: v.optional(v.string()),
  description: v.optional(v.string()),
  /** 유료 API 노드로 도는 템플릿(로컬 모델이 아니라 외부 결제). */
  api: v.optional(v.boolean()),
  /** 엔진이 주는 한국어 번역(index.ko.json). 없으면 원문(영어)만 쓴다. */
  ko: v.optional(
    v.object({
      title: v.optional(v.string()),
      description: v.optional(v.string()),
      group: v.optional(v.string()),
    }),
  ),
  /** 엔진이 알려 준 사용 횟수(인기순 정렬). */
  usage: v.optional(v.number()),
  /** 거르기 재료: 엔진이 붙인 태그(하는 일·형식·화풍이 섞여 있다)와 쓰는 모델 계열(예: 'FLUX'). 받을 파일 목록인 models와 다르다. */
  tags: v.optional(v.array(v.string())),
  families: v.optional(v.array(v.string())),
  /** 정렬 값: 나온 날(YYYY-MM-DD)과 모델 전체 크기(바이트, 모르면 비움). */
  date: v.optional(v.string()),
  size: v.optional(v.number()),
  /** 필요한 모델(이름·크기·라이선스). 라이선스를 모르면 비워 둔다. */
  models: v.array(
    v.object({
      name: v.string(),
      size: v.optional(v.number()),
      license: v.optional(v.string()),
      /** 받을 주소(https)와 ComfyUI 모델 폴더 종류(예: 'checkpoints'). 둘 다 있어야 bitten이 받아 준다. */
      url: v.optional(v.string()),
      directory: v.optional(v.string()),
      /** 실행에 쓸 파일이 엔진 모델 폴더에 있는지(원본 이름 그대로이거나 연결한 내 파일). */
      present: v.optional(v.boolean()),
      /** 원본 대신 쓰도록 연결한 내 파일(같은 종류 폴더 기준). present=false면 연결한 파일이 사라진 것. */
      linked: v.optional(v.string()),
      /** 원본 이름 그대로 하위 폴더에 있는 파일(예: moss/<이름>). 실행 때 이 경로로 바꾼다. */
      found: v.optional(v.string()),
    }),
  ),
});
export type OfficialWorkflowDto = v.InferOutput<typeof OfficialWorkflowDto>;

/** POST /api/engines/:id/official/syncs → OfficialWorkflowDto[](바뀐 뒤 상태). 고른 경로만 받기·갱신. */
export const OfficialSyncDto = v.object({ paths: v.pipe(v.array(v.string()), v.minLength(1)) });
export type OfficialSyncDto = v.InferInput<typeof OfficialSyncDto>;

/** POST /api/engines/:id/model-downloads → ModelDownloadState. 공간이 모자라면 시작 전에 507. */
export const ModelDownloadDto = v.object({
  name: v.pipe(v.string(), v.minLength(1)),
  url: v.pipe(v.string(), v.startsWith('https://')),
  directory: v.pipe(v.string(), v.minLength(1)),
});
export type ModelDownloadDto = v.InferInput<typeof ModelDownloadDto>;

/** POST /api/engines/:id/model-downloads/cancellations → 204. 받는 중인 모델을 취소하고 임시 파일을 지운다. */
export const ModelDownloadCancelDto = v.object({
  name: v.pipe(v.string(), v.minLength(1)),
  directory: v.pipe(v.string(), v.minLength(1)),
});
export type ModelDownloadCancelDto = v.InferInput<typeof ModelDownloadCancelDto>;

/** GET /api/model-downloads → ModelDownloadState[]. 받는 중·끝남·실패를 화면이 그대로 보여 준다. */
export const ModelDownloadState = v.object({
  engine: v.string(),
  name: v.string(),
  directory: v.string(),
  received: v.number(),
  total: v.number(),
  status: v.picklist(['running', 'done', 'failed']),
});
export type ModelDownloadState = v.InferOutput<typeof ModelDownloadState>;

/** PUT /api/engines/:id/model-links → 204. 원본 모델 이름을 내 파일에 잇는다(file=null이면 연결 해제). 엔진의 모든 템플릿·실행에 적용. */
export const ModelLinkDto = v.object({
  name: v.pipe(v.string(), v.minLength(1)),
  file: v.nullable(v.pipe(v.string(), v.minLength(1))),
});
export type ModelLinkDto = v.InferInput<typeof ModelLinkDto>;
