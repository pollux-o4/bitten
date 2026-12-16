import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { ref } from 'vue';
import {
  BBentoGrid,
  BEmpty,
  BError,
  BLoader,
  BMediaTile,
  BMeter,
  BProgressiveImage,
  BSkeleton,
  BStackedMeter,
} from '../index';

const meta: Meta = { title: 'Components/Structure/States' };
export default meta;
// 진행 막대: 무채색 기본, 성공·위험만 색. 확정 진행과 불확정(끝을 모름)을 구분한다.
export const Meter: StoryObj = {
  render: () => ({
    components: { BMeter, BStackedMeter },
    setup: () => ({
      parts: [
        { key: 'models', label: '모델', value: 415, tone: 'tint', text: '415GB' },
        { key: 'library', label: '보관함', value: 22, tone: 'accent', text: '22GB' },
        { key: 'other', label: '기타', value: 314, tone: 'faint', text: '314GB' },
      ],
    }),
    template: `<div style="display:grid;gap:14px;width:min(320px,100%)">
      <BMeter label="내려받는 중" :progress="0.42" /><BMeter label="준비 중" indeterminate /><BMeter label="거의 가득" :progress="0.93" tone="danger" /><BStackedMeter :parts="parts" :total="932" label="디스크" /><BStackedMeter :parts="parts" :total="760" label="거의 참" warning /></div>`,
  }),
};
// 오류 한 줄: 누른 버튼 바로 옆에 둔다.
export const EmptyAndError: StoryObj = {
  render: () => ({
    components: { BEmpty, BError },
    template: `<div style="display:grid;gap:24px"><BError text="같은 이름의 파일이 이미 있어요." />
      <BEmpty icon="search">'아주긴검색어아주긴검색어아주긴검색어아주긴검색어아주긴검색어'에 맞는 파일 없음</BEmpty>
      <BEmpty icon="workflow" title="아직 워크플로 없음">ComfyUI에서 저장하면 여기에 자동 표시</BEmpty>
      <BEmpty icon="photos" size="page">아직 결과가 없어요.<template #action><button type="button">이미지 만들기</button></template></BEmpty><BEmpty icon="photos" size="row">이전 그림 없음</BEmpty></div>`,
  }),
};
// 불러오는 동안의 자리: 행·피드 글·3칸 격자. 올 글·칸과 같은 크기(4:5)라 붙을 때 화면이 튀지 않는다.
export const Skeleton: StoryObj = {
  render: () => ({
    components: { BSkeleton },
    template: `<div style="display:grid;gap:24px;width:min(520px,100%)">
      <BSkeleton label="불러오는 중" />
      <BSkeleton kind="post" :rows="1" label="불러오는 중" style="max-width:360px" />
      <BSkeleton kind="grid" :rows="2" label="불러오는 중" style="max-width:360px" />
    </div>`,
  }),
};
// 모양을 모르는 기다림: 브랜드 마크를 한 입씩. 늦게 나타나 빠른 기다림엔 안 보인다.
export const Loader: StoryObj = {
  render: () => ({
    components: { BLoader },
    template: `<div style="display:flex;gap:48px;align-items:center"><BLoader label="워크플로 불러오는 중" /><BLoader label="불러오는 중" :size="28" place="inline" :caption="false" /></div>`,
  }),
};
// 사진 칸 상태: 고르기 전·골라짐·못 불러옴(아이콘)·생성 중(무드 빛). 결과와 자리표시가 헷갈리지 않게.
export const MediaTileStates: StoryObj = {
  render: () => ({
    components: { BBentoGrid, BMediaTile },
    template: `<BBentoGrid photos style="width:min(360px,100%)">
      <BMediaTile :span="1" :ratio="1" alt="고르기 전" selection="off" />
      <BMediaTile :span="1" :ratio="1" alt="골라짐" selection="on" />
      <BMediaTile :span="1" :ratio="1" alt="못 불러옴" src="/missing.png" />
      <BMediaTile :span="1" :ratio="1" alt="생성 중" loading /></BBentoGrid>`,
  }),
};

const art = (a: string, b: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 3"><rect width="4" height="3" fill="${a}"/><circle cx="2.6" cy="1.3" r=".8" fill="${b}"/></svg>`)}`;
/** 점진 로딩: 썸네일(흐린 자리표시)을 먼저, 원본을 다 풀면 크로스페이드. '다시'는 원본이 늦게 오는 상황을 재현한다. */
export const Progressive: StoryObj = {
  render: () => ({
    components: { BProgressiveImage },
    setup() {
      const thumb = art('#6b5b95', '#feb236');
      const n = ref(0);
      const full = ref<string>();
      const replay = () => {
        n.value++;
        full.value = undefined;
        setTimeout(() => (full.value = art('#2a2342', '#ffd166')), 900);
      };
      replay();
      return { thumb, full, n, replay };
    },
    template: `<div style="display:grid;gap:10px;width:min(320px,100%)">
      <BProgressiveImage v-if="full" :key="n" :src="full" :placeholder="thumb" alt="예시" style="aspect-ratio:4/3;border-radius:14px" />
      <img v-else :src="thumb" alt="" style="aspect-ratio:4/3;width:100%;border-radius:14px;filter:blur(2px)" />
      <button @click="replay">다시</button></div>`,
  }),
};
