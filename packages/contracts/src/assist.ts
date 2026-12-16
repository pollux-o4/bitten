import * as v from 'valibot';
import { Bytes } from './bytes.ts';
import type { ErrorCode } from './errors.ts';

export function normalizeLlmUrl(raw: string): string | undefined {
  const text = raw.trim().replace(/\/+$/, '');
  const url = text && !/^[a-z][\w+.-]*:\/\//i.test(text) ? `http://${text}` : text;
  return /^https?:\/\/[^\s/]+/i.test(url) ? url : undefined;
}

export function assistLinkName(name: string | undefined, url: string): string {
  return name?.trim() || new URL(url).host;
}

const HttpUrl = v.pipe(
  v.string(),
  v.check((raw) => normalizeLlmUrl(raw) !== undefined, 'invalid url'),
  v.transform((raw) => normalizeLlmUrl(raw) as string),
);

export const assistKeyHint = (key: string) => `••••${key.length >= 12 ? key.slice(-4) : ''}`;

export const AssistLinkDto = v.object({
  id: v.string(),
  name: v.string(),
  url: v.string(),
  model: v.optional(v.string()),
  keyHint: v.optional(v.string()),
});
export type AssistLinkDto = v.InferOutput<typeof AssistLinkDto>;

export const AssistSettingsDto = v.object({
  enabled: v.boolean(),
  activeId: v.optional(v.string()),
  links: v.array(AssistLinkDto),
});
export type AssistSettingsDto = v.InferOutput<typeof AssistSettingsDto>;

export const AssistBriefDto = v.object({ enabled: v.boolean(), model: v.optional(v.string()) });
export type AssistBriefDto = v.InferOutput<typeof AssistBriefDto>;

const Name = v.pipe(v.string(), v.maxLength(80));

export const AssistProbeDto = v.object({
  url: HttpUrl,
  key: v.optional(v.string()),
  linkId: v.optional(v.string()),
});
export type AssistProbeDto = v.InferOutput<typeof AssistProbeDto>;

export const AssistProbeResultDto = v.object({
  models: v.array(v.string()),
});
export type AssistProbeResultDto = v.InferOutput<typeof AssistProbeResultDto>;

export const CreateAssistLinkDto = v.object({
  name: v.optional(Name),
  url: HttpUrl,
  key: v.optional(v.string()),
  model: v.optional(v.string()),
});
export type CreateAssistLinkDto = v.InferOutput<typeof CreateAssistLinkDto>;

export const PatchAssistLinkDto = v.object({
  name: v.optional(Name),
  url: v.optional(HttpUrl),
  key: v.optional(v.nullable(v.string())),
  model: v.optional(v.nullable(v.string())),
});
export type PatchAssistLinkDto = v.InferOutput<typeof PatchAssistLinkDto>;

export const PatchAssistDto = v.object({
  enabled: v.optional(v.boolean()),
  activeId: v.optional(v.string()),
});
export type PatchAssistDto = v.InferOutput<typeof PatchAssistDto>;

// 클라우드 LLM 키 인증이 5~7초 걸리는 경우를 고려한 상한
export const ASSIST_PROBE_TIMEOUT_MS = 20_000;

export const ASSIST_CHAT = { messages: 40, content: 32_000 } as const;
export const ASSIST_MEMBER_PER_MINUTE = 10;

export const ASSIST_IMAGE = { max: 4, edge: 1024, bytes: 1024 * 1024 } as const;
export const ASSIST_BODY_MAX =
  ASSIST_IMAGE.max * ASSIST_IMAGE.bytes + ASSIST_CHAT.messages * ASSIST_CHAT.content * 3 + 64 * 1024;

// 원격 URL은 보안상 거부하고 갤러리 id 또는 축소 바이트만 허용
export const ASSIST_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;
export const AssistImage = v.variant('kind', [
  v.object({ kind: v.literal('asset'), id: v.pipe(v.string(), v.minLength(1), v.maxLength(200)) }),
  v.object({
    kind: v.literal('data'),
    type: v.picklist(ASSIST_IMAGE_TYPES),
    bytes: Bytes(ASSIST_IMAGE.bytes),
  }),
]);
export type AssistImage = v.InferOutput<typeof AssistImage>;

export const AssistMessage = v.pipe(
  v.object({
    role: v.picklist(['user', 'assistant']),
    content: v.pipe(v.string(), v.maxLength(ASSIST_CHAT.content)),
    images: v.optional(v.pipe(v.array(AssistImage), v.maxLength(ASSIST_IMAGE.max))),
  }),
  v.check((m) => m.role === 'user' || !m.images?.length, 'images are user-only'),
);
export type AssistMessage = v.InferOutput<typeof AssistMessage>;

export const AssistChatDto = v.object({
  messages: v.pipe(
    v.array(AssistMessage),
    v.minLength(1),
    v.maxLength(ASSIST_CHAT.messages),
    v.check((ms) => ms.reduce((n, m) => n + (m.images?.length ?? 0), 0) <= ASSIST_IMAGE.max, 'too many images'),
  ),
});
export type AssistChatDto = v.InferOutput<typeof AssistChatDto>;

export const ASSIST_STREAM_ERRORS = [
  'assist.unreachable',
  'assist.keyRejected',
  'assist.failed',
] as const satisfies readonly ErrorCode[];

export const AssistEvent = v.variant('type', [
  v.object({ type: v.literal('delta'), text: v.string() }),
  v.object({ type: v.literal('thinking'), text: v.string() }),
  v.object({ type: v.literal('done') }),
  v.object({ type: v.literal('error'), code: v.picklist(ASSIST_STREAM_ERRORS) }),
]);
export type AssistEvent = v.InferOutput<typeof AssistEvent>;
