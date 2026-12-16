import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { ref } from 'vue';
import {
  BAttachmentStrip,
  BAttachmentView,
  BAudioPlayer,
  BChannelBar,
  BChannelSheet,
  BModalSheet,
  BPostCard,
  BPostComposer,
  t,
} from '../index';
import type { AttachItem, ChannelItem } from './post';
import { src } from './story-photo';

/** 게시물·채널 부품(SHARE-013): 게시물 카드, 첨부 종류별 보기, 쓰기, 채널 거르기 줄, 채널 관리. 극단 상태(긴 본문·첨부 10개·긴 채널 이름·채널 12개·영상 실패·민감)를 함께 둔다. */
const meta: Meta = { title: 'Components/Structure/Photos/Circle/Post' };
export default meta;

/** 8kHz 8비트 WAV. tone이면 말소리처럼 마디진 3초 소리(파형 확인용), 아니면 0.5초 무음. */
const silentWav = (tone = false): string => {
  const n = tone ? 24000 : 4000;
  const b = new DataView(new ArrayBuffer(44 + n));
  const w = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) b.setUint8(o + i, s.charCodeAt(i));
  };
  w(0, 'RIFF');
  b.setUint32(4, 36 + n, true);
  w(8, 'WAVEfmt ');
  b.setUint32(16, 16, true);
  b.setUint16(20, 1, true);
  b.setUint16(22, 1, true);
  b.setUint32(24, 8000, true);
  b.setUint32(28, 8000, true);
  b.setUint16(32, 1, true);
  b.setUint16(34, 8, true);
  w(36, 'data');
  b.setUint32(40, n, true);
  for (let i = 0; i < n; i++) {
    const u = i / n;
    const env = tone ? Math.sin(Math.PI * u) * Math.abs(Math.sin(u * 11)) : 0;
    b.setUint8(44 + i, Math.round(128 + 110 * env * Math.sin((i / 8000) * 2 * Math.PI * 220)));
  }
  return URL.createObjectURL(new Blob([b.buffer], { type: 'audio/wav' }));
};
const LONG =
  '오늘 만든 골목 시리즈 정리.\n비 온 뒤 네온이 바닥에 번지는 느낌을 살리려고 샘플러를 세 번 바꿨고, 마지막은 dpmpp_2m karras 28스텝.\n\n설정값은 첨부마다 같이 올렸으니 리믹스해서 각자 버전 올려 주면 좋겠음. 특히 3번째 장은 노이즈를 일부러 남겨 둔 거라 업스케일하지 말고 원본 비율로 봐 주기. 다음 주에는 같은 골목 낮 버전도 만들어 볼 생각.'.repeat(
    2,
  );
const CHANNELS: ChannelItem[] = [
  { id: 'c1', name: '풍경', about: '배경·장소 위주', editable: true },
  { id: 'c2', name: '캐릭터 시트와 표정 연습을 모아 두는 곳', editable: true },
  { id: 'c3', name: 'LoRA', about: '학습 결과 공유' },
  ...['애니', '실사', '컨셉아트', '음악', '영상', '질문', '자료', '잡담', '이벤트'].map((name, i) => ({
    id: `x${i}`,
    name,
  })),
];
const mixed = (wav: string): AttachItem[] => [
  ...[1, 2, 3, 5].map((n) => ({ key: `i${n}`, kind: 'image' as const, src: src(n), name: `alley-${n}.png` })),
  { key: 'v1', kind: 'video', src: '/missing.mp4', poster: src(4), name: 'loop.mp4', size: 18_400_000 },
  { key: 'v2', kind: 'video', src: '/missing-too.webm', name: 'broken.webm', failed: true },
  { key: 'a1', kind: 'audio', src: wav, name: '골목 앰비언스 루프 — 비 오는 밤.wav', size: 4044 },
  { key: 'a2', kind: 'audio', name: '열 수 없는 소리.mp3' },
  { key: 'f1', kind: 'file', src: '#', name: 'alley_workflow_api_final_final_v3.json', size: 23_871 },
  { key: 'f2', kind: 'file', src: '#', name: 'prompt-list.txt', size: 912 },
];

export const Card: StoryObj = {
  name: '게시물 · 고정·글만(긴 본문)·사진 여러 장·긴 채널 이름·민감',
  render: () => ({
    components: { BPostCard },
    setup: () => ({
      LONG,
      photos: [1, 2, 3].map((n) => ({ key: String(n), kind: 'image', src: src(n) })),
      one: [{ key: 'x', kind: 'image', src: src(5) }],
      longChannel: CHANNELS[1]?.name,
    }),
    template: `
      <div style="max-width:470px">
        <BPostCard name="지수" badge="방장" when="3일 전" pinned channel="공지" body="이번 주 주제: 비 오는 골목. 금요일까지 올려 주기" :attachments="[]" :likes="5" />
        <BPostCard name="민지" when="12분 전" :body="LONG" :attachments="[]" :comments="2" />
        <BPostCard name="도윤" when="1시간 전" :channel="longChannel" body="표정 세 장" :attachments="photos" :likes="2" />
        <BPostCard name="아주긴닉네임을쓰는사람" when="어제" sensitive body="민감 표시한 게시물" :attachments="one" />
      </div>`,
  }),
};

export const Attachments: StoryObj = {
  name: '첨부 10개 · 종류별(이미지 넘기기·영상·오디오·파일)·영상 실패·못 여는 소리 · 소리 재생기(GAL-001 7)',
  render: () => ({
    components: { BPostCard, BAttachmentView, BAudioPlayer },
    setup: () => {
      const items = mixed(silentWav());
      return { items, rows: items.slice(6), tone: silentWav(true) };
    },
    template: `
      <div style="display:grid;gap:24px;max-width:470px">
        <BPostCard name="하린" when="방금" channel="풍경" body="첨부 열 개 한 번에" :attachments="items" :likes="1" />
        <div style="display:grid;gap:8px;padding:0 12px">
          <div style="aspect-ratio:16/9"><BAttachmentView :item="items[5]" /></div>
          <BAttachmentView v-for="a in rows" :key="a.key" :item="a" />
          <BAudioPlayer :src="tone" />
        </div>
      </div>`,
  }),
};

export const Composer: StoryObj = {
  name: '쓰기 · 첨부 순서·빼기·상한 사전 차단·채널 고르기·첨부 줄 10개',
  render: () => ({
    components: { BPostComposer, BModalSheet, BAttachmentStrip },
    setup: () => {
      const attachments = ref<AttachItem[]>([
        { key: '1', kind: 'image', src: src(1), name: 'a.png', size: 2_400_000 },
        { key: '2', kind: 'video', poster: src(4), name: 'loop.mp4', size: 48_000_000 },
        { key: '3', kind: 'audio', name: 'rain.wav', size: 3_100_000 },
        { key: '4', kind: 'file', name: 'workflow_api.json', size: 23_871 },
      ]);
      const notice = ref(t('feed.compose.tooBig', { name: 'raw-footage.mov', limit: '100 MB' }));
      const add = (files: File[]) => {
        attachments.value = [
          ...attachments.value,
          ...files.map((f) => ({ key: f.name + f.size, kind: 'file' as const, name: f.name, size: f.size })),
        ];
      };
      const ten = ref<AttachItem[]>(
        Array.from({ length: 10 }, (_, i) => ({
          key: `t${i}`,
          kind: 'image' as const,
          src: src((i % 5) + 1),
          size: 1_000_000 * (i + 1),
        })),
      );
      return { ten, attachments, notice, add, channel: ref('c1'), body: ref(''), channels: CHANNELS.slice(0, 4), t };
    },
    template: `
      <div style="max-width:470px;padding:12px"><BAttachmentStrip v-model="ten" /></div>
      <BModalSheet :title="t('feed.post.compose')" :close-label="t('viewer.close.label')">
        <BPostComposer v-model:body="body" v-model:attachments="attachments" v-model:channel="channel" :channels="channels" :text-max="1000" :attach-max="10" :notice="notice" @add="add" />
      </BModalSheet>`,
  }),
};

export const Bar: StoryObj = {
  name: '채널 줄 · 12개 넘침 가로 밀기·긴 이름·「전체」 기본',
  render: () => ({
    components: { BChannelBar },
    setup: () => ({ current: ref<string>(), picked: ref('c2'), CHANNELS }),
    template: `
      <div style="display:grid;gap:12px;max-width:470px">
        <BChannelBar v-model="current" :channels="CHANNELS" />
        <BChannelBar v-model="picked" :channels="CHANNELS" />
        <BChannelBar :channels="[]" />
      </div>`,
  }),
};

export const Sheet: StoryObj = {
  name: '채널 관리 · 구성원 1개 남음·한도 다 씀·방장 순서 바꾸기',
  render: () => ({
    components: { BChannelSheet },
    setup: () => {
      const owned = ref(CHANNELS.slice(0, 5).map((c) => ({ ...c, editable: true })));
      return { CHANNELS, owned, mine: CHANNELS.slice(0, 1), full: CHANNELS.slice(0, 3) };
    },
    template: `
      <div style="display:grid;gap:32px;max-width:440px">
        <BChannelSheet :channels="mine" :remaining="1" :limit="2" :name-max="24" :about-max="80" />
        <BChannelSheet :channels="full" :remaining="0" :limit="2" :name-max="24" :about-max="80" />
        <BChannelSheet :channels="owned" :remaining="null" :limit="2" :name-max="24" :about-max="80" reorder @reorder="ids => owned = ids.map(id => owned.find(c => c.id === id))" />
      </div>`,
  }),
};
