// EDIT-002: 편집·실행의 입력 이미지 읽기.
import type { ImageInput } from '@bitten/contracts';
import { type ComfyPort, isSafeRelativePath } from '@bitten/domain';
import { HttpError } from '../errors.ts';
import { imageInfo } from '../image.ts';
import type { Store } from '../store.ts';

/** 올린 파일 id 접두. 에셋 id(uuid)와 섞이지 않는다. */
export const UPLOAD_PREFIX = 'up-';

export interface LoadedInput {
  id: string;
  bytes: Uint8Array;
  name: string;
  width: number;
  height: number;
  engineInput?: string;
}

// 엔진 input/ 안의 파일 이름만 받는다(하위 폴더 허용, 경로 탈출·절대 경로 거부).
async function loadEngineInput(n: string, engines: readonly Pick<ComfyPort, 'image'>[]): Promise<LoadedInput> {
  if (!isSafeRelativePath(n)) {
    throw new HttpError(400, 'invalid engine input name', 'input.missing');
  }
  const slash = n.lastIndexOf('/');
  const ref = { filename: n.slice(slash + 1), subfolder: slash < 0 ? '' : n.slice(0, slash), type: 'input' };
  for (const engine of engines) {
    const bytes = await engine.image(ref).catch(() => undefined);
    const info = bytes && imageInfo(bytes);
    if (info)
      return { id: n, bytes: new Uint8Array(0), name: n, width: info.width, height: info.height, engineInput: n };
  }
  throw new HttpError(404, `engine input not found: ${n}`, 'input.missing');
}

/** EDIT-002: 갤러리 결과나 올린 파일을 바이트·크기로 읽는다. engineInput은 엔진 쪽 파일 이름을 그대로 쓴다. */
/** engines: 엔진 input/ 파일(engineInput)을 읽을 후보. 처음 읽히는 엔진의 바이트로 실제 크기를 잰다. */
export async function loadInput(
  store: Store,
  input: ImageInput,
  engines: readonly Pick<ComfyPort, 'image'>[] = [],
): Promise<LoadedInput> {
  if ('engineInput' in input) return loadEngineInput(input.engineInput, engines);
  const id = 'asset' in input ? input.asset : input.upload;
  if ('asset' in input && !store.assets.get(id)) throw new HttpError(404, `asset not found: ${id}`, 'asset.notFound');
  if ('upload' in input && !id.startsWith(UPLOAD_PREFIX))
    throw new HttpError(404, `upload not found: ${id}`, 'input.missing');
  const bytes = await store.readImage(id);
  if (!bytes) throw new HttpError(404, `image not found: ${id}`, 'input.missing');
  const info = imageInfo(bytes);
  if (!info) throw new HttpError(415, `not an image: ${id}`, 'upload.type');
  return {
    id,
    bytes,
    name: `${id}.${info.type === 'jpeg' ? 'jpg' : info.type}`,
    width: info.width,
    height: info.height,
  };
}
