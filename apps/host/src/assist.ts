// ASSIST-001 · ASSIST-003

import { randomUUID } from 'node:crypto';
import {
  ASSIST_MEMBER_PER_MINUTE,
  type AssistBriefDto,
  type AssistChatDto,
  type AssistEvent,
  type AssistImage,
  type AssistLinkDto,
  type AssistProbeDto,
  type AssistProbeResultDto,
  type AssistSettingsDto,
  assistKeyHint,
  assistLinkName,
  type CreateAssistLinkDto,
  type PatchAssistDto,
  type PatchAssistLinkDto,
} from '@bitten/contracts';
import { badImage, toLlmImage } from './assist-image.ts';
import { type LlmConnection, type LlmFactory, type LlmMessage, LlmProbeError } from './assist-llm.ts';
import { HttpError } from './errors.ts';
import { createWindowLimit } from './share-access.ts';
import type { AssistLinkRecord, AssistRecord, Store } from './store.ts';

const ID = 'default';
const unreachable = () => new HttpError(409, 'assist server unreachable', 'assist.unreachable');
const missing = () => new HttpError(404, 'assist link not found', 'assist.linkNotFound');

function merge(prev: string | undefined, next: string | null | undefined): string | undefined {
  if (next === undefined) return prev;
  return next?.trim() || undefined;
}

function linkRecord(
  id: string,
  createdAt: number,
  f: { name?: string | undefined; url: string; key?: string | undefined; model?: string | undefined },
): AssistLinkRecord {
  const key = f.key?.trim();
  const model = f.model?.trim();
  return {
    id,
    createdAt,
    name: assistLinkName(f.name, f.url),
    url: f.url,
    ...(key ? { key } : {}),
    ...(model ? { model } : {}),
  };
}

const toLinkDto = (r: AssistLinkRecord): AssistLinkDto => ({
  id: r.id,
  name: r.name,
  url: r.url,
  ...(r.model ? { model: r.model } : {}),
  ...(r.key ? { keyHint: assistKeyHint(r.key) } : {}),
});

export interface AssistServiceDeps {
  store: Store;
  llm: LlmFactory;
  now: () => number;
  readAsset: (id: string) => Promise<Uint8Array | undefined>;
  /** SHARE-001 13: 방장이 친구에게 Grub을 열었는가(정본은 함께 쓰기 설정). */
  memberAllowed: () => boolean;
}

export function createAssistService(deps: AssistServiceDeps) {
  const bytesOf = async (image: AssistImage): Promise<Uint8Array> => {
    if (image.kind === 'data') return Buffer.from(image.bytes);
    const bytes = await deps.readAsset(image.id).catch(() => undefined);
    if (!bytes) throw badImage();
    return bytes;
  };
  const toLlm = async ({ role, content, images }: AssistChatDto['messages'][number]): Promise<LlmMessage> => ({
    role,
    content,
    ...(images?.length ? { images: await Promise.all(images.map(async (i) => toLlmImage(await bytesOf(i)))) } : {}),
  });

  const links = deps.store.assistLinks;
  /** 옛 한 벌 설정(ASSIST-001) 마이그레이션. */
  function read(): AssistRecord | undefined {
    const r = deps.store.assist.get(ID);
    if (!r?.url) return r;
    const link = linkRecord(randomUUID(), r.createdAt, { url: r.url, key: r.key, model: r.model });
    const next: AssistRecord = { id: ID, createdAt: r.createdAt, enabled: r.enabled, activeId: link.id };
    deps.store.transaction(() => {
      links.save(link);
      deps.store.assist.save(next);
    });
    return next;
  }
  function linkOf(id: string): AssistLinkRecord {
    const link = links.get(id);
    if (!link) throw missing();
    return link;
  }
  const overMemberLimit = createWindowLimit(ASSIST_MEMBER_PER_MINUTE, 60_000, deps.now);
  const active = () => {
    const id = read()?.activeId;
    return id ? links.get(id) : undefined;
  };
  async function verify(conn: LlmConnection): Promise<string[]> {
    try {
      return await deps.llm(conn).models();
    } catch (e) {
      if (e instanceof LlmProbeError && e.failure !== 'unreachable')
        throw new HttpError(409, `assist ${e.failure}`, `assist.${e.failure}`);
      throw unreachable();
    }
  }
  const saveSettings = (enabled: boolean, activeId: string | undefined) =>
    deps.store.assist.save({
      id: ID,
      createdAt: read()?.createdAt ?? deps.now(),
      enabled: enabled && Boolean(activeId),
      ...(activeId ? { activeId } : {}),
    });

  return {
    get(): AssistSettingsDto {
      const r = read();
      return {
        enabled: Boolean(r?.enabled && r.activeId),
        ...(r?.activeId ? { activeId: r.activeId } : {}),
        // 저장소는 최근 것부터 → 뒤집어 만든 순서(O(n))
        links: links.list().reverse().map(toLinkDto),
      };
    },

    probe: async ({ url, key, linkId }: AssistProbeDto): Promise<AssistProbeResultDto> => ({
      models: await verify({ url, key: key || (linkId ? links.get(linkId)?.key : undefined) }),
    }),

    async createLink({ name, url, key, model }: CreateAssistLinkDto): Promise<AssistLinkDto> {
      await verify({ url, key: key || undefined });
      const link = linkRecord(randomUUID(), deps.now(), { name, url, key, model });
      links.save(link);
      const r = read();
      if (!r?.activeId) saveSettings(false, link.id);
      return toLinkDto(link);
    },

    async patchLink(id: string, patch: PatchAssistLinkDto): Promise<AssistLinkDto> {
      const prev = linkOf(id);
      const url = patch.url ?? prev.url;
      const key = merge(prev.key, patch.key);
      if (url !== prev.url || key !== prev.key) await verify({ url, key });
      const next = linkRecord(id, prev.createdAt, {
        name: patch.name ?? prev.name,
        url,
        key,
        model: merge(prev.model, patch.model),
      });
      links.save(next);
      return toLinkDto(next);
    },

    removeLink(id: string): void {
      linkOf(id);
      const r = read();
      deps.store.transaction(() => {
        links.remove(id);
        if (r?.activeId === id) saveSettings(false, undefined);
      });
    },

    async update(patch: PatchAssistDto): Promise<AssistSettingsDto> {
      const r = read();
      if (patch.activeId !== undefined) linkOf(patch.activeId);
      const activeId = patch.activeId ?? r?.activeId;
      const enabled = patch.enabled ?? r?.enabled ?? false;
      if (enabled) {
        if (!activeId) throw unreachable();
        await verify(linkOf(activeId));
      }
      saveSettings(enabled, activeId);
      return this.get();
    },

    brief(): AssistBriefDto {
      const link = read()?.enabled ? active() : undefined;
      return { enabled: !!link, ...(link?.model ? { model: link.model } : {}) };
    },

    /** 참여자 상태: 방장이 친구에게 열었고 켜져 있을 때만(SHARE-001 13). */
    memberBrief(): AssistBriefDto {
      return deps.memberAllowed() ? this.brief() : { enabled: false };
    },

    async memberChat(dto: AssistChatDto, member: string) {
      if (!this.memberBrief().enabled) throw new HttpError(403, 'assist is not shared', 'assist.notShared');
      if (overMemberLimit(member)) throw new HttpError(429, 'too many assist messages', 'assist.busy');
      if (dto.messages.some((m) => m.images?.some((i) => i.kind === 'asset')))
        throw new HttpError(403, 'gallery images are owner-only', 'share.notAllowed');
      return this.chat(dto);
    },

    async chat({ messages }: AssistChatDto): Promise<(signal: AbortSignal) => AsyncIterable<AssistEvent>> {
      const link = read()?.enabled ? active() : undefined;
      if (!link) throw new HttpError(409, 'assist is disabled', 'assist.disabled');
      const port = deps.llm(link);
      const prepared = await Promise.all(messages.map(toLlm));
      return (signal) => port.chat(prepared, signal);
    },
  };
}
export type AssistService = ReturnType<typeof createAssistService>;
