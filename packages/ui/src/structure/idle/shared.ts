import { createFrameSource } from './frame-source';
import { createScene, pathsAt } from './morph';

/**
 * 페이지에 하나뿐인 대기 장면(단일 원천): 분할 무대가 그림 두 벌을 이어 붙이므로
 * 모양·시각·색 위상을 여기서 한 번만 정해야 이음선이 어긋나지 않는다. 불러올 때마다 새로 뽑는다.
 */
const scene = createScene(Math.random);
export const idleFrames = createFrameSource((ms) => pathsAt(scene, ms / 1000));
export const idleInitial = pathsAt(scene, 0);
/** 색 층 교차(12초 주기)의 시작 위상. */
export const idlePhase = `-${((scene.t0 * 7) % 12).toFixed(2)}s`;

/** 요소 안 CSS 움직임을 문서 시계 0에 맞춰, 언제 붙든 같은 위상으로 움직이게 한다. */
export const syncToDocumentClock = (el: Element | null) => {
  for (const a of el?.getAnimations({ subtree: true }) ?? []) a.startTime = 0;
};
