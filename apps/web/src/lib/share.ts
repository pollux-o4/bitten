// GAL: 휴대폰 공유 시트로 원본 보내기. 파일 공유를 못 하는 브라우저(데스크톱 대부분)는 내려받기로 대신한다.
import { api } from './api';

export type ShareResult = 'shared' | 'downloaded' | 'canceled' | 'failed';

/** 이 브라우저가 파일을 공유 시트로 보낼 수 있는가(Android Chrome·iOS Safari). */
export const canShareFiles = () =>
  typeof navigator !== 'undefined' &&
  typeof navigator.canShare === 'function' &&
  navigator.canShare({ files: [new File([''], 'x.png', { type: 'image/png' })] });

const EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};
const fileName = (id: string, type = 'image/png') => `bitten-${id}.${EXT[type] ?? 'png'}`;

/** 여러 장 내려받기: 브라우저가 연속 다운로드를 막지 않도록 한 장씩 간격을 둔다. */
async function download(ids: readonly string[]) {
  for (const [i, id] of ids.entries()) {
    if (i) await new Promise((r) => setTimeout(r, 250));
    const a = document.createElement('a');
    a.href = api.fileUrl(id);
    a.download = fileName(id);
    a.click();
  }
}

/** 이 PC 원본 한 장(공유 시트·공용 올리기가 함께 쓴다). */
export async function assetBlob(id: string): Promise<Blob> {
  const res = await fetch(api.fileUrl(id));
  if (!res.ok) throw new Error(`${res.status}`);
  return res.blob();
}

async function toFile(id: string): Promise<File> {
  const blob = await assetBlob(id);
  return new File([blob], fileName(id, blob.type), { type: blob.type || 'image/png' });
}

/** 결과를 돌려주고 던지지 않는다: 시트 닫기 = canceled, 받기 실패·공유 거절 = 내려받기로 대신, 그것도 안 되면 failed. */
export async function shareAssets(ids: readonly string[]): Promise<ShareResult> {
  try {
    if (!canShareFiles()) {
      await download(ids);
      return 'downloaded';
    }
    const files = await Promise.all(ids.map(toFile));
    if (!navigator.canShare({ files })) {
      await download(ids);
      return 'downloaded';
    }
    await navigator.share({ files });
    return 'shared';
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return 'canceled';
    // 사용자 활성화가 끊겨 거절(NotAllowedError) 등: 파일은 내려받기로 넘긴다.
    if (e instanceof DOMException && e.name === 'NotAllowedError') {
      await download(ids);
      return 'downloaded';
    }
    return 'failed';
  }
}
