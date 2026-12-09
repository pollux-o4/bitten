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
  models: v.array(v.object({ name: v.string(), size: v.optional(v.number()), license: v.optional(v.string()) })),
});
export type OfficialWorkflowDto = v.InferOutput<typeof OfficialWorkflowDto>;

/** POST /api/engines/:id/official/sync → OfficialWorkflowDto[](바뀐 뒤 상태). 고른 경로만 받기·갱신. */
export const OfficialSyncDto = v.object({ paths: v.pipe(v.array(v.string()), v.minLength(1)) });
export type OfficialSyncDto = v.InferInput<typeof OfficialSyncDto>;
