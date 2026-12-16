// SHARE-013 첨부 저장 형식의 정본: 블롭 열쇠, 레거시(그림 1장) 정규화, 기록 ↔ 블롭.
import { type AttachmentDto, attachmentKind, type PostAttachmentDto } from '@bitten/contracts';
import type { SharedItemRecord } from './share-records.ts';
import type { Store } from './store.ts';

type Blobs = Store['sharedImages'];

/** 레거시 항목(attachments 없음)의 0번 첨부는 항목 id 그대로 저장돼 있다. */
const isLegacy = (r: SharedItemRecord): boolean => r.attachments === undefined;
export const blobKey = (r: SharedItemRecord, index: number, poster = false): string =>
  isLegacy(r) ? r.id : `${r.id}:${index}${poster ? ':p' : ''}`;

const bytesOf = (blobs: Blobs, key: string): Buffer | undefined => {
  const b = blobs.get(key);
  return b ? Buffer.from(b.data, 'base64url') : undefined;
};

/** 기록의 첨부 목록(레거시는 그림 1장으로 읽는다). */
export function attachmentsOf(blobs: Blobs, r: SharedItemRecord): AttachmentDto[] {
  if (r.attachments) return r.attachments;
  if (!r.type) return [];
  const size = bytesOf(blobs, r.id)?.byteLength ?? 0;
  return [
    {
      index: 0,
      kind: 'image',
      type: `image/${r.type}`,
      size,
      poster: false,
      ...(r.settings ? { settings: r.settings } : {}),
    },
  ];
}

/** 받은 첨부 → 기록용 메타 + 저장할 블롭. 크기·개수는 PublishPostDto가 이미 쟀다. */
export function packAttachments(
  id: string,
  input: readonly PostAttachmentDto[],
): { attachments: AttachmentDto[]; blobs: Array<{ id: string; data: string }> } {
  const blobs: Array<{ id: string; data: string }> = [];
  const attachments = input.map((a, index): AttachmentDto => {
    blobs.push({ id: `${id}:${index}`, data: Buffer.from(a.bytes).toString('base64url') });
    if (a.poster) blobs.push({ id: `${id}:${index}:p`, data: Buffer.from(a.poster).toString('base64url') });
    return {
      index,
      kind: attachmentKind(a.type),
      type: a.type,
      size: a.bytes.byteLength,
      ...(a.name !== undefined ? { name: a.name } : {}),
      poster: a.poster !== undefined,
      ...(a.settings !== undefined ? { settings: a.settings } : {}),
    };
  });
  return { attachments, blobs };
}

/** 첨부(또는 포스터) 바이트. 없으면 undefined. */
export function readAttachment(
  blobs: Blobs,
  r: SharedItemRecord,
  index: number,
  poster: boolean,
): { file: Uint8Array; type: string } | undefined {
  const att = attachmentsOf(blobs, r).find((a) => a.index === index);
  if (!att || (poster && !att.poster)) return undefined;
  const file = bytesOf(blobs, blobKey(r, index, poster));
  if (!file) return undefined;
  return { file, type: poster ? 'image/jpeg' : att.type || 'application/octet-stream' };
}

export function removeAttachmentBlobs(blobs: Blobs, r: SharedItemRecord): void {
  for (const a of attachmentsOf(blobs, r)) {
    blobs.remove(blobKey(r, a.index));
    if (a.poster) blobs.remove(blobKey(r, a.index, true));
  }
}
