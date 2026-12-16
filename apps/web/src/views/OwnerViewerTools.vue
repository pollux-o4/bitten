<script setup lang="ts">
import type { AssetDto } from '@bitten/contracts';
import { BIcon, BPressButton, t } from '@bitten/ui';
import { computed, onUnmounted } from 'vue';
import { ACTIONS_AT, type AssetActionId, assetAction } from '../lib/asset-actions';
import { useAssetFlow } from '../lib/asset-flow';
import { useOwnerAssist } from '../lib/assist-owner';
import { canShareFiles, shareAssets } from '../lib/share';
import { useBitten } from '../lib/store';
import { notify } from '../lib/toast';

/**
 * 뷰어 아이콘 줄의 방장 PC 일(GAL-001 5): 즐겨찾기·공유·도우미·이동. 뷰어(공용)는 내려받기까지만 갖고 이 줄은 App이 꽂는다
 * (참여자 묶음이 방장 store에 닿지 않게, ADR-0022). 위험 동작은 끝(iOS 사진 앱 배치).
 * hold: 뷰어 커서가 이 장을 붙잡은 채 일을 하고 다음 장을 알려준다.
 */
const props = defineProps<{
  photo: AssetDto;
  hold: (task: (item: AssetDto, after: AssetDto | undefined) => Promise<void>) => Promise<unknown>;
}>();
const emit = defineEmits<{ select: [id: string]; close: [] }>();
const { favorite } = useBitten();
const flow = useAssetFlow();
/** ASSIST-002: 켜져 있으면 이 사진을 도우미에 붙이고 채팅을 연다. 비밀 폴더 사진은 밖(LLM)으로 보내지 않는다. */
const assist = useOwnerAssist();
const askable = computed(() => assist.enabled.value && props.photo.location === 'library');
function askAbout() {
  assist.attachAsset(props.photo.id);
  assist.state.open = true;
  emit('close');
}
const TOOLS = computed(() =>
  ACTIONS_AT[props.photo.location === 'vault' ? 'vault' : 'assets'].map((id) => ({ id, ...assetAction(id) })),
);
/** 공유 시트가 있는 기기만 공유 버튼(없으면 내려받기와 같은 일이라 숨긴다). */
const shareable = canShareFiles();
const share = () =>
  void shareAssets([props.photo.id]).then((r) => r === 'failed' && notify({ message: t('asset.fail.share') }));
/** 닫은 뒤 끝난 작업이 뷰어를 다시 열지 않게. */
let gone = false;
onUnmounted(() => {
  gone = true;
});
/** 옮기고 나면 사진 앱처럼 다음 사진으로(없으면 이전, 그것도 없으면 닫기). 손을 다시 뻗지 않게. */
const act = (id: AssetActionId) =>
  props.hold(async (item, after) => {
    if (!(await flow.perform(id, [item.id])) || gone) return;
    if (after) emit('select', after.id);
    else emit('close');
  });
</script>
<template>
  <BPressButton variant="on-glass" shape="round" :label="photo.favorite ? t('viewer.favorite.remove') : t('viewer.favorite.add')" :aria-pressed="photo.favorite" class="fav" :class="{ on: photo.favorite }" @click="favorite(photo)">
    <BIcon name="heart" :filled="photo.favorite" />
  </BPressButton>
  <BPressButton v-if="shareable" variant="on-glass" shape="round" :label="t('asset.action.share')" @click="share"><BIcon name="share" /></BPressButton>
  <BPressButton v-if="askable" variant="on-glass" shape="round" :label="t('assist.image.ask')" @click="askAbout"><BIcon name="sparkles" /></BPressButton>
  <BPressButton v-for="tool in TOOLS" :key="tool.id" variant="on-glass" shape="round" :label="t(tool.label)" :class="{ danger: tool.tone === 'danger' }" @click="act(tool.id)"><BIcon :name="tool.icon" /></BPressButton>
</template>
<style scoped>
.fav.on,.danger{color:var(--danger)}
</style>
