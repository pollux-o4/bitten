// GAL-005: ComfyUI 편집기에서 직접 만든 결과를 주기적으로 갤러리로 가져온다.
import { createHash, randomUUID } from 'node:crypto';
import { unlink } from 'node:fs/promises';
import { relative, resolve } from 'node:path';
import { type ComfyPort, type HistoryPage, readWorkflowFile } from '@bitten/domain';
import { imageInfo } from './image.ts';
import type { AssetRecord, Store } from './store.ts';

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
export function createComfyImporter(store: Store, engines: EngineSource, now: () => number = Date.now): ComfyImporter {
  return {
    async tick(): Promise<number> {
      let imported = 0;
      const bittenPromptIds = new Set(store.listJobs().map((j) => j.promptId));

      for (const engine of engines.list()) {
        if (!engine.history) continue;
        const prev = store.importCursors.get(engine.id)?.cursor;
        let page: HistoryPage;
        try {
          page = await engine.history(prev);
        } catch {
          continue;
        }

        // 한 장이라도 못 받으면 커서를 앞당기지 않는다: 다음 틱에 다시 받고, 받은 것은 sha256으로 건너뛴다.
        let complete = true;
        for (const item of page.items) {
          if (bittenPromptIds.has(item.promptId)) continue;
          for (const ref of item.images) {
            let bytes: Uint8Array;
            try {
              bytes = await engine.image(ref);
            } catch {
              complete = false;
              continue;
            }
            const sha256 = createHash('sha256').update(bytes).digest('hex');
            if (store.assets.hasSha256(sha256)) continue;

            const wf = readWorkflowFile(ref.filename, bytes);
            const relPath = ref.subfolder ? `${ref.subfolder}/${ref.filename}` : ref.filename;

            const record: AssetRecord = {
              id: randomUUID(),
              jobId: item.promptId,
              origin: 'comfyui',
              location: 'library',
              createdAt: now(),
              prompt: wf?.prompt ? JSON.stringify(wf.prompt) : '',
              model: 'comfyui',
              width: imageInfo(bytes)?.width ?? 0,
              height: imageInfo(bytes)?.height ?? 0,
              favorite: false,
              seed: 0,
              sourceId: relPath,
              sha256,
            };
            await store.assets.put(record, bytes);
            imported += 1;
          }
        }

        if (complete && page.cursor && page.cursor !== prev) {
          store.importCursors.save({ id: engine.id, createdAt: now(), cursor: page.cursor });
        }
      }

      return imported;
    },
  };
}

/**
 * GAL-005: 비밀 폴더 이동 시 ComfyUI `output/` 원본을 제거한다(vault 과업에서 호출).
 */
export async function removeEngineOutput(
  asset: Pick<AssetRecord, 'origin' | 'sourceId'>,
  outputDir?: string,
): Promise<boolean> {
  if (asset.origin !== 'comfyui' || !outputDir || !asset.sourceId) return false;
  // sourceId는 엔진이 준 값이다: output 폴더 밖(../, 절대 경로)은 지우지 않는다.
  const root = resolve(outputDir);
  const target = resolve(root, asset.sourceId);
  const rel = relative(root, target);
  if (!rel || rel.startsWith('..') || resolve(root, rel) !== target) return false;
  try {
    await unlink(target);
    return true;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return false;
    throw err;
  }
}
