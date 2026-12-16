// ASSIST-001·003 방장 쪽 도우미: 설정 전체(host 정본)·연결 CRUD·갤러리 사진 붙이기. 대화 규칙은 assist(공용).
import type {
  AssistBriefDto,
  AssistSettingsDto,
  CreateAssistLinkDto,
  PatchAssistDto,
  PatchAssistLinkDto,
} from '@bitten/contracts';
import { computed } from 'vue';
import { api } from './api';
import { setAssistPort, useAssist } from './assist';

const briefOf = (s: AssistSettingsDto): AssistBriefDto => {
  const model = s.links.find((l) => l.id === s.activeId)?.model;
  return { enabled: s.enabled, ...(model ? { model } : {}) };
};

/** 방장 앱: 도우미를 방장 길로 붙이고 설정 동작까지 준다. */
export function useOwnerAssist() {
  const core = useAssist();
  const { state, load } = core;
  setAssistPort({
    async brief() {
      state.settings = await api.assist();
      return briefOf(state.settings);
    },
    chat: api.assistChat,
  });
  async function patch(body: PatchAssistDto) {
    state.settings = await api.patchAssist(body);
    state.brief = briefOf(state.settings);
    if (!state.settings.enabled) state.open = false;
  }
  /** ASSIST-003 · 연결 CRUD(Template Method): 바꾼 뒤 설정 전체를 다시 읽는다 — 쓰는 연결·켜짐이 같이 바뀔 수 있다. */
  async function mutate<T>(call: () => Promise<T>): Promise<T> {
    const out = await call();
    await load();
    if (!state.settings?.enabled) state.open = false;
    return out;
  }
  return {
    ...core,
    patch,
    links: {
      create: (body: CreateAssistLinkDto) => mutate(() => api.createAssistLink(body)),
      update: (id: string, body: PatchAssistLinkDto) => mutate(() => api.patchAssistLink(id, body)),
      remove: (id: string) => mutate(() => api.removeAssistLink(id)),
    },
    /** 쓰는 연결(채팅 머리의 모델 이름 등). */
    activeLink: computed(() => state.settings?.links.find((l) => l.id === state.settings?.activeId)),
    probe: api.probeAssist,
    /** 갤러리 사진은 id만 보낸다(원본 줄이기는 host). */
    attachAsset: (id: string) => core.put([{ src: api.fileUrl(id, 'thumb'), ref: { kind: 'asset', id } }]),
  };
}
