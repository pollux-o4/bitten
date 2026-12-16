// WF-002
import { useHeight } from '@bitten/ui';
import { computed, type Ref } from 'vue';
import { useCoveredBottom } from './covered';
import { SCREEN, useCanvasWide, useMedia } from './media';
import type { Insets } from './viewport';

const WHERE_END_PX = 8;
const PANEL_WIDE_PX = 360;
const PANEL_SHORT_PX = 300;
const PANEL_GAP_PX = 12;
const WHERE_GAP_PX = 16;

type El = Ref<HTMLElement | undefined>;

export function useCanvasLayout(
  els: {
    where: El;
    gauge: El;
    graph: El;
    sheet: () => Element | undefined;
  },
  editing: Readonly<Ref<boolean>>,
) {
  const wide = useCanvasWide();
  // 모바일·태블릿 상세는 집중 화면이라 탭 바를 숨김.
  const keepDock = useMedia(SCREEN.desktop);
  const short = useMedia(SCREEN.short);

  const whereH = useHeight(els.where);
  // 편집 중에는 진입 전 높이를 유지해 막대가 줄바꿈해도 지도가 움직이지 않음.
  const topH = computed<number>((prev) => (editing.value && prev !== undefined ? prev : whereH.value));
  const clearH = useHeight(els.gauge);
  const cover = useCoveredBottom(
    els.graph,
    computed(() => (wide.value ? undefined : els.sheet())),
  );

  const panelW = computed(() => (short.value ? PANEL_SHORT_PX : PANEL_WIDE_PX));
  // WF-003: 편집 중에는 진입 전 여백을 유지해 지도가 움직이지 않음.
  const inset = computed<Insets>((prev) =>
    editing.value && prev
      ? prev
      : {
          top: topH.value + WHERE_GAP_PX,
          right: wide.value ? panelW.value + PANEL_GAP_PX * 2 : 0,
          bottom: wide.value ? clearH.value : cover.settled.value,
        },
  );
  // 시트 드래그 중에도 윗변을 따라가며, 지도 여백은 멈춘 뒤 한 번만 갱신.
  const floor = computed(() => (wide.value ? clearH.value : cover.live.value));
  const whereStyle = computed(() => ({
    right: `${inset.value.right + WHERE_END_PX}px`,
  }));
  const panelStyle = computed(() =>
    wide.value
      ? {
          width: `${panelW.value}px`,
          margin: `${PANEL_GAP_PX}px ${PANEL_GAP_PX}px calc(var(--clear) + ${PANEL_GAP_PX}px)`,
        }
      : undefined,
  );
  return { wide, keepDock, inset, floor, whereStyle, panelStyle };
}
