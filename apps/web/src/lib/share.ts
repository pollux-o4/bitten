// GAL
import { assetFileName } from '@bitten/contracts';
import { api } from './api';

export type ShareResult = 'shared' | 'downloaded' | 'canceled' | 'failed';

export const canShareFiles = () =>
  typeof navigator !== 'undefined' &&
  typeof navigator.canShare === 'function' &&
  navigator.canShare({ files: [new File([''], 'x.png', { type: 'image/png' })] });

const fileName = (id: string, type?: string) => assetFileName({ id, mime: type });

// 브라우저가 연속 다운로드를 막지 않도록 한 장씩 간격을 둔다.
async function download(ids: readonly string[]) {
  for (const [i, id] of ids.entries()) {
    if (i) await new Promise((r) => setTimeout(r, 250));
    // 종류(그림·소리)는 받은 MIME으로 정한다: 이름의 확장자가 맞아야 기기 앱이 연다.
    const file = await toFile(id);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
}

export async function assetBlob(id: string): Promise<Blob> {
  const res = await fetch(api.fileUrl(id));
  if (!res.ok) throw new Error(`${res.status}`);
  return res.blob();
}

async function toFile(id: string): Promise<File> {
  const blob = await assetBlob(id);
  return new File([blob], fileName(id, blob.type), { type: blob.type || 'image/png' });
}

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
