// goal-core/m2 · WF-002: 빠진 모델을 bitten 안에서 받는다. 공간 확인은 첫 바이트를 쓰기 전에.
import { createWriteStream } from 'node:fs';
import { access, open, rename, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ModelDownloadCancelDto, ModelDownloadDto, ModelDownloadState } from '@bitten/contracts';
import { isSafeRelativePath } from '@bitten/domain';
import { HttpError } from './errors.ts';
import { ensureSpace, type SpaceProbe } from './space.ts';

export interface ModelDownloadDeps {
  probe: SpaceProbe;
  fetchFn?: typeof fetch;
  /** 엔진의 모델 폴더 종류 → 실제 폴더(ComfyUI folder_paths의 첫 경로). 모르면 undefined. */
  folderOf: (engineId: string, directory: string) => Promise<string | undefined>;
}

export interface ModelDownloads {
  start(engineId: string, dto: ModelDownloadDto): Promise<ModelDownloadState>;
  cancel(engineId: string, dto: ModelDownloadCancelDto): void;
  list(): ModelDownloadState[];
}

/** 형식 검사 표(Strategy): 확장자 → 받은 파일 머리가 그 형식인지. 표에 없는 형식은 크기 검사만. */
const FORMAT_CHECKS: Record<string, (head: Buffer, size: number) => boolean> = {
  // safetensors: 8바이트 LE 머리 길이 + '{'로 시작하는 JSON 머리
  '.safetensors': (head, size) => {
    if (head.length < 9) return false;
    const n = Number(head.readBigUInt64LE(0));
    return n > 1 && 8 + n <= size && head[8] === 0x7b;
  },
  '.gguf': (head) => head.subarray(0, 4).toString('latin1') === 'GGUF',
};

async function looksLikeModel(path: string, name: string, size: number): Promise<boolean> {
  const ext = name.slice(name.lastIndexOf('.')).toLowerCase();
  const check = FORMAT_CHECKS[ext];
  if (!check) return true;
  const fh = await open(path);
  try {
    const head = Buffer.alloc(16);
    const { bytesRead } = await fh.read(head, 0, 16, 0);
    return check(head.subarray(0, bytesRead), size);
  } finally {
    await fh.close();
  }
}

const exists = (path: string) =>
  access(path).then(
    () => true,
    () => false,
  );

/** 이름·폴더를 검증하고 받기 표의 키를 만든다(폴더는 한 단계만). */
function keyOf(engineId: string, dto: { name: string; directory: string }): string {
  if (!isSafeRelativePath(dto.name) || !isSafeRelativePath(dto.directory) || dto.directory.includes('/')) {
    throw new HttpError(400, 'invalid model name', 'request.invalid');
  }
  return `${engineId}:${dto.directory}/${dto.name}`;
}

/** 크기를 모르면 시작하지 않는다: 디스크를 채우다 멈추는 것보다 미리 거부가 낫다. 거부 시 본문을 닫는다. */
async function admitSize(body: ReadableStream, total: number, ensure: () => Promise<void>): Promise<void> {
  try {
    if (!total) throw new HttpError(502, 'download size unknown', 'internal');
    await ensure();
  } catch (err) {
    await body.cancel().catch(() => {});
    throw err;
  }
}

export function createModelDownloads({ probe, fetchFn = fetch, folderOf }: ModelDownloadDeps): ModelDownloads {
  const states = new Map<string, ModelDownloadState>();
  const controllers = new Map<string, AbortController>();

  return {
    list: () => [...states.values()],

    cancel(engineId, dto) {
      const key = keyOf(engineId, dto);
      const ac = controllers.get(key);
      if (ac) {
        controllers.delete(key);
        states.delete(key);
        ac.abort();
      } else if (states.get(key)?.status === 'failed') {
        states.delete(key);
      }
    },

    async start(engineId, dto) {
      const key = keyOf(engineId, dto);
      const running = states.get(key);
      if (running?.status === 'running') return running;

      const dir = await folderOf(engineId, dto.directory);
      if (!dir) throw new HttpError(404, `unknown model folder: ${dto.directory}`, 'request.invalid');
      const target = join(dir, dto.name);
      const base = { engine: engineId, name: dto.name, directory: dto.directory };
      if (await exists(target)) {
        const done: ModelDownloadState = { ...base, received: 0, total: 0, status: 'done' };
        states.set(key, done);
        return done;
      }

      const ac = new AbortController();
      const res = await fetchFn(dto.url, { signal: ac.signal });
      if (!res.ok || !res.body) throw new HttpError(502, `download failed: ${res.status}`, 'internal');
      const total = Number(res.headers.get('content-length') ?? 0);
      await admitSize(res.body, total, () => ensureSpace(probe, total));

      const state: ModelDownloadState = { ...base, received: 0, total, status: 'running' };
      states.set(key, state);
      controllers.set(key, ac);
      const part = `${target}.part`;
      const body = Readable.fromWeb(res.body as import('node:stream/web').ReadableStream<Uint8Array>);
      body.on('data', (chunk: Uint8Array) => {
        state.received += chunk.length;
      });
      void pipeline(body, createWriteStream(part), { signal: ac.signal })
        .then(async () => {
          // 끊긴 받기(받은 크기 ≠ 알린 크기)는 모델 폴더에 넣지 않는다: 반쪽 모델은 ComfyUI를 깨뜨린다.
          if (state.received !== total) throw new Error('size mismatch');
          // 크기는 맞아도 모델이 아닌 응답(로그인·오류 페이지)은 넣지 않는다.
          if (!(await looksLikeModel(part, dto.name, total))) throw new Error('not a model file');
          return rename(part, target);
        })
        .then(() => {
          state.status = 'done';
        })
        .catch(async () => {
          if (ac.signal.aborted) {
            if (states.get(key) === state) states.delete(key);
          } else {
            state.status = 'failed';
          }
          await unlink(part).catch(() => {});
        })
        .finally(() => {
          if (controllers.get(key) === ac) controllers.delete(key);
        });
      return state;
    },
  };
}
