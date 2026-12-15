<script setup lang="ts">
import type { WorkflowLayoutDto } from '@bitten/contracts';
import { computed } from 'vue';
import { svgRect } from '../lib/box';
import { NODE } from '../lib/comfyLook';
import { groupOfNodes } from '../lib/mapGroups';
import { fitTitle, type MapDetail, nodeAccess, notesOf, wiresOf } from '../lib/mapLook';
import type { MapGraphProps } from '../lib/mapProps';
import { FOOT_H, faceOf } from '../lib/nodeFace';
import type { MapRow } from '../lib/workflowLibrary';
import MapNode from './MapNode.vue';

/**
 * WF-002 지도의 그림: 묶음 → 연결선 → 노드. 카메라(view)를 받지 않으므로 지도를 옮겨도 다시 그리지 않고,
 * 확대 단계가 바뀔 때(detail)만 O(노드)로 다시 그린다.
 */
const props = defineProps<
  MapGraphProps & {
    detail: MapDetail;
    editing: boolean;
    focus: string;
    hover: string;
  }
>();
const emit = defineEmits<{ press: [id: string, pill: boolean] }>();
const press = (id: string, pill: boolean) => emit('press', id, pill);

const byId = computed(() => new Map(props.layout.nodes.map((n) => [n.id, n])));
const access = computed(() => new Map(props.layout.nodes.map((n) => [n.id, nodeAccess(n.id, props)])));
/** 노드 본문 배치(소켓·위젯) 한 번: 선 끝과 노드 그림이 같은 것을 쓴다. 들어갈 수 있으면 아래 띠를 비운다. */
const faces = computed(
  () =>
    new Map(
      props.layout.nodes.map((n) => [
        n.id,
        faceOf(n, props.rows?.get(n.id), access.value.get(n.id)?.enter ? FOOT_H : 0),
      ]),
    ),
);
const wires = computed(() => wiresOf(props.layout.links, byId.value, faces.value));
const notes = computed(() => notesOf(props.layout.nodes));
/** 이름 있는 묶음에 든 노드: 멀리서는 묶음 이름이 대신한다. */
const grouped = computed(
  () => new Set([...groupOfNodes(props.layout)].flatMap(([id, g]) => (props.layout.groups[g]?.title ? [id] : []))),
);
const open = { value: false, enter: false, pick: false };
const markOf = (id: string) => (id === props.focus ? 'focus' : id === props.hover ? 'hover' : undefined);
</script>
<template>
  <g :class="{ editing }">
    <g v-for="(g, i) in layout.groups" :key="`g${i}`">
      <rect v-bind="svgRect(g)" rx="6" :fill="g.color ?? NODE.group" fill-opacity=".22" :stroke="g.color ?? NODE.group" stroke-opacity=".5" />
      <!-- 멀리서는 묶음 이름을 지도 지명처럼 묶음 위 바깥에 둬 노드 제목과 겹치지 않는다. -->
      <text :x="g.x + 10" :y="detail.far ? g.y - detail.halo * 2 : g.y + detail.group * 1.15" :font-size="detail.group" class="group-title" :class="{ halo: detail.far }" :stroke="NODE.canvas" :stroke-width="detail.halo" :fill="NODE.text">{{ detail.far ? fitTitle(g.title, g.w / detail.group) : g.title }}</text>
      <rect v-if="editing" :data-group="i" class="handle" :x="g.x" :y="g.y" :width="g.w" :height="Math.min(g.h, detail.group * 1.6)" fill="transparent" />
    </g>
    <path v-for="w in wires" :key="w.key" :d="w.d" :stroke="w.color" fill="none" stroke-width="3" :stroke-opacity="detail.far ? 0.3 : 0.9" class="wire" />
    <MapNode v-for="n in layout.nodes" :key="n.id" :node="n" :label="labels.get(n.id) ?? n.title" :desc="descs.get(n.id)" :face="detail.rows && !notes.has(n.id) ? faces.get(n.id) : undefined" :note="notes.get(n.id)"
      :detail="detail" :access="access.get(n.id) ?? open" :editing="editing" :mark="markOf(n.id)" :grouped="grouped.has(n.id)" @press="press" />
  </g>
</template>
<style scoped>
.wire{transition:stroke-opacity var(--dur-fast) var(--ease-out)}
.group-title{font-weight:700;font-family:var(--font-sans)}
.halo{paint-order:stroke;stroke-linejoin:round}
.handle,.editing [data-node]{cursor:move}
</style>
