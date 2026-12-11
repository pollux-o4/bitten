// ASSIST-001 · AI 도우미 설정 규칙: 저장 한 벌(store) · 키 비노출 · 확인된 주소에서만 켜기. LLM은 포트로만 본다.

import type {
  AssistChatDto,
  AssistEvent,
  AssistImage,
  AssistProbeDto,
  AssistProbeResultDto,
  AssistSettingsDto,
  PatchAssistDto,
} from '@bitten/contracts';
import { badImage, toLlmImage } from './assist-image.ts';
import type { LlmConnection, LlmFactory, LlmMessage } from './assist-llm.ts';
import { HttpError } from './errors.ts';
import type { AssistRecord, Store } from './store.ts';

const ID = 'default';
const unreachable = () => new HttpError(409, 'assist server unreachable', 'assist.unreachable');

/** 부분 갱신 한 규칙: 값 = 교체 · null = 지움 · 없음 = 유지. 빈 글자는 지움과 같다. */
function merge(prev: string | undefined, next: string | null | undefined): string | undefined {
  if (next === undefined) return prev;
  return next?.trim() || undefined;
}

const toDto = (r?: AssistRecord): AssistSettingsDto => ({
  enabled: Boolean(r?.enabled),
  ...(r?.url ? { url: r.url } : {}),
  ...(r?.model ? { model: r.model } : {}),
  hasKey: Boolean(r?.key),
});

export interface AssistServiceDeps {
  store: Store;
  llm: LlmFactory;
  now: () => number;
  /** 갤러리 그림 원본. 없으면 undefined. */
  readAsset: (id: string) => Promise<Uint8Array | undefined>;
}

export function createAssistService(deps: AssistServiceDeps) {
  /** 출처별 바이트 얻기(Strategy) → 정규화는 한 곳. */
  const bytesOf = async (image: AssistImage): Promise<Uint8Array> => {
    if (image.kind === 'data') return Buffer.from(image.url.slice(image.url.indexOf(',') + 1), 'base64');
    const bytes = await deps.readAsset(image.id).catch(() => undefined);
    if (!bytes) throw badImage();
    return bytes;
  };
  const toLlm = async ({ role, content, images }: AssistChatDto['messages'][number]): Promise<LlmMessage> => ({
    role,
    content,
    ...(images?.length ? { images: await Promise.all(images.map(async (i) => toLlmImage(await bytesOf(i)))) } : {}),
  });

  const read = () => deps.store.assist.get(ID);
  /** 이 연결이 LLM으로 답하는가. 아니면 409. */
  async function verify(conn: LlmConnection): Promise<string[]> {
    try {
      return await deps.llm(conn).models();
    } catch {
      throw unreachable();
    }
  }

  return {
    get: () => toDto(read()),

    probe: async ({ url, key }: AssistProbeDto): Promise<AssistProbeResultDto> => ({
      models: await verify({ url, key: key || read()?.key }),
    }),

    async update(patch: PatchAssistDto): Promise<AssistSettingsDto> {
      const prev = read();
      const url = merge(prev?.url, patch.url);
      const key = merge(prev?.key, patch.key);
      const model = merge(prev?.model, patch.model);
      const enabled = patch.enabled ?? prev?.enabled ?? false;
      if (enabled) {
        if (!url) throw unreachable();
        await verify({ url, key }); // 켜기 직전에 다시 확인
      }
      const next: AssistRecord = {
        id: ID,
        createdAt: prev?.createdAt ?? deps.now(),
        enabled: enabled && Boolean(url),
        ...(url ? { url } : {}),
        ...(key ? { key } : {}),
        ...(model ? { model } : {}),
      };
      deps.store.assist.save(next);
      return toDto(next);
    },

    /** 꺼져 있으면 409, 사진이 그림이 아니면 400(둘 다 스트림 전). 그다음 끊길 때까지 이벤트를 흘려 보낸다. */
    async chat({ messages }: AssistChatDto): Promise<(signal: AbortSignal) => AsyncIterable<AssistEvent>> {
      const r = read();
      if (!r?.enabled || !r.url) throw new HttpError(409, 'assist is disabled', 'assist.disabled');
      const port = deps.llm({ url: r.url, key: r.key, model: r.model });
      const prepared = await Promise.all(messages.map(toLlm));
      return (signal) => port.chat(prepared, signal);
    },
  };
}
export type AssistService = ReturnType<typeof createAssistService>;
