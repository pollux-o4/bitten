// 올리기 전 그림 줄이기 한 곳(대화 첨부 ASSIST-002 · 아바타 SHARE-009). 최종 규칙은 host가 다시 잰다.

/** 긴 변을 edge 이하로 줄여 JPEG로. 비트맵은 바로 닫아 디코딩 메모리를 붙잡지 않는다. */
export async function shrinkImage(source: Blob, edge: number, quality = 0.85): Promise<Blob> {
  const bitmap = await createImageBitmap(source);
  try {
    const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((ok, no) =>
      canvas.toBlob((b) => (b ? ok(b) : no(new Error('encode failed'))), 'image/jpeg', quality),
    );
  } finally {
    bitmap.close();
  }
}

export const blobBytes = async (b: Blob) => new Uint8Array(await b.arrayBuffer());
