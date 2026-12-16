// SHARE-013: 게시물(글 + 첨부)과 채널의 계약 정본. 상한·종류 판정은 여기 한 곳.
import * as v from 'valibot';

/** 첨부 종류. MIME에서만 정한다(attachmentKind). */
export type AttachmentKind = 'image' | 'video' | 'audio' | 'file';

const MB = 1024 * 1024;
export const POST_TEXT_MAX = 1000;
export const POST_ATTACH_MAX = 10;
/** 종류별 한 개 상한(바이트). */
export const ATTACH_BYTES: Readonly<Record<AttachmentKind, number>> = {
  image: 20 * MB,
  video: 100 * MB,
  audio: 20 * MB,
  file: 20 * MB,
};
export const POSTER_BYTES = 512 * 1024;
/** 요청 본문 전체 상한. */
export const POST_BODY_MAX = 150 * MB;

const KIND_PREFIX: ReadonlyArray<readonly [string, AttachmentKind]> = [
  ['image/', 'image'],
  ['video/', 'video'],
  ['audio/', 'audio'],
];
export function attachmentKind(type: string): AttachmentKind {
  return KIND_PREFIX.find(([p]) => type.startsWith(p))?.[1] ?? 'file';
}

export const postText = (raw: string): { ok: string } | { rejected: 'long' } => {
  const t = raw.trim();
  return [...t].length > POST_TEXT_MAX ? { rejected: 'long' } : { ok: t };
};

const Bytes = (max: number) =>
  v.pipe(
    v.instance(Uint8Array),
    v.check((b) => b.byteLength <= max, 'too large'),
  );

export const PostAttachmentDto = v.pipe(
  v.strictObject({
    type: v.pipe(v.string(), v.maxLength(128)),
    bytes: v.instance(Uint8Array),
    name: v.optional(v.pipe(v.string(), v.maxLength(255))),
    poster: v.optional(Bytes(POSTER_BYTES)),
    settings: v.optional(v.record(v.string(), v.unknown())),
  }),
  v.check((a) => a.bytes.byteLength <= ATTACH_BYTES[attachmentKind(a.type)], 'attachment too large'),
);
export type PostAttachmentDto = v.InferOutput<typeof PostAttachmentDto>;

export const PublishPostDto = v.pipe(
  v.strictObject({
    body: v.pipe(v.string(), v.maxLength(POST_TEXT_MAX * 4)),
    attachments: v.pipe(v.array(PostAttachmentDto), v.maxLength(POST_ATTACH_MAX)),
    agreed: v.boolean(),
    sensitive: v.optional(v.boolean()),
    channel: v.optional(v.pipe(v.string(), v.maxLength(64))),
  }),
  v.check((p) => p.body.trim() !== '' || p.attachments.length > 0, 'empty post'),
);
export type PublishPostDto = v.InferOutput<typeof PublishPostDto>;

/** 보는 쪽 첨부. 바이트는 API.sharedItemFile?i=<index>(포스터는 &poster=1). */
export interface AttachmentDto {
  index: number;
  kind: AttachmentKind;
  type: string;
  size: number;
  name?: string;
  poster: boolean;
  settings?: Record<string, unknown>;
}

/** 게시물 = SharedItemDto + 본문·첨부·채널·고정. */
export interface PostFields {
  body?: string;
  attachments: AttachmentDto[];
  channel?: string;
  pinned?: boolean;
}

// 채널(SHARE-013 3~5)
export const CHANNEL_MEMBER_MAX = 2;
export const CHANNEL_NAME_MAX = 24;
export const CHANNEL_ABOUT_MAX = 80;

export interface ChannelDto {
  id: string;
  name: string;
  about?: string;
  /** 만든 사람(author). 방장이면 host. */
  owner: string;
  mine: boolean;
  /** 나에게 이름 바꾸기·지우기 권한이 있나(만든 사람·방장). */
  editable: boolean;
}

export interface ChannelListDto {
  channels: ChannelDto[];
  /** 내가 더 만들 수 있는 개수. 방장은 null(제한 없음). */
  remaining: number | null;
}

const ChannelName = v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(CHANNEL_NAME_MAX));
const ChannelAbout = v.pipe(v.string(), v.trim(), v.maxLength(CHANNEL_ABOUT_MAX));
export const CreateChannelDto = v.strictObject({ name: ChannelName, about: v.optional(ChannelAbout) });
export type CreateChannelDto = v.InferOutput<typeof CreateChannelDto>;
export const UpdateChannelDto = v.strictObject({ name: v.optional(ChannelName), about: v.optional(ChannelAbout) });
export type UpdateChannelDto = v.InferOutput<typeof UpdateChannelDto>;
/** 방장만: 채널 순서. 모든 id를 한 번씩. */
export const ReorderChannelsDto = v.strictObject({
  ids: v.pipe(v.array(v.pipe(v.string(), v.maxLength(64))), v.maxLength(500)),
});
export type ReorderChannelsDto = v.InferOutput<typeof ReorderChannelsDto>;
/** 방장만: 게시물 고정. */
export const PinPostDto = v.strictObject({ pinned: v.boolean() });
export type PinPostDto = v.InferOutput<typeof PinPostDto>;

/** 채널 오류 코드(ApiError.code). */
export type ChannelError = 'channel.limit' | 'channel.duplicate' | 'channel.forbidden' | 'channel.notFound';
