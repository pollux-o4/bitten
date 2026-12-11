import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { BGrub } from '../index';

const meta: Meta = { title: 'Components/Surface/Sheet/Grub' };
export default meta;

// AI 도우미 캐릭터 Grub: bitten을 한 입 뜯어먹은 애벌레. 기분 셋 × 크기(머리 34 · 떠 있는 단추 40 · 첫 화면 76 · 마케팅 160).
export const Moods: StoryObj = {
  render: () => ({
    components: { BGrub },
    setup: () => ({ moods: ['idle', 'think', 'chew'] as const, sizes: [28, 40, 76, 160] }),
    template: `<div style="display:grid;gap:28px;padding:16px">
      <div v-for="m in moods" :key="m" style="display:flex;flex-wrap:wrap;align-items:end;gap:20px 28px">
        <code style="width:48px;color:var(--ink-muted)">{{ m }}</code>
        <BGrub v-for="s in sizes" :key="s" :mood="m" :size="s" />
      </div></div>`,
  }),
};
