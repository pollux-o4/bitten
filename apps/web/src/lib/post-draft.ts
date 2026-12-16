// SHARE-013: 게시물 보내는 쪽 처리(첨부 사전 차단·영상 포스터·DTO 만들기)와 보는 쪽 변환(첨부 주소·고정 순서·채널 거르기).

import {
  ATTACH_BYTES,
  attachmentKind,
  CHANNEL_MEMBER_MAX,
  type ChannelError,
  POST_ATTACH_MAX,
  POSTER_BYTES,
  type PublishPostDto,
  type SharedItemDto,
} from '@bitten/contracts';
import { type AttachItem, bytesLabel, t } from '@bitten/ui';
import { ApiError } from './http';
import { blobBytes, shrinkImage } from './image-shrink';

type Picked = Pick<File, 'name' | 'size' | 'type'>;

/** 고른 파일 중 넣을 수 있는 것과 막은 이유. 종류별 크기 상한 → 남은 개수 순으로 자른다. */
export function admitFiles<F extends Picked>(files: readonly F[], have: number): { accepted: F[]; notice?: string } {
  const big = files.filter((f) => f.size > ATTACH_BYTES[attachmentKind(f.type)]);
  const fit = files.filter((f) => !big.includes(f));
  const room = Math.max(0, POST_ATTACH_MAX - have);
  const accepted = fit.slice(0, room);
  const over = fit.length - accepted.length;
  const first = big[0];
  const notice = first
    ? t('feed.compose.tooBig', { name: first.name, limit: bytesLabel(ATTACH_BYTES[attachmentKind(first.type)]) })
    : over > 0
      ? t('feed.compose.tooMany', { n: over, max: POST_ATTACH_MAX })
      : undefined;
  return notice ? { accepted, notice } : { accepted };
}

/** 영상 첫 장면을 JPEG로(POSTER_BYTES 이하). 못 뜨면 undefined — 보는 쪽은 포스터 없이 미리보기. */
export async function videoPoster(file: Blob): Promise<Uint8Array<ArrayBuffer> | undefined> {
  const url = URL.createObjectURL(file);
  try {
    const v = document.createElement('video');
    v.muted = true;
    v.preload = 'auto';
    v.src = url;
    await new Promise<void>((ok, no) => {
      v.onloadeddata = () => ok();
      v.onerror = () => no(new Error('video'));
    });
    const c = document.createElement('canvas');
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext('2d')?.drawImage(v, 0, 0);
    const frame = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.9));
    if (!frame) return undefined;
    const bytes = await blobBytes(await shrinkImage(frame, 720, 0.8));
    return bytes.byteLength <= POSTER_BYTES ? bytes : undefined;
  } catch {
    return undefined;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export interface PostDraft {
  body: string;
  files: readonly File[];
  /** 첨부별 「설정값도 함께」 선택 결과(files 인덱스 대응). */
  settings?: readonly (Record<string, unknown> | undefined)[];
  channel?: string | undefined;
  sensitive: boolean;
  agreed: boolean;
}
/** 고른 순서 그대로 첨부를 싣는다. 영상은 포스터를 함께, 내 생성 결과는 선택한 설정값을 함께. */
export async function draftToDto(d: PostDraft, poster = videoPoster): Promise<PublishPostDto> {
  const attachments = await Promise.all(
    d.files.map(async (f, i) => {
      const p = attachmentKind(f.type) === 'video' ? await poster(f) : undefined;
      const s = d.settings?.[i];
      return {
        type: f.type,
        bytes: await blobBytes(f),
        name: f.name,
        ...(p ? { poster: p } : {}),
        ...(s ? { settings: s } : {}),
      };
    }),
  );
  return {
    body: d.body.trim(),
    attachments,
    agreed: d.agreed,
    ...(d.sensitive ? { sensitive: true } : {}),
    ...(d.channel ? { channel: d.channel } : {}),
  };
}

/** 보는 쪽 첨부 → 화면 모델. */
export const attachItems = (
  p: Pick<SharedItemDto, 'id' | 'attachments'>,
  url: (id: string, index: number, poster?: boolean) => string,
): AttachItem[] =>
  p.attachments.map((a) => ({
    key: `${p.id}:${a.index}`,
    kind: a.kind,
    src: url(p.id, a.index),
    ...(a.poster ? { poster: url(p.id, a.index, true) } : {}),
    ...(a.name !== undefined ? { name: a.name } : {}),
    size: a.size,
  }));

/** 피드 순서(SHARE-013 5·7·14): 채널로 거르고, 고정 먼저(받은 순서 유지), 나머지는 새것부터. */
export function feedPosts<T extends Pick<SharedItemDto, 'createdAt' | 'pinned' | 'channel'>>(
  items: readonly T[],
  channel?: string,
): T[] {
  const shown = channel === undefined ? [...items] : items.filter((p) => p.channel === channel);
  const pinned = shown.filter((p) => p.pinned);
  return [...pinned, ...shown.filter((p) => !p.pinned).sort((a, b) => b.createdAt - a.createdAt)];
}

const CHANNEL_ERROR: Readonly<Record<ChannelError, () => string>> = {
  'channel.limit': () => t('feed.channel.limit', { max: CHANNEL_MEMBER_MAX }),
  'channel.duplicate': () => t('feed.channel.duplicate'),
  'channel.forbidden': () => t('feed.channel.forbidden'),
  'channel.notFound': () => t('feed.channel.notFound'),
};
export const channelErrorCopy = (code: ChannelError): string => CHANNEL_ERROR[code]();
/** 실패 → 안내 문구. 채널 오류 코드면 그 문구, 아니면 일반 실패. */
export const feedErrorCopy = (err: unknown): string =>
  err instanceof ApiError && err.code !== undefined && err.code in CHANNEL_ERROR
    ? channelErrorCopy(err.code as ChannelError)
    : t('gallery.shelf.failed');
