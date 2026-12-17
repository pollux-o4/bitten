import type { AssetDto } from '@bitten/contracts';
import { t } from '@bitten/ui';
import { useBitten } from '../lib/store';
import TrashView from '../views/TrashView.vue';
import UndoToast from '../views/UndoToast.vue';
import { scenario, withGallery } from './scenario';

const SAMPLE_TRASH: AssetDto[] = [
  {
    id: 'trash-1',
    jobId: 'job-1',
    prompt: 'a quiet forest cabin',
    model: 'sdxl',
    width: 512,
    height: 512,
    seed: 42,
    favorite: false,
    createdAt: Date.now() - 86_400_000,
    location: 'trash',
    trashedAt: Date.now() - 3_600_000,
  },
  {
    id: 'trash-2',
    jobId: 'job-2',
    prompt: 'sunny coast',
    model: 'sdxl',
    width: 512,
    height: 512,
    seed: 99,
    favorite: false,
    createdAt: Date.now() - 172_800_000,
    location: 'trash',
    trashedAt: Date.now() - 7_200_000,
  },
];

export default {
  title: 'App/방장/갤러리/휴지통',
  tags: ['review'],
  parameters: { layout: 'padded', spec: 'GAL-001' },
  decorators: [withGallery],
  render: () => ({ components: { TrashView }, template: '<TrashView />' }),
};

export const Empty = {
  name: '빈 휴지통',
  loaders: [
    async () => {
      await scenario('idle', 'gallery')();
      useBitten().state.trash = [];
    },
  ],
};

export const Selected = {
  name: '선택 상태',
  loaders: [
    async () => {
      await scenario('idle', 'gallery')();
      useBitten().state.trash = [...SAMPLE_TRASH];
    },
  ],
  play: async ({ canvasElement }: { canvasElement: HTMLElement }) => {
    // 휴지통 목록을 다시 읽은 뒤의 칸을 누른다(먼저 누르면 사라질 id를 고른다).
    await new Promise((r) => setTimeout(r, 300));
    canvasElement.querySelector<HTMLElement>('.b-tile')?.click();
  },
};

export const Confirm = {
  name: '영구 삭제 확인 창',
  loaders: [
    async () => {
      await scenario('idle', 'gallery')();
      useBitten().state.trash = [...SAMPLE_TRASH];
    },
  ],
  play: async ({ canvasElement }: { canvasElement: HTMLElement }) => {
    const btn = [...canvasElement.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
      b.textContent?.includes('휴지통 비우기'),
    );
    btn?.click();
  },
};

/** 극한: 휴지통 가득(120장)을 모두 고른 상태 · 큰 개수 · 고르기 막대 폭. */
export const SelectedExtreme = {
  name: '선택 상태(극한 · 120장 모두)',
  loaders: [scenario('trash-many', 'gallery')],
  play: async ({ canvasElement }: { canvasElement: HTMLElement }) => {
    await new Promise((r) => setTimeout(r, 600));
    for (const el of canvasElement.querySelectorAll<HTMLElement>('.b-tile')) el.click();
  },
};

// 되돌리기 토스트: 앱 셸이 쓰는 실제 컴포넌트를 그대로 띄운다.
export const UndoToastStory = {
  name: '되돌리기 토스트',
  render: () => ({
    components: { UndoToast },
    setup: () => ({ toast: { message: t('asset.done.trash', { count: 1 }), undo: async () => {} } }),
    template: '<UndoToast :toast="toast" />',
  }),
};
