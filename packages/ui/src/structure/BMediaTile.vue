<script setup lang="ts">
import { computed, getCurrentInstance, onBeforeUnmount, ref, watch } from 'vue';
import { t } from '../copy';
import BIcon from '../icons/BIcon.vue';
import { shared } from '../motion/shared';
import BProgressiveImage from './BProgressiveImage.vue';
import BTile from './BTile.vue';

/** Structure: 결과 이미지를 담는 타일. Surface(BHud·BGlassTag)는 이 타일 안에만 둘 수 있다. */
const props = withDefaults(
  defineProps<{
    src?: string | undefined;
    /** 본 이미지(src)보다 먼저 보일 가벼운 이미지(썸네일). 있으면 받는 동안 빈 칸 대신 이것을 보인다. */
    placeholder?: string;
    alt: string;
    span?: 1 | 2 | 3 | 4;
    rows?: 1 | 2;
    height?: number;
    ratio?: number;
    loading?: boolean;
    /** 생성 중 잠재 미리보기 URL. 진행(0~1)이 오를수록 흐림이 걷힌다. 결과(src)가 오면 그 위로 덮인다. */
    preview?: string;
    progress?: number;
    /** 공유 요소 전환 id. 주면 이 타일이 그 id의 출발 자리가 된다(useSharedEnter). */
    shareId?: string | undefined;
    interactive?: boolean;
    /** 여러 장 고르기 모드의 칸 상태: 'on'이면 체크와 덮개(iOS 사진 앱), 'mixed'면 묶음 일부만 고름(빼기 표시). 없으면 고르기 모드가 아니다(boolean은 Vue가 false로 바꿔 모드와 구분이 안 된다). */
    selection?: 'off' | 'on' | 'mixed' | undefined;
    /** 가장자리까지 꽉 채움(시트 머리 그림 등): 모서리·테두리·그림자 없이 감싼 판의 모양을 그대로 따른다. */
    bleed?: boolean;
    /** SHARE-006 5a: 민감한 콘텐츠. 칸은 흐리게만 가리고(누름은 칸이 받음) 연 화면이 「보기」를 둔다. */
    sensitive?: boolean | undefined;
  }>(),
  { span: 2, rows: 1 },
);
defineEmits<{ select: [] }>();
const instance = getCurrentInstance();
const isInteractive = computed(() => Boolean(props.interactive || instance?.vnode.props?.onSelect));
const loaded = ref(false);
/** 파일을 못 읽음: 결과처럼 보이는 색 대신 실패 상태를 보인다. */
const failed = ref(false);
const box = ref<HTMLElement>();
watch([() => props.shareId, box], ([id, el], [prevId, prevEl]) => {
  if (prevId && prevEl) shared.delete(prevId, prevEl);
  if (id && el) shared.set(id, el);
});
onBeforeUnmount(() => {
  if (props.shareId && box.value) shared.delete(props.shareId, box.value);
});
watch(
  () => props.src,
  () => {
    loaded.value = false;
    failed.value = false;
  },
);
</script>
<template>
  <BTile :span="span" :rows="rows" flush :class="{ 'mt-bleed': bleed }" :interactive="isInteractive" :aria-pressed="selection === 'mixed' ? 'mixed' : selection === 'on' ? true : selection ? false : undefined" @select="$emit('select')">
    <div ref="box" class="mt" :class="{ busy: loading, veiled: sensitive }" :style="ratio ? { aspectRatio: String(ratio) } : { minHeight: height ? `${height}px` : '120px' }">
      <!-- 자리표시: 생성 중일 때만 무드 빛, 아직 안 불러왔으면 중립 바탕, 실패면 아이콘. 결과로 오인되지 않게. -->
      <div v-if="!src || !loaded" class="mt__ph" :role="src ? undefined : 'img'" :aria-label="src ? undefined : alt" :class="{ mood: loading, loading: loading && !preview, wait: src && !loading && !failed }">
        <BIcon v-if="failed" name="alert" :size="22" />
      </div>
      <img v-if="preview && !loaded" class="mt__live" :src="preview" alt="" aria-hidden="true" :style="{ '--p': progress ?? 0 }" />
      <BProgressiveImage v-if="src" class="mt__img" :class="{ in: loaded }" :src="src" :placeholder="placeholder" :alt="alt" fit="cover" @load="loaded = true" @error="failed = true" />
      <span v-if="sensitive" class="mt__veil" role="img" :aria-label="t('gallery.shared.sensitiveNote')"><BIcon name="eye" :size="18" /></span>
      <span v-if="loading" class="mt__sheen" aria-hidden="true" />
      <slot />
      <span v-if="selection" class="mt__pick" :class="{ on: selection !== 'off' }" aria-hidden="true"><BIcon v-if="selection !== 'off'" :name="selection === 'on' ? 'check' : 'minus'" :size="14" /></span>
    </div>
    <span v-if="loading" class="mt__ring" aria-hidden="true" />
  </BTile>
</template>
<style scoped>
.b-tile.mt-bleed{border:0;border-radius:0;box-shadow:none}
.mt{position:relative;width:100%;height:100%;background:var(--meter-track)}
/* 투명도 전환은 BProgressiveImage가 맡는다. 타일은 내려앉는 크기 변화만 더한다. */
.mt__img{transform:scale(1.03);transition:transform var(--dur-slow) var(--ease-out)}
.mt__img.in{transform:none}
.veiled .mt__img{filter:blur(24px);transform:scale(1.08)}
.mt__veil{position:absolute;inset:0;display:grid;place-items:center;background:color-mix(in srgb,var(--p-black) 35%,transparent);color:var(--on-tint);pointer-events:none}
.mt img.mt__live{opacity:1;filter:blur(calc((1 - var(--p)) * 10px + 2px)) saturate(calc(.7 + var(--p) * .3));transform:scale(1.06);transition:filter var(--dur-slow) linear}
.mt img,.mt__img,.mt__ph{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.mt__ph{display:grid;place-items:center;background:var(--meter-track);color:var(--ink-muted)}
/* 생성 중 바닥은 대기 그림 배경과 같은 원본: 막이 걷혀도 색이 이어진다. */
.mt__ph.mood{background:var(--idle-surface)}
.mt__pick{position:absolute;z-index:1;right:8px;bottom:8px;width:24px;height:24px;border-radius:50%;display:grid;place-items:center;box-sizing:border-box;border:2px solid var(--on-tint);background:color-mix(in srgb,var(--media-bg) 30%,transparent)}
.mt__pick.on{background:var(--tint);color:var(--on-tint)}
.mt:has(.mt__pick.on)::after{content:'';position:absolute;inset:0;background:color-mix(in srgb,var(--canvas) 35%,transparent);pointer-events:none}
/* 파일을 받는 중: 빈 검은 칸이 아니라 '오는 중'으로 읽히게 바탕을 은은히 훑는다. */
/* 받는 중 광택은 칸 위를 지나가는 띠 하나를 transform으로 옮긴다(합성 전용): 칸 수백 개가 받는 중이어도 매 프레임 다시 칠하지 않는다. */
.mt__ph.wait{overflow:hidden}
.mt__ph.wait::before{content:'';position:absolute;inset:0;background:linear-gradient(110deg,transparent 30%,color-mix(in srgb,var(--ink-muted) 14%,transparent) 50%,transparent 70%);animation:mt-sweep var(--dur-loop) linear infinite}
.mt__ph.loading{filter:blur(14px) saturate(.7);animation:pulse 1.6s ease-in-out infinite}
@keyframes pulse{50%{opacity:.7}}
/* 생성 중 = 번지는 빛(DESIGN.md §0 무드): 가장자리를 도는 강조색 빛 + 표면을 훑는 광택. */
@property --mt-a{syntax:'<angle>';inherits:false;initial-value:0deg}
.mt__ring{position:absolute;inset:0;border-radius:inherit;padding:2px;pointer-events:none;
  background:conic-gradient(from var(--mt-a),transparent 0 55%,color-mix(in srgb,var(--tint) 85%,white) 75%,transparent 95%);
  -webkit-mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0);mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0);
  filter:drop-shadow(0 0 8px color-mix(in srgb,var(--tint) 60%,transparent));animation:mt-spin var(--dur-loop) linear infinite}
.mt__sheen{position:absolute;inset:0;pointer-events:none;overflow:hidden;mix-blend-mode:soft-light}
.mt__sheen::before{content:'';position:absolute;inset:0;background:linear-gradient(110deg,transparent 35%,color-mix(in srgb,white 28%,transparent) 50%,transparent 65%);animation:mt-sweep var(--dur-loop) linear infinite}
@keyframes mt-spin{to{--mt-a:360deg}}
@keyframes mt-sweep{from{transform:translateX(-100%)}to{transform:translateX(100%)}}
</style>
