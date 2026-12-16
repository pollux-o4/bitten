// ADR-0028: 그림 바이트가 지나는 본문의 protobuf 코덱 정본(Adapter). 보내는 쪽은 encode, 받는 쪽은 decode → DTO 스키마 검증.
import { create, fromBinary, type Message, type MessageInitShape, toBinary } from '@bufbuild/protobuf';
import type { GenMessage } from '@bufbuild/protobuf/codegenv2';
import type * as v from 'valibot';
import { AssistChatDto, type AssistImage } from './assist.ts';
import { PublishPostDto } from './feed.ts';
import {
  type AssistChat,
  AssistChatSchema,
  type AssistImage as AssistImagePb,
  type AssistImageSchema,
  type ProfileAvatar,
  ProfileAvatarSchema,
  type PublishPost,
  PublishPostSchema,
  type PublishShared,
  PublishSharedSchema,
} from './gen/bitten/v1/images_pb.ts';
import { ProfileAvatarDto, PublishSharedDto } from './share.ts';

export const PROTOBUF_TYPE = 'application/x-protobuf';

/** DTO ↔ protobuf 바이트. decode 결과는 검증 전 값: 받는 쪽이 같은 짝의 dto 스키마로 잰다(짝을 잘못 고를 수 없게 한 몸). 깨진 본문이면 throw. */
export interface Wire<T> {
  readonly dto: v.GenericSchema<unknown, T>;
  encode(dto: T): Uint8Array;
  decode(body: Uint8Array): unknown;
}

function wire<T, M extends Message>(
  dto: v.GenericSchema<unknown, T>,
  schema: GenMessage<M>,
  to: (dto: T) => MessageInitShape<GenMessage<M>>,
  from: (msg: M) => unknown,
): Wire<T> {
  return {
    dto,
    encode: (dto) => toBinary(schema, create(schema, to(dto))),
    decode: (body) => from(fromBinary(schema, body)),
  };
}

export const publishSharedWire = wire<PublishSharedDto, PublishShared>(
  PublishSharedDto,
  PublishSharedSchema,
  (d) => ({
    image: d.image,
    agreed: d.agreed,
    ...(d.settings ? { settingsJson: JSON.stringify(d.settings) } : {}),
    sensitive: d.sensitive === true,
  }),
  (m) => ({
    image: m.image,
    agreed: m.agreed,
    ...(m.settingsJson !== undefined ? { settings: JSON.parse(m.settingsJson) as unknown } : {}),
    ...(m.sensitive ? { sensitive: true } : {}),
  }),
);

const json = (s: string | undefined) => (s === undefined ? {} : { settings: JSON.parse(s) as unknown });

/** SHARE-013 1: 게시물 올리기. */
export const publishPostWire = wire<PublishPostDto, PublishPost>(
  PublishPostDto,
  PublishPostSchema,
  (d) => ({
    body: d.body,
    agreed: d.agreed,
    sensitive: d.sensitive === true,
    ...(d.channel ? { channel: d.channel } : {}),
    attachments: d.attachments.map((a) => ({
      type: a.type,
      bytes: a.bytes,
      ...(a.name !== undefined ? { name: a.name } : {}),
      ...(a.poster ? { poster: a.poster } : {}),
      ...(a.settings ? { settingsJson: JSON.stringify(a.settings) } : {}),
    })),
  }),
  (m) => ({
    body: m.body,
    agreed: m.agreed,
    ...(m.sensitive ? { sensitive: true } : {}),
    ...(m.channel !== undefined ? { channel: m.channel } : {}),
    attachments: m.attachments.map((a) => ({
      type: a.type,
      bytes: a.bytes,
      ...(a.name !== undefined ? { name: a.name } : {}),
      ...(a.poster !== undefined ? { poster: a.poster } : {}),
      ...json(a.settingsJson),
    })),
  }),
);

export const profileAvatarWire = wire<ProfileAvatarDto, ProfileAvatar>(
  ProfileAvatarDto,
  ProfileAvatarSchema,
  (d) => ({ image: d.image }),
  (m) => ({ image: m.image }),
);

const imageTo = (i: AssistImage): MessageInitShape<typeof AssistImageSchema> =>
  i.kind === 'asset'
    ? { source: { case: 'assetId', value: i.id } }
    : { source: { case: 'data', value: { type: i.type, bytes: i.bytes } } };

const imageFrom = (i: AssistImagePb): unknown =>
  i.source.case === 'assetId'
    ? { kind: 'asset', id: i.source.value }
    : i.source.case === 'data'
      ? { kind: 'data', type: i.source.value.type, bytes: i.source.value.bytes }
      : {};

export const assistChatWire = wire<AssistChatDto, AssistChat>(
  AssistChatDto,
  AssistChatSchema,
  (d) => ({
    messages: d.messages.map((m) => ({ role: m.role, content: m.content, images: (m.images ?? []).map(imageTo) })),
  }),
  (m) => ({
    messages: m.messages.map((x) => ({
      role: x.role,
      content: x.content,
      ...(x.images.length ? { images: x.images.map(imageFrom) } : {}),
    })),
  }),
);
