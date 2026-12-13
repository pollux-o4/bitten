// goal-backup/m1 · BAK-001: 백업·되살리기. 사용자는 파일 하나와 요약만 본다.
import * as v from 'valibot';

/** POST /api/backup?vault=0|1 → application/octet-stream(.bitten, 내부 zip). vault=1은 잠금 해제 세션만. */
/** POST /api/backup/preview (파일 바이트) → BackupPreviewDto. 아무것도 바꾸지 않는다. */
export const BackupPreviewDto = v.object({
  createdAt: v.number(),
  photos: v.number(),
  customs: v.number(),
  vaultPhotos: v.number(),
  /** 기록만 된 모델(되살릴 때 다시 받기). */
  models: v.array(v.string()),
});
export type BackupPreviewDto = v.InferOutput<typeof BackupPreviewDto>;

/** POST /api/backup/restorations?mode=merge|replace (파일 바이트) → BackupResultDto. */
export const RestoreMode = v.picklist(['merge', 'replace']);
export const BackupResultDto = v.object({ added: v.number(), skipped: v.number(), customs: v.number() });
export type BackupResultDto = v.InferOutput<typeof BackupResultDto>;

/** POST /api/assets/exports (AssetIdsDto) → zip: 'YYYY-MM 생성/날짜_시간_모델.png', PNG에 workflow·prompt 청크. */
