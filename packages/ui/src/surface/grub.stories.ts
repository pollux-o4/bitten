import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { BGrub, BLinkState, BWell } from '../index';

const meta: Meta = { title: 'Components/Surface/Sheet/Grub' };
export default meta;

// AI 도우미 캐릭터 Grub: bitten을 한 입 뜯어먹은 애벌레. 기분 여덟 × 크기(머리 34 · 떠 있는 단추 40 · 첫 화면 76 · 마케팅 160).
export const Moods: StoryObj = {
  render: () => ({
    components: { BGrub },
    setup: () => ({
      moods: ['idle', 'think', 'chew', 'yay', 'oops', 'sleep', 'connect', 'read'] as const,
      sizes: [28, 40, 76, 160],
    }),
    template: `<div style="display:grid;gap:28px;padding:16px">
      <div v-for="m in moods" :key="m" style="display:flex;flex-wrap:wrap;align-items:center;gap:20px 28px">
        <code style="width:48px;color:var(--ink-muted)">{{ m }}</code>
        <BGrub v-for="s in sizes" :key="s" :mood="m" :size="s" />
      </div></div>`,
  }),
};

// 연결 상태 아바타(설정 > AI 도우미): 고리·배지·표정이 상태를 함께 알린다. 아래는 비밀 칸(API 키) 가리기·보기.
export const LinkStates: StoryObj = {
  render: () => ({
    components: { BLinkState, BWell },
    setup: () => ({ phases: ['idle', 'checking', 'ok', 'live', 'error'] as const, key: 'sk-local-demo' }),
    template: `<div style="display:grid;gap:24px;padding:16px;max-width:520px">
      <div style="display:flex;flex-wrap:wrap;gap:28px;align-items:end">
        <div v-for="p in phases" :key="p" style="display:grid;gap:8px;justify-items:center">
          <BLinkState :phase="p" /><code style="color:var(--ink-muted)">{{ p }}</code>
        </div>
      </div>
      <BWell v-model="key" label="API 키" :rows="1" secret placeholder="sk-…" />
    </div>`,
  }),
};
