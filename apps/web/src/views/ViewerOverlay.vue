<script setup lang="ts">
import type { AssetDto } from '@bitten/contracts';
import {
  BClampText,
  BFoldToggle,
  BIcon,
  BPressButton,
  BProgressiveImage,
  BSheet,
  t,
  useModal,
  useSharedEnter,
} from '@bitten/ui';
import { computed, onUnmounted, ref, watch } from 'vue';
import { api } from '../lib/api';
import { ACTIONS_AT, type AssetActionId, assetAction } from '../lib/asset-actions';
import { useAssetFlow } from '../lib/asset-flow';
import { useAssist } from '../lib/assist';
import { ago, altText, looksStructured } from '../lib/format';
import { useListCursor } from '../lib/listCursor';
import { canShareFiles, shareAssets } from '../lib/share';
import { useBitten } from '../lib/store';
import { swipeIntent } from '../lib/swipe';
import { notify } from '../lib/toast';
import AssetInfoEdit from './AssetInfoEdit.vue';

/** 사진 앱식 뷰어. 항상 다크(이미지 영역 검정, DESIGN.md §3). 넘겨도 다시 마운트하지 않는다(IX-04). */
/** items: 넘겨 볼 목록(갤러리·비밀 폴더). 뷰어는 목록의 출처를 모른다. */
const props = defineProps<{ id: string; items: readonly AssetDto[] }>();
const emit = defineEmits<{
  close: [];
  select: [id: string];
  reuse: [prompt: string];
  edit: [id: string];
}>();
const { state, favorite } = useBitten();
const flow = useAssetFlow();
/** ASSIST-002: 켜져 있으면 이 사진을 도우미에 붙이고 채팅을 연다. 비밀 폴더 사진은 밖(LLM)으로 보내지 않는다. */
const assist = useAssist();
const askable = computed(() => assist.enabled.value && asset.value?.location === 'library');
function askAbout() {
  if (!asset.value) return;
  assist.attachAsset(asset.value.id);
  assist.state.open = true;
  emit('close');
}
/** 사진을 다루는 아이콘 줄: 표(ASSET_ACTIONS)에서 그린다. 위험 동작은 끝에(iOS 사진 앱 배치). */
const TOOLS = computed(() =>
  ACTIONS_AT[asset.value?.location === 'vault' ? 'vault' : 'assets'].map((id) => ({ id, ...assetAction(id) })),
);
const failed = ref(false);
/** 공유 시트가 있는 기기만 공유 버튼(없으면 옆의 내려받기와 같은 일이라 숨긴다). */
const shareable = canShareFiles();
const share = () => {
  const a = asset.value;
  if (a) void shareAssets([a.id]).then((r) => r === 'failed' && notify({ message: t('asset.fail.share') }));
};
/** 긴 프롬프트(워크플로 JSON 등)는 BClampText가 접고 넘침을 알린다. 펼침 상태만 여기서 갖고, 넘기면 다시 접는다. */
const expanded = ref(false);
const clamped = ref(false);
watch(
  () => props.id,
  () => {
    failed.value = false;
    expanded.value = false;
  },
);
const cursor = useListCursor(
  () => props.items,
  () => props.id,
);
const { current: asset, index, total } = cursor;
/** 닫은 뒤 끝난 작업이 뷰어를 다시 열지 않게. */
let closed = false;
onUnmounted(() => {
  closed = true;
});
const close = () => {
  closed = true;
  emit('close');
};
const root = ref<HTMLElement>();
const chrome = ref(true);
// 연 썸네일 자리에서 이미지가 날아와 커진다(공유 요소 전환, 첫 한 번만).
const fly = useSharedEnter(props.id);

const step = (d: number) => {
  const next = cursor.neighbor(d);
  if (next) emit('select', next.id);
};

// 끌기: 가로 = 이전/다음, 아래로 = 닫기(IX-03). 끄는 동안 이미지가 손가락을 따라온다.
const drag = ref({ x: 0, y: 0, on: false });
let start = { x: 0, y: 0, t: 0, id: -1 };
const down = (e: PointerEvent) => {
  if (drag.value.on || e.button !== 0) return; // 두 번째 손가락·오른쪽 버튼은 무시(끄는 중 튐 방지)
  (e.currentTarget as HTMLElement | null)?.setPointerCapture?.(e.pointerId); // 밖으로 나가도 계속 끈다
  start = { x: e.clientX, y: e.clientY, t: Date.now(), id: e.pointerId };
  drag.value = { x: 0, y: 0, on: true };
};
const move = (e: PointerEvent) => {
  if (!drag.value.on || e.pointerId !== start.id) return;
  const x = e.clientX - start.x;
  const y = e.clientY - start.y;
  drag.value = Math.abs(x) > Math.abs(y) ? { x, y: 0, on: true } : { x: 0, y: Math.max(0, y), on: true };
};
const up = (e: PointerEvent) => {
  if (!drag.value.on || e.pointerId !== start.id) return;
  const { x, y } = drag.value;
  drag.value = { x: 0, y: 0, on: false };
  // 취소(스크롤·시스템 제스처가 가져감)는 원위치만: 넘기기·닫기·정보 토글을 하지 않는다.
  if (e.type === 'pointercancel') return;
  const intent = swipeIntent(x, y, Date.now() - start.t);
  if (intent === 'close') return close();
  if (intent === 'next') return step(1);
  if (intent === 'prev') return step(-1);
  if (intent === 'tap') chrome.value = !chrome.value; // 탭 = 정보 숨기기/보이기
};
const imgStyle = computed(() => ({
  transform: `translate(${drag.value.x}px, ${drag.value.y}px) scale(${1 - drag.value.y / 1600})`,
  transition: drag.value.on ? 'none' : undefined,
}));
const backdrop = computed(() => ({ opacity: 1 - Math.min(drag.value.y / 400, 0.6) }));

// 대화상자 공통 동작(Esc·포커스 가두기·되돌리기·스크롤 잠금)은 useModal 하나에 둔다(IX-19).
useModal(root, {
  initialFocus: () => root.value,
  close,
  keys: { ArrowRight: () => step(1), ArrowLeft: () => step(-1) },
  lockScroll: true,
});
/** 옮기고 나면 사진 앱처럼 다음 사진으로(없으면 이전, 그것도 없으면 닫기). 손을 다시 뻗지 않게. */
const act = (id: AssetActionId) =>
  cursor.hold(async (item, after) => {
    if (!(await flow.perform(id, [item.id])) || closed) return;
    if (after) emit('select', after.id);
    else close();
  });
</script>
<template>
  <div v-if="asset" ref="root" class="viewer" data-theme="dark" role="dialog" tabindex="-1" aria-modal="true" :aria-label="t('viewer.dialog.label')">
    <div class="bg" :style="backdrop" />
    <header class="top" :class="{ off: !chrome }" :inert="!chrome">
      <span class="count">{{ index + 1 }} / {{ total }}</span>
      <BPressButton variant="on-glass" shape="round" :label="t('viewer.close.label')" @click="close"><BIcon name="close" :size="20" /></BPressButton>
    </header>
    <div class="stage" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up">
      <!-- 불러오기 실패를 깨진 그림·대체 문구로 두지 않고 상태로 알린다(시스템 상태 보이기). -->
      <div v-if="failed" class="broken" role="img" :aria-label="t('viewer.image.failed')"><BIcon name="alert" :size="28" /><span>{{ t('viewer.image.failed') }}</span></div>
      <!-- 격자에서 이미 받은 썸네일을 바로 보이고(여기서 날아온다), 원본을 다 풀면 크로스페이드. -->
      <BProgressiveImage
        v-else
        :key="asset.id"
        class="pic"
        data-testid="viewer-pic"
        :style="{ ...imgStyle, '--r': `${asset.width} / ${asset.height}` }"
        :src="api.fileUrl(asset.id)"
        :placeholder="api.fileUrl(asset.id, 'thumb')"
        :alt="altText(asset.prompt)"
        @shown="fly"
        @error="failed = true"
      />
    </div>
    <!-- 탭으로 숨겨도 자리는 그대로 둔다: 사진 크기가 뚝 바뀌지 않고, 시트만 옅어지며 내려간다. -->
    <BSheet :label="t('viewer.info.label')" class="sheet" :class="{ off: !chrome }" :inert="!chrome || undefined" :aria-hidden="!chrome || undefined">
        <!-- 제목 줄: 프롬프트가 주인공, 고치기(연필)는 오른쪽 끝의 작은 보조 동작. -->
        <div class="title-row">
          <div class="prompt-wrap">
            <BClampText :id="`prompt-${asset.id}`" v-model:open="expanded" v-model:overflow="clamped" class="prompt" :class="{ strong: !looksStructured(asset.prompt) }" :text="asset.prompt" :code="looksStructured(asset.prompt)" data-testid="viewer-prompt" />
          </div>
          <AssetInfoEdit :asset="asset" />
        </div>
        <!-- 정보 줄 끝에 펼치기: 버튼이 생기고 사라져도 시트 높이가 변하지 않는다(넘길 때 덜컹임 없음). -->
        <div class="meta-row">
          <p class="meta">{{ asset.model }} · {{ asset.width }}×{{ asset.height }} · seed {{ asset.seed }} · {{ ago(asset.createdAt) }}</p>
          <BFoldToggle v-if="clamped" v-model="expanded" class="more" :controls="`prompt-${asset.id}`" />
        </div>
        <!-- 이어 만들기(이 사진에서 다음 작업으로): 글자 버튼, 주 동작 하나만 채운다. -->
        <div class="continue">
          <BPressButton variant="primary" class="reuse" @click="emit('reuse', asset.prompt)"><BIcon name="redo" :size="18" />{{ t('viewer.reuse.action') }}</BPressButton>
          <BPressButton variant="on-glass" class="use-as-input" @click="emit('edit', asset.id)"><BIcon name="photos" :size="18" />{{ t('gallery.input.use') }}</BPressButton>
        </div>
        <!-- 사진 다루기: 같은 무게의 아이콘 줄, 위험 동작은 끝. -->
        <div class="tools" role="toolbar" :aria-label="t('viewer.tools.label')">
          <BPressButton variant="on-glass" shape="round" :label="asset.favorite ? t('viewer.favorite.remove') : t('viewer.favorite.add')" :aria-pressed="asset.favorite" :class="{ fav: asset.favorite }" @click="favorite(asset)">
            <BIcon name="heart" :filled="asset.favorite" />
          </BPressButton>
          <BPressButton v-if="shareable" variant="on-glass" shape="round" :label="t('asset.action.share')" @click="share"><BIcon name="share" /></BPressButton>
          <BPressButton variant="on-glass" shape="round" :label="t('viewer.download.label')" :href="api.fileUrl(asset.id)" :download="`bitten-${asset.id}.png`"><BIcon name="download" /></BPressButton>
          <BPressButton v-if="askable" variant="on-glass" shape="round" :label="t('assist.image.ask')" @click="askAbout"><BIcon name="sparkles" /></BPressButton>
          <BPressButton v-for="tool in TOOLS" :key="tool.id" variant="on-glass" shape="round" :label="t(tool.label)" :class="{ danger: tool.tone === 'danger' }" @click="act(tool.id)"><BIcon :name="tool.icon" /></BPressButton>
        </div>
    </BSheet>
  </div>
</template>
<style scoped>
.viewer:focus{outline:none}
.viewer{position:fixed;inset:0;z-index:20;display:flex;flex-direction:column;color:var(--ink);touch-action:none}
.bg{position:absolute;inset:0;background:var(--media-bg)}
.top{position:relative;z-index:1;display:flex;align-items:center;justify-content:space-between;padding:calc(10px + env(safe-area-inset-top)) 12px 6px 20px;transition:opacity var(--dur-base)}
.top.off{opacity:0}
.count{font-size:var(--fs-footnote);color:var(--ink-muted);font-variant-numeric:tabular-nums}
.stage{position:relative;flex:1;min-height:0;display:grid;place-items:center;overflow:hidden;cursor:grab}
.stage{container-type:size}
/* 사진 상자 = 사진 비율로 무대에 맞춘 크기(썸네일·원본이 같은 자리를 채운다). */
.pic{width:min(100cqw,100cqh * (var(--r)));height:min(100cqh,100cqw / (var(--r)));transition:transform var(--dur-base) var(--spring)}
.pic[data-flying]{transition:none}
.sheet{position:relative;margin:0 12px calc(12px + env(safe-area-inset-bottom));max-width:560px;width:calc(100% - 24px);align-self:center;box-sizing:border-box;transition:opacity var(--dur-fade) var(--ease-out),transform var(--dur-base) var(--ease-out),visibility 0s}
.sheet.off{opacity:0;transform:translateY(16px);visibility:hidden;pointer-events:none;transition:opacity var(--dur-fade) var(--ease-out),transform var(--dur-base) var(--ease-out),visibility 0s var(--dur-base)}
.title-row{display:flex;flex-wrap:wrap;align-items:flex-start;gap:8px}
.prompt-wrap{flex:1 1 0;min-width:0;margin:0 0 4px}
/* 펼침: 시트가 화면을 덮지 않게 높이 상한, 안에서만 스크롤(사진 넘김 제스처와 분리). */
.strong{font-weight:600}
.meta-row{display:flex;align-items:center;gap:8px;min-height:var(--touch);margin:0 0 6px}
.more{flex:none;margin-right:-10px}
.meta{flex:1;min-width:0;margin:0;color:var(--ink-muted);font-size:var(--fs-footnote);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.continue{display:flex;flex-wrap:wrap;gap:10px;margin-bottom:12px}
/* 두 버튼이 한 줄에 안 들어가면(긴 언어) 각자 한 줄을 채운다. */
.continue>*{flex:1 1 auto;white-space:nowrap}
@media (max-width:380px){.continue{gap:8px}.continue>.pb{padding-inline:8px}}
.tools{display:flex;justify-content:space-between;padding-top:12px;border-top:1px solid color-mix(in srgb,var(--ink) 12%,transparent)}
.fav,.danger{color:var(--danger)}
.broken{display:grid;justify-items:center;gap:8px;color:var(--ink-muted);font-size:var(--fs-footnote)}
</style>
