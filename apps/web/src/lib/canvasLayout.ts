// WF-002 상세의 화면 배치: 캔버스 위에 뜬 면(경로 막대·범례·인스펙터·탭 바)이 덮는 자리를 재서, 지도가 피할 여백과 각 면의 자리를 정한다.
import { useHeight } from '@bitten/ui';
import { computed, type Ref } from 'vue';
import { useCoveredBottom } from './covered';
import { useCanvasWide, useMedia } from './media';

/** 확대 막대 폭(MapZoomBar): 왼쪽 위 막대가 그 앞에서 멈춘다. 좁은 화면에서는 맞춤 단추 하나로 준다. */
const ZOOM_BAR_PX = 240;
const ZOOM_COMPACT_PX = 72;
/** 넓은 화면에서 캔버스 위에 뜨는 인스펙터 너비. 휴대폰 가로(높이가 낮음)는 줄여 지도 폭을 돌려준다. */
const PANEL_WIDE_PX = 360;
const PANEL_SHORT_PX = 300;
const PANEL_GAP_PX = 12;
const WHERE_GAP_PX = 16;

type El = Ref<HTMLElement | undefined>;

export function useCanvasLayout(
  els: {
    /** 왼쪽 위 경로·배치 편집 막대. */
    where: El;
    /** 탭 바가 덮는 높이(--clear)를 재는 자. */
    gauge: El;
    graph: El;
    /** 값 인스펙터(좁은 화면에서는 바텀시트). */
    sheet: () => Element | undefined;
  },
  on: { editing: Readonly<Ref<boolean>>; picked: () => boolean },
) {
  const wide = useCanvasWide();
  /**
   * 탭 바는 데스크톱에서만 남긴다. 휴대폰·태블릿의 상세는 집중 화면이라 탭 바를 숨기고(돌아가기 = 머리의 뒤로 단추),
   * 시트·인스펙터가 화면 아래의 유일한 면이 된다.
   */
  const keepDock = useMedia('(min-width: 1024px)');
  const zoomCompact = useMedia('(max-width: 600px)');
  const short = useMedia('(max-height: 520px)');

  const whereH = useHeight(els.where);
  const clearH = useHeight(els.gauge);
  const graphH = useHeight(els.graph);
  /** 좁은 화면: 시트가 실제로 덮는 높이. 지도는 멈춘 뒤 한 번만 다시 맞추고(settled), 범례는 시트에 붙어 오르내린다(live). */
  const cover = useCoveredBottom(
    els.graph,
    computed(() => (wide.value ? undefined : els.sheet())),
  );

  const panelW = computed(() => (short.value ? PANEL_SHORT_PX : PANEL_WIDE_PX));
  /** 지도가 피할 여백. 오른쪽 띠는 인스펙터가 떠 있을 때만(배치 편집 중엔 내린다). */
  const inset = computed(() => ({
    top: whereH.value + WHERE_GAP_PX,
    right: wide.value && !on.editing.value ? panelW.value + PANEL_GAP_PX * 2 : 0,
    bottom: wide.value ? clearH.value : cover.settled.value,
  }));
  const whereStyle = computed(() => ({
    right: `${inset.value.right + (zoomCompact.value ? ZOOM_COMPACT_PX : ZOOM_BAR_PX)}px`,
  }));
  /** 범례는 첫 안내: 노드를 골라 값을 고치는 중이거나 시트를 거의 끝까지 올리면 지도를 가리지 않게 숨긴다. */
  const legendShown = computed(() => wide.value || (!on.picked() && cover.live.value < graphH.value * 0.7));
  const legendStyle = computed(() => (wide.value ? undefined : { bottom: `${cover.live.value + 8}px` }));
  const panelStyle = computed(() =>
    wide.value
      ? {
          width: `${panelW.value}px`,
          margin: `${PANEL_GAP_PX}px ${PANEL_GAP_PX}px calc(var(--clear) + ${PANEL_GAP_PX}px)`,
        }
      : undefined,
  );
  return { wide, keepDock, inset, whereStyle, legendShown, legendStyle, panelStyle };
}
