import type { SurfaceNodeDto } from '@bitten/contracts';
import NodeActions from '../views/NodeActions.vue';
import SurfaceSheet from '../views/SurfaceSheet.vue';

/** 확장(원격 프롬프트 개선)이 띄우는 프로필 관리 창과 비슷한 구조. 글·칸·단추 줄·고르기·체크. */
const PROFILE_MANAGER: SurfaceNodeDto = {
  id: 1,
  tag: 'div',
  attrs: { role: 'dialog', 'aria-label': '프로필 관리' },
  kids: [
    { id: 2, tag: 'p', kids: ['서버 http://peer.local:8188 · 프로필 3개'] },
    {
      id: 3,
      tag: 'select',
      attrs: { name: 'profile' },
      options: [
        { value: 'portrait', label: '인물 사진', selected: true },
        { value: 'night', label: '야경', selected: false },
        { value: 'anime', label: '애니메이션', selected: false },
      ],
    },
    { id: 4, tag: 'label', kids: ['이름', { id: 5, tag: 'input', attrs: { type: 'text', value: '인물 사진' } }] },
    {
      id: 6,
      tag: 'label',
      kids: ['지시문', { id: 7, tag: 'textarea', attrs: { rows: '4', value: 'Rewrite as a photo prompt.' } }],
    },
    {
      id: 8,
      tag: 'label',
      kids: ['이미지 입력 받기', { id: 9, tag: 'input', attrs: { type: 'checkbox', checked: true } }],
    },
    {
      id: 10,
      tag: 'div',
      row: true,
      kids: [
        { id: 11, tag: 'button', kids: ['삭제'] },
        { id: 12, tag: 'button', kids: ['저장'] },
      ],
    },
  ],
};

export default {
  title: 'App/방장/워크플로/상세/확장 창',
  tags: ['review'],
  parameters: { layout: 'padded', spec: 'WF-004' },
};

/** 노드 단추(누르는 중·실패 한 줄)와 그 단추가 띄운 대화창. */
export const Surface = {
  name: '단추와 대화창 · 실패 한 줄',
  render: () => ({
    components: { NodeActions, SurfaceSheet },
    setup: () => ({
      layers: [PROFILE_MANAGER],
      actions: [
        { action: '9#2', name: '프로필 2개 · 새로고침' },
        { action: '9#3', name: '프로필 상세' },
      ],
      error: { action: '9#3', text: 'peer timeout' },
    }),
    template:
      '<div style="max-width:360px"><NodeActions :actions="actions" busy="9#2" :error="error" /></div><SurfaceSheet :layers="layers" :busy="false" />',
  }),
};
