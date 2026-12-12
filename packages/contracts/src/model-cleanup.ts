// LIB-001: 모델 저장소 정리 제안 계약. GET /api/model-cleanup · POST /api/model-cleanup/trash
import * as v from 'valibot';

/** 정리 후보 파일 하나. name = 종류 폴더 기준 경로. */
export const CleanupFileDto = v.object({ kind: v.string(), name: v.string(), bytes: v.number() });
export type CleanupFileDto = v.InferOutput<typeof CleanupFileDto>;

/** 같은 내용(SHA-256)의 파일 묶음. 아낄 수 있는 바이트 = 크기 × (개수−1). */
export const DuplicateGroupDto = v.object({ hash: v.string(), files: v.array(CleanupFileDto), savable: v.number() });
export type DuplicateGroupDto = v.InferOutput<typeof DuplicateGroupDto>;

export const ModelCleanupDto = v.object({
  duplicates: v.array(DuplicateGroupDto),
  unused: v.array(CleanupFileDto),
  broken: v.array(CleanupFileDto),
  /** 워크플로를 하나라도 읽었는가. false면 unused는 판단하지 않은 빈 목록. */
  unusedKnown: v.boolean(),
  truncated: v.boolean(),
});
export type ModelCleanupDto = v.InferOutput<typeof ModelCleanupDto>;

const FileRef = v.object({
  kind: v.pipe(v.string(), v.minLength(1)),
  name: v.pipe(v.string(), v.minLength(1), v.maxLength(1024)),
});
export const ModelTrashDto = v.object({ files: v.pipe(v.array(FileRef), v.minLength(1), v.maxLength(500)) });
export type ModelTrashDto = v.InferOutput<typeof ModelTrashDto>;

export const ModelTrashResultDto = v.object({ moved: v.number(), trashDirs: v.array(v.string()) });
export type ModelTrashResultDto = v.InferOutput<typeof ModelTrashResultDto>;
