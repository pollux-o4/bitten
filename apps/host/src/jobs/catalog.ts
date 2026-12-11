// 화면에 보일 모델·편집 작업 목록. 원본은 comfy 템플릿이다.
import { MODEL_PRESETS as PRESETS, TASKS } from '@bitten/comfy';
import type { ModelDto, TaskDto } from '@bitten/contracts';

export const MODEL_PRESETS: Record<string, ModelDto> = Object.fromEntries(
  Object.values(PRESETS).map(({ id, label, steps }) => [id, { id, label, steps }]),
);

export const TASK_LIST: TaskDto[] = Object.values(TASKS).map(({ id, label, model, needsReference, needsPrompt }) => ({
  id,
  label,
  model,
  needsReference,
  needsPrompt,
}));
