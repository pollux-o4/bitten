// GAL-005: ComfyUI 편집기에서 직접 만든 결과를 주기적으로 갤러리로 가져온다.
import { randomUUID } from 'node:crypto';
import { readFile, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { type ComfyPort, type HistoryPage, isSafeRelativePath, readWorkflowFile } from '@bitten/domain';

import { imageInfo } from './image.ts';
import { type AssetRecord, type Store, sha256Hex } from './store.ts';

export interface EngineSource {
  list(): readonly ComfyPort[];
}

export interface ComfyImporter {
  tick(): Promise<number>;
}

/**
 * 엔진의 `/history`에서 bitten이 제출하지 않은 완료 결과를 가져와 갤러리에 저장한다.
 * 엔진별 커서를 SQLite(`docs` kind `'import-cursor'`)에 저장해 재시작 후 이어서 가져온다.
 */
type HistoryItem = HistoryPage['items'][number];
type ImageRef = HistoryItem['images'][number];

/** 한 장 가져오기 결과: 저장·이미 있음·받기 실패. */
type ImageOutcome = 'imported' | 'known' | 'failed';

export function createComfyImporter(store: Store, engines: EngineSource, now: () => number = Date.now): ComfyImporter {
  const importImage = async (engine: ComfyPort, item: HistoryItem, ref: ImageRef): Promise<ImageOutcome> => {
    let bytes: Uint8Array;
    try {
      bytes = await engine.image(ref);
    } catch {
      return 'failed';
    }
    const sha256 = sha256Hex(bytes);
    if (store.assets.hasSha256(sha256)) return 'known';

    const wf = readWorkflowFile(ref.filename, bytes);
    const relPath = ref.subfolder ? `${ref.subfolder}/${ref.filename}` : ref.filename;
    const info = imageInfo(bytes);
    const record: AssetRecord = {
      id: randomUUID(),
      jobId: item.promptId,
      origin: 'comfyui',
      location: 'library',
      createdAt: now(),
      prompt: wf?.prompt ? JSON.stringify(wf.prompt) : '',
      model: 'comfyui',
      width: info?.width ?? 0,
      height: info?.height ?? 0,
      favorite: false,
      seed: 0,
      sourceId: relPath,
      sha256,
    };
    await store.assets.put(record, bytes);
    return 'imported';
  };

  const importEngine = async (engine: ComfyPort, bittenPromptIds: ReadonlySet<string>): Promise<number> => {
    if (!engine.history) return 0;
    const prev = store.importCursors.get(engine.id)?.cursor;
    let page: HistoryPage;
    try {
      page = await engine.history(prev);
    } catch {
      return 0;
    }
    // 한 장이라도 못 받으면 커서를 앞당기지 않는다: 다음 틱에 다시 받고, 받은 것은 sha256으로 건너뛴다.
    const outcomes: ImageOutcome[] = [];
    for (const item of page.items) {
      if (bittenPromptIds.has(item.promptId)) continue;
      for (const ref of item.images) outcomes.push(await importImage(engine, item, ref));
    }
    const complete = !outcomes.includes('failed');
    const imported = outcomes.filter((o) => o === 'imported').length;
    if (complete && page.cursor && page.cursor !== prev) {
      store.importCursors.save({ id: engine.id, createdAt: now(), cursor: page.cursor });
    }
    return imported;
  };

  return {
    async tick(): Promise<number> {
      let imported = 0;
      const bittenPromptIds = new Set(store.listJobs().map((j) => j.promptId));
      for (const engine of engines.list()) imported += await importEngine(engine, bittenPromptIds);
      return imported;
    },
  };
}

/**
 * GAL-005: 영구 삭제·비밀 폴더 이동 시 ComfyUI `output/` 원본을 제거한다.
 * 엔진별 폴더를 차례로 보고, 같은 상대 경로라도 내용(sha256)이 같은 파일만 지운다(다른 엔진의 동명 파일 보호).
 */
export async function removeEngineOutput(
  asset: Pick<AssetRecord, 'origin' | 'sourceId' | 'sha256'>,
  outputDirs: readonly string[],
): Promise<boolean> {
  if (asset.origin !== 'comfyui' || !asset.sourceId || !isSafeRelativePath(asset.sourceId)) return false;
  let removed = false;
  for (const dir of outputDirs) {
    // sourceId는 엔진이 준 값이라 위에서 상대 경로 규칙으로 output 밖을 막았다.
    const target = join(dir, asset.sourceId);
    try {
      if (asset.sha256 && sha256Hex(await readFile(target)) !== asset.sha256) continue;
      await unlink(target);
      removed = true;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
    }
  }
  return removed;
}
