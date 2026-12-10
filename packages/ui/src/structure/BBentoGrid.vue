<script setup lang="ts">
/**
 * Structure: 벤토 격자. 자식 Tile의 span이 중요도를 표현한다. animate면 항목 추가·제거·이동을 전환한다(still인 동안은 멈춤: 찾기 입력 중 등).
 * photos면 사진 앱식 고른 격자(좁은 간격·작은 모서리·그림자 없음, 모바일 3열·넓은 화면 6열). 크기가 모두 같으므로 columns는 무시한다.
 * 그림자를 끄는 이유: 4px 간격에서 뒤 칸의 돋움 그림자(-10px 빛)가 앞 칸 오른쪽 가장자리에 하얀 띠로 덮인다.
 */
withDefaults(defineProps<{ columns?: number; animate?: boolean; still?: boolean; photos?: boolean }>(), { columns: 4 });
</script>
<template>
  <TransitionGroup v-if="animate" tag="div" :name="still ? 'still' : 'v-tile'" class="b-grid" :class="{ photos }" :style="{ '--cols': columns }"><slot /></TransitionGroup>
  <div v-else class="b-grid" :class="{ photos }" :style="{ '--cols': columns }"><slot /></div>
</template>
<style scoped>
.b-grid{position:relative;display:grid;grid-template-columns:repeat(var(--cols),minmax(0,1fr));gap:var(--gap-tile);grid-auto-flow:dense}
.b-grid.photos{--gap-tile:var(--gap-photo);--r-tile:var(--r-photo);--tile-shadow:none;grid-template-columns:repeat(3,minmax(0,1fr))}
@media (min-width:768px){.b-grid.photos{grid-template-columns:repeat(6,minmax(0,1fr))}}
/* 처음 나타날 때 앞 6칸만 차례로 떠오른다(자주 보는 화면이라 짧게·흐림 없이, UI-006). 이후 추가·이동은 TransitionGroup이 맡는다. */
.b-grid>:deep(*){animation:b-in var(--dur-enter) var(--ease-out) backwards;animation-delay:calc(var(--k,6) * var(--stagger))}
.b-grid>:deep(:nth-child(1)){--k:0}.b-grid>:deep(:nth-child(2)){--k:1}.b-grid>:deep(:nth-child(3)){--k:2}
.b-grid>:deep(:nth-child(4)){--k:3}.b-grid>:deep(:nth-child(5)){--k:4}.b-grid>:deep(:nth-child(6)){--k:5}
@keyframes b-in{from{opacity:0;transform:translateY(8px)}}
@media (prefers-reduced-motion:reduce){.b-grid>:deep(*){animation:none}}
</style>
