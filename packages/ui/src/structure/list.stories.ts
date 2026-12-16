import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { ref } from 'vue';
import {
  BActionRow,
  BClampText,
  BDisclosure,
  BFoldCard,
  BFolderShelf,
  BFoldToggle,
  BIcon,
  BListGroup,
  BListRow,
  BPressButton,
} from '../index';

const meta: Meta = { title: 'Components/Structure/List' };
export default meta;
export const Grouped: StoryObj = {
  render: () => ({
    components: { BIcon, BListGroup, BListRow, BPressButton },
    setup: () => ({ open: ref(true), shut: ref(false) }),
    template: `<div style="display:grid;gap:12px;max-width:520px;padding:12px">
      <BListGroup v-model:open="open" title="bitten" icon="folder" :count="2" collapsible>
        <BListRow title="head-swap" meta="교체 · 오늘" icon="swap" />
        <BListRow title="t2i-krea2-turbo-아주-긴-이름은-말줄임으로-끝난다" meta="생성 · 3일 전" icon="sparkles" />
      </BListGroup>
      <BListGroup v-model:open="shut" title="Common" icon="folder" :count="14" collapsible />
      <BListGroup title="동작 있는 묶음" icon="folder" :count="1" collapsible>
        <template #actions><BPressButton variant="plain" shape="round" label="폴더 관리"><BIcon name="more" :size="18" /></BPressButton></template>
        <BListRow title="head-swap" meta="교체 · 오늘" icon="swap"><template #actions><BPressButton variant="plain" shape="round" label="head-swap 관리"><BIcon name="more" :size="18" /></BPressButton></template></BListRow>
      </BListGroup>
      <BListGroup title="여러 개 고르기"><BListRow title="head-swap" meta="교체" :checked="open" @select="open = !open" /><BListRow title="upscale" :checked="false" /></BListGroup>
      <BListGroup title="고정 묶음"><BListRow title="clear-cache" icon="settings" /></BListGroup>
      <BListGroup title="상태 꼬리표" :count="3"><BListRow title="프롬프트" meta="a quiet poster" tag="친구" tag-tone="solid" /><BListRow title="단계 수" meta="20" tag="나" tag-tone="soft" /><BListRow title="박스 1 · 아주 긴 글은 말줄임으로 끝나고 꼬리표는 밀리지 않는다" meta="BOX TEXT 1 — a long caption that would overflow" tag="고정" /></BListGroup>
    </div>`,
  }),
};
export const ActionRow: StoryObj = {
  render: () => ({
    components: { BActionRow, BPressButton },
    template: `<div style="display:grid;gap:24px;max-width:340px;padding:12px">
      <BActionRow title="새 버전 준비됨" note="업데이트하면 화면을 다시 엶"><BPressButton variant="primary">업데이트</BPressButton></BActionRow>
      <BActionRow tone="danger" title="bitten host 연결 안 됨" note="서버 응답 없음 · 로컬에서 데몬 실행 후 다시 연결"><BPressButton>다시 연결</BPressButton></BActionRow>
      <BActionRow title="설치됨" note="홈 화면이나 앱 목록에서 열기" />
    </div>`,
  }),
};
export const Disclosure: StoryObj = {
  render: () => ({
    components: { BDisclosure, BFoldCard },
    setup: () => ({ a: ref(true), b: ref(false), c: ref(true) }),
    template: `<div style="display:grid;gap:12px;max-width:520px;padding:12px">
      <BDisclosure v-model:open="a" title="모델" color="#335" :count="3"><p>본문</p></BDisclosure>
      <BDisclosure v-model:open="b" title="접힌 구획" :count="5"><p>본문</p></BDisclosure>
      <!-- 접는 카드: 결론 한 줄(표식+요약)과 근거. tone별 표식 -->
      <BFoldCard v-model:open="c" tone="ok" title="이 PC에서 돌아감" summary="VRAM 12GB" foldable><p>근거</p></BFoldCard>
      <BFoldCard tone="warn" title="모델 2개 없음" summary="3.4GB" />
      <BFoldCard tone="busy" title="확인 중" />
      <BFoldCard tone="idle" title="아직 모름" />
    </div>`,
  }),
};

export const FolderShelf: StoryObj = {
  render: () => ({
    components: { BFolderShelf, BListGroup, BListRow },
    setup: () => ({
      open: ref('portraits'),
      folders: [
        { dir: 'portraits', count: 3 },
        { dir: 'landscapes', count: 1 },
        { dir: 'video', count: 2 },
      ],
    }),
    template: `<BFolderShelf v-model="open" :folders="folders"><template #default="{ dir }">
      <BListGroup :title="dir" icon="folder"><BListRow v-for="n in 3" :key="n" :title="dir + ' ' + n" meta="생성" icon="sparkles" /></BListGroup>
    </template></BFolderShelf>`,
  }),
};

/** 긴 글 접기(BClampText): 짧은 글·긴 문장·구조 값(JSON). 토글 위치는 부모가 정한다. */
const LONG = '비 내린 네온 골목, 우산 든 사람, 시네마틱, 필름 그레인, '.repeat(20);
const JSON_TEXT = JSON.stringify({
  9: { class_type: 'SaveImage', inputs: { filename_prefix: 'moss', images: ['18', 0] } },
}).repeat(12);
export const ClampText: StoryObj = {
  render: () => ({
    components: { BClampText, BFoldToggle },
    setup: () => ({
      rows: [
        { text: '안개 낀 새벽 호수', code: false },
        { text: LONG, code: false },
        { text: JSON_TEXT, code: true },
      ].map((r) => ({ ...r, open: ref(false), over: ref(false) })),
    }),
    template: `<div style="max-width:420px;display:grid;gap:16px"><div v-for="(r, i) in rows" :key="i" style="display:grid;gap:4px"><BClampText v-model:open="r.open.value" v-model:overflow="r.over.value" :text="r.text" :code="r.code" /><BFoldToggle v-if="r.over.value" v-model="r.open.value" style="justify-self:end" /></div></div>`,
  }),
};
