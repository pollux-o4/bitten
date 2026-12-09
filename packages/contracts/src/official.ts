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
  /** 필요한 모델(이름·크기·라이선스). 라이선스를 모르면 비워 둔다. */
  models: v.array(
    v.object({
      name: v.string(),
      size: v.optional(v.number()),
      license: v.optional(v.string()),
      /** 받을 주소(https)와 ComfyUI 모델 폴더 종류(예: 'checkpoints'). 둘 다 있어야 bitten이 받아 준다. */
      url: v.optional(v.string()),
      directory: v.optional(v.string()),
      /** 엔진 모델 폴더에 이미 있는지. */
      present: v.optional(v.boolean()),
    }),
  ),
});
export type OfficialWorkflowDto = v.InferOutput<typeof OfficialWorkflowDto>;

/** POST /api/engines/:id/official/sync → OfficialWorkflowDto[](바뀐 뒤 상태). 고른 경로만 받기·갱신. */
export const OfficialSyncDto = v.object({ paths: v.pipe(v.array(v.string()), v.minLength(1)) });
export type OfficialSyncDto = v.InferInput<typeof OfficialSyncDto>;

/** POST /api/engines/:id/models/download → ModelDownloadState. 공간이 모자라면 시작 전에 507. */
export const ModelDownloadDto = v.object({
  name: v.pipe(v.string(), v.minLength(1)),
  url: v.pipe(v.string(), v.startsWith('https://')),
  directory: v.pipe(v.string(), v.minLength(1)),
});
export type ModelDownloadDto = v.InferInput<typeof ModelDownloadDto>;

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
