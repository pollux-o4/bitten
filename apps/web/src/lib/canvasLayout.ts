// WF-002 상세의 화면 배치: 캔버스 위에 뜬 면(경로 막대·인스펙터·탭 바)이 덮는 자리를 재서, 지도가 피할 여백과 각 면의 자리를 정한다.
import { useHeight } from '@bitten/ui';
import { computed, type Ref } from 'vue';
import { useCoveredBottom } from './covered';
import { SCREEN, useCanvasWide, useMedia } from './media';
import type { Insets } from './viewport';

/** 왼쪽 위 막대와 오른쪽 면(인스펙터) 사이 여백. 확대 막대는 아래에 있어 위 띠를 쓰지 않는다. */
const WHERE_END_PX = 8;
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
  editing: Readonly<Ref<boolean>>,
) {
  const wide = useCanvasWide();
  /**
   * 탭 바는 데스크톱에서만 남긴다. 휴대폰·태블릿의 상세는 집중 화면이라 탭 바를 숨기고(돌아가기 = 머리의 뒤로 단추),
   * 시트·인스펙터가 화면 아래의 유일한 면이 된다.
   */
  const keepDock = useMedia(SCREEN.desktop);
  const short = useMedia(SCREEN.short);

  const whereH = useHeight(els.where);
  /** 위 띠 높이. 편집 중엔 들어가기 전 높이 그대로: 편집 막대가 펼쳐지거나 줄바꿈해도 지도는 그 자리(막대는 지도 위에 뜬다). */
  const topH = computed<number>((prev) => (editing.value && prev !== undefined ? prev : whereH.value));
  const clearH = useHeight(els.gauge);
  /** 좁은 화면: 시트가 실제로 덮는 높이. 지도는 멈춘 뒤 한 번만 다시 맞춘다. */
  const cover = useCoveredBottom(
    els.graph,
    computed(() => (wide.value ? undefined : els.sheet())),
  );

  const panelW = computed(() => (short.value ? PANEL_SHORT_PX : PANEL_WIDE_PX));
  /** 지도가 피할 여백. 오른쪽 띠는 인스펙터가 떠 있을 때만(넓은 화면). */
  /** 편집 중엔 들어가기 전 여백 그대로: 값 패널이 내려가도(WF-003) 지도는 그 자리. */
  const inset = computed<Insets>((prev) =>
    editing.value && prev
      ? prev
      : {
          top: topH.value + WHERE_GAP_PX,
          right: wide.value ? panelW.value + PANEL_GAP_PX * 2 : 0,
          bottom: wide.value ? clearH.value : cover.settled.value,
        },
  );
  /** 캔버스 위 조작부(길잡이·실행 기록)가 딛는 바닥: 시트를 끄는 중에도 시트 윗변을 그대로 따라간다(지도 맞춤은 inset.bottom이 멈춘 뒤 한 번). */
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
