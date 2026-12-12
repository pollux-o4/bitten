// goal-core/m2 · HOST-003: 저장 공간. GET /api/space → SpaceDto.
import * as v from 'valibot';
import { DiskRefDto } from './engines.ts';

export const SpaceDto = v.object({
  /** 데이터 폴더(보관함)가 있는 디스크와 그 전체·남은 바이트. */
  disk: DiskRefDto,
  total: v.number(),
  free: v.number(),
  /** 부분별 사용량(바이트). models는 엔진 모델 폴더 합. */
  parts: v.object({ library: v.number(), trash: v.number(), vault: v.number(), models: v.number() }),
  /** 남은 공간이 기준 아래면 true(홈 안내). */
  low: v.boolean(),
});
export type SpaceDto = v.InferOutput<typeof SpaceDto>;
